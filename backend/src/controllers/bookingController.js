import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import db from '../config/db.js';
import { mock } from '../config/runtime.js';
import { generateQRCode } from '../utils/qrCode.js';
import { ensure, validId, route } from '../utils/http.js';

const { RAZORPAY_KEY_ID:key, RAZORPAY_KEY_SECRET:secret, RAZORPAY_WEBHOOK_SECRET:webhookSecret } = process.env;
const gateway = !mock && key && secret ? new Razorpay({ key_id:key, key_secret:secret }) : null;
const released = { heldBy:null, heldUntil:null, holdId:null };
const notify = (req,id) => req.app.get('notify')?.(id);
const paise = value => value.times(100).toNumber();

function selection(req) {
  const eventId = Number(req.body.eventId);
  const { seatIds } = req.body;
  ensure(validId(eventId) && Array.isArray(seatIds) && seatIds.length && seatIds.length <= 10 &&
    seatIds.every(validId) && new Set(seatIds).size === seatIds.length,400,'Choose 1 to 10 different seats.');
  return { eventId, seatIds, userId:req.user.id };
}

// Lock rows in consistent order for overlapping groups. All seats change together or none do.
async function lockRows(tx,ids) {
  await tx.$queryRaw`SELECT id FROM "Seat" WHERE id = ANY(${ids}::int[]) ORDER BY id FOR UPDATE`;
}

export const lockSeatsEndpoint = route(async (req,res) => {
  const {eventId,seatIds,userId} = selection(req);
  const holdId = randomUUID();
  const heldUntil = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
    await lockRows(tx,seatIds);
    const now = new Date();
    ensure(!await tx.seat.findFirst({where:{eventId,heldBy:userId,heldUntil:{gt:now}}}),
      409,'Release your current hold before selecting new seats.');
    const expires = new Date(now.getTime()+300000);
    const result = await tx.seat.updateMany({
      where:{eventId,id:{in:seatIds},status:'AVAILABLE',event:{date:{gt:now}},
        OR:[{heldUntil:null},{heldUntil:{lte:now}}]},
      data:{heldBy:userId,holdId,heldUntil:expires}
    });
    ensure(result.count === seatIds.length,409,'These seats are no longer available.');
    return expires;
  });
  notify(req,eventId);
  res.json({seatIds,holdId,heldUntil,serverTime:new Date()});
});

export const unlockSeatsEndpoint = route(async (req,res) => {
  const {eventId,userId} = selection(req);
  const {holdId} = req.body;
  ensure(typeof holdId === 'string',400,'Missing reservation');
  const result = await db.seat.updateMany({ where:{eventId,heldBy:userId,holdId}, data:released });
  if (result.count) notify(req,eventId);
  res.json({released:result.count});
});

export const createOrder = route(async (req,res) => {
  const {eventId,seatIds,userId} = selection(req);
  const {holdId} = req.body;
  ensure(typeof holdId === 'string',400,'Missing reservation');
  const now = new Date();
  const seats = await db.seat.findMany({where:{eventId,heldBy:userId,holdId,heldUntil:{gt:now},
    status:'AVAILABLE',event:{date:{gt:now}}}});
  ensure(seats.length === seatIds.length && seats.every(s=>seatIds.includes(s.id)),409,'Reservation expired or changed.');
  const total = seats.reduce((sum,s)=>sum+paise(s.price),0);
  ensure(total > 0,400,'Invalid ticket price');
  const lookup = () => db.booking.findUnique({where:{holdId},include:{payment:true}});
  let booking = await lookup();
  if (!booking) {
    const bookingRef = 'TF-'+randomUUID();
    const order = mock ? {id:'mock_'+randomUUID()} :
      await gateway.orders.create({amount:total,currency:'INR',receipt:bookingRef});
    try {
      booking = await db.booking.create({data:{
        bookingRef,userId,eventId,holdId,totalAmount:total/100,status:'PENDING',
        seats:{create:seatIds.map(seatId=>({seatId}))},
        payment:{create:{razorpayOrderId:order.id,amount:total/100,status:'PENDING'}}
      },include:{payment:true}});
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      booking = await lookup();
    }
  }
  ensure(booking?.status === 'PENDING' && seats[0].heldUntil > new Date(),409,'Reservation no longer pending.');
  res.status(201).json({bookingId:booking.id,bookingRef:booking.bookingRef,
    razorpayOrderId:booking.payment.razorpayOrderId,amount:Number(booking.totalAmount),
    currency:'INR',keyId:mock?'mock':key,isMock:mock});
});

export function verifySignature(body,signature,signingKey) {
  ensure(signingKey && typeof signature === 'string' && /^[a-f0-9]{64}$/.test(signature) &&
    timingSafeEqual(createHmac('sha256',signingKey).update(body).digest(),Buffer.from(signature,'hex')),
    400,'Invalid signature');
}

// Both callback and webhook serialize on the same payment. Keep gateway calls outside this transaction.
export async function settle(entity) {
  ensure(entity?.status === 'captured' && typeof entity.id === 'string' && typeof entity.order_id === 'string',
    409,'Payment is awaiting capture. Check My Tickets before paying again.');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE "razorpayOrderId"=${entity.order_id} FOR UPDATE`;
    const payment = await tx.payment.findUnique({where:{razorpayOrderId:entity.order_id},
      include:{booking:{include:{seats:true,event:{select:{date:true}}}}}});
    ensure(payment,404,'Unknown order');
    const booking = payment.booking;
    if (payment.status !== 'PENDING') {
      ensure(payment.razorpayPaymentId === entity.id,409,'Payment mismatch');
      return booking;
    }
    const ids = booking.seats.map(s=>s.seatId);
    await lockRows(tx,ids);
    const now = new Date();
    const where = {id:{in:ids},eventId:booking.eventId,heldBy:booking.userId,
      holdId:booking.holdId,heldUntil:{gt:now},status:'AVAILABLE'};
    const valid = booking.status === 'PENDING' && booking.holdId && booking.event.date > now &&
      entity.currency === 'INR' && Number(entity.amount) === paise(payment.amount) &&
      payment.amount.equals(booking.totalAmount) && ids.length && await tx.seat.count({where}) === ids.length;
    if (valid) {
      const changed = await tx.seat.updateMany({where,data:{...released,status:'BOOKED'}});
      ensure(changed.count === ids.length,409,'Seat conflict');
    }
    await tx.payment.update({where:{id:payment.id},data:{
      status:valid?'SUCCESS':'REFUND_REQUIRED',razorpayPaymentId:entity.id
    }});
    return tx.booking.update({where:{id:booking.id},data:{status:valid?'CONFIRMED':'FAILED'}});
  });
}

export const verifyPaymentEndpoint = route(async (req,res) => {
  const {razorpayOrderId:order,razorpayPaymentId:id,razorpaySignature} = req.body;
  ensure(typeof order === 'string' && typeof id === 'string' && /^[\w-]{1,100}$/.test(id),400,'Invalid payment');
  const payment = await db.payment.findFirst({where:{razorpayOrderId:order,booking:{userId:req.user.id}}});
  ensure(payment,404,'Unknown order');
  if (!mock) verifySignature(order+'|'+id,razorpaySignature,secret);
  const entity = mock ? {order_id:order,id,status:'captured',amount:paise(payment.amount),currency:'INR'} :
    await gateway.payments.fetch(id);
  ensure(entity.order_id === order && entity.id === id,400,'Payment mismatch');
  const booking = await settle(entity);
  notify(req,booking.eventId);
  ensure(booking.status === 'CONFIRMED',409,'Payment received but seats unavailable. Refund review required. See My Tickets.');
  res.json({booking:{id:booking.id,bookingRef:booking.bookingRef,status:booking.status}});
});

export const razorpayWebhook = route(async (req,res) => {
  ensure(!mock,404,'Webhook disabled');
  verifySignature(req.body,req.headers['x-razorpay-signature'],webhookSecret);
  const event = JSON.parse(req.body.toString('utf8'));
  if (['payment.captured','order.paid'].includes(event.event)) {
    const booking = await settle(event.payload?.payment?.entity);
    notify(req,booking.eventId);
  }
  res.sendStatus(200);
});

export const getUserBookings = route(async (req,res) => {
  const before = Number(req.query.before);
  const bookings = await db.booking.findMany({
    where:{userId:req.user.id,...(validId(before)?{id:{lt:before}}:{})},
    select:{id:true,bookingRef:true,status:true,totalAmount:true,createdAt:true,checkedInAt:true,
      event:{select:{id:true,title:true,location:true,date:true}},
      seats:{select:{seat:{select:{row:true,number:true,category:true,holdId:true,heldUntil:true}}}},
      holdId:true,payment:{select:{status:true}}},
    orderBy:{id:'desc'},take:20
  });
  res.json(await Promise.all(bookings.map(async ({holdId,payment,seats,...b}) => ({
    ...b,totalAmount:Number(b.totalAmount),
    status:payment?.status === 'REFUND_REQUIRED'?'REFUND REVIEW':
      b.status === 'PENDING' && seats.some(({seat})=>seat.holdId !== holdId || !(seat.heldUntil > new Date()))?'EXPIRED':b.status,
    seats:seats.map(({seat:{row,number,category}})=>({seat:{row,number,category}})),
    qrCode:b.status === 'CONFIRMED' && !b.checkedInAt ? await generateQRCode(b.bookingRef) : null
  }))));
});

export const checkIn = route(async (req,res) => {
  const {bookingRef,eventId} = req.body;
  ensure(validId(eventId) && typeof bookingRef === 'string' && bookingRef.trim(),400,'Enter a ticket reference.');
  const result = await db.booking.updateMany({
    where:{bookingRef:bookingRef.trim(),eventId,event:{organizerId:req.user.id},status:'CONFIRMED',checkedInAt:null},
    data:{checkedInAt:new Date()}
  });
  ensure(result.count,409,'Invalid ticket for this event or already admitted.');
  const ticket = await db.booking.findUnique({where:{bookingRef:bookingRef.trim()},select:{_count:{select:{seats:true}}}});
  res.json({admitted:ticket._count.seats});
});
