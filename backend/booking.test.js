import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import db from './src/config/db.js';
import { verifySignature, settle } from './src/controllers/bookingController.js';

test('signatures use exact webhook bytes',()=>{
  const raw = Buffer.from('{ "event": "order.paid" }');
  const signature = createHmac('sha256','test').update(raw).digest('hex');
  verifySignature(raw,signature,'test');
  assert.throws(()=>verifySignature(JSON.stringify(JSON.parse(raw)),signature,'test'));
  assert.throws(()=>verifySignature(raw,'invalid','test'));
});

const enabled = process.env.RUN_DB_TESTS === 'true';
test('reservation, checkout and entry on isolated Postgres', {skip:!enabled,timeout:45000},async t=>{
  assert.equal(process.env.NODE_ENV,'test');
  assert.equal(new URL(process.env.DATABASE_URL).hostname,'127.0.0.1');
  assert.equal(process.env.ALLOW_MOCK_PAYMENT,'true');
  const secret = randomUUID();
  const child = spawn(process.execPath,['src/server.js'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',JWT_SECRET:secret,REDIS_URL:'',DISABLE_RATE_LIMIT:'true'},stdio:['ignore','pipe','inherit']});
  t.after(async ()=>{child.kill();await db.$disconnect();});
  const [line] = await once(child.stdout,'data');
  const base = 'http://127.0.0.1:'+String(line).trim().split(' ').pop()+'/api/';
  async function api(path,user,body,status=200) {
    const response = await fetch(base+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt.sign({id:user.id},secret)}});
    const result = await response.json();
    if (status) assert.equal(response.status,status,JSON.stringify(result));
    return status ? result : response.status;
  }
  await t.test('OpenAPI paths and race isolation without Redis',async ()=>{
    const spec=await (await fetch(new URL('/openapi.json',base))).json();
    assert.ok(spec.paths['/api/bookings/lock'].post.security.length);
    assert.equal((await fetch(new URL('/docs/',base))).status,200);
    await api('demo/race',{id:1},{count:1000},400);
    await api('demo/race',{id:1},{count:10},503);
  });
  const account = role => db.user.create({data:{name:'Test',email:randomUUID()+'@example.org',role,password:'disabled'}});
  const [owner,other,a,b] = await Promise.all(['ORGANIZER','ORGANIZER','ATTENDEE','ATTENDEE'].map(account));
  const event = await api('events',owner,{title:'Integration',date:new Date(Date.now()+86400000),
    location:'Local',rows:['A'],seatsPerRow:3,seatCategories:{VIP:{rows:['A'],price:99.95}}},201);
  const {seats} = await api('events/'+event.id,a);
  const data = {eventId:event.id,seatIds:[seats[0].id]};
  const post = (path,user,body,status)=>api('bookings/'+path,user,body,status);
  await t.test('organizer isolation and role restrictions',async ()=>{
    assert.deepEqual(await api('events/dashboard',other),[]);
    await api('events/dashboard',a,undefined,403);
    const created = await api('auth/signup',a,{email:randomUUID()+'@example.org',password:randomUUID(),name:'Test',role:'ORGANIZER'},201);
    assert.equal(created.user.role,'ATTENDEE');
  });
  const codes = await Promise.all([a,b].map(u=>post('lock',u,data,0)));
  assert.deepEqual([...codes].sort(),[200,409]);
  const winner = codes[0]===200?a:b;
  const loser = winner===a?b:a;
  const {holdId} = (await api('events/'+event.id,winner)).seats[0];
  await t.test('partial group conflict rolls back and hold stays private',async ()=>{
    await post('lock',loser,{...data,seatIds:[seats[0].id,seats[1].id]},409);
    const view = await api('events/'+event.id,loser);
    assert.equal(view.seats[1].isLocked,false);
    assert.equal(view.seats[0].holdId,undefined);
  });
  const order = await post('order',winner,{...data,holdId},201);
  const verify = {razorpayOrderId:order.razorpayOrderId,razorpayPaymentId:randomUUID()};
  await t.test('retries confirm once, other users cannot confirm or reclaim',async ()=>{
    assert.equal(order.amount,99.95);
    assert.equal((await post('order',winner,{...data,holdId},201)).bookingId,order.bookingId);
    await post('verify',loser,verify,404);
    await Promise.all([1,2].map(()=>post('verify',winner,verify)));
    await post('lock',loser,data,409);
    const report=(await api('events/dashboard',owner))[0];
    assert.equal(report.booked,1);
    assert.equal(report.daily[0].revenue,99.95);
    assert.equal(report.tiers[0].sold,1);
    assert.match((await api('bookings/my-bookings',winner))[0].qrCode,/^data:image/);
  });
  await t.test('signed raw webhook replay is idempotent and altered bytes fail',async ()=>{
    const webhookKey = randomUUID();
    const receiver = spawn(process.execPath,['src/server.js'],{
      env:{...process.env,HOST:'127.0.0.1',PORT:'0',JWT_SECRET:secret,REDIS_URL:'',
        ALLOW_MOCK_PAYMENT:'false',RAZORPAY_KEY_ID:'rzp_test_local',RAZORPAY_KEY_SECRET:randomUUID(),
        RAZORPAY_WEBHOOK_SECRET:webhookKey},
      stdio:['ignore','pipe','inherit']
    });
    try {
      const [output] = await once(receiver.stdout,'data');
      const port = String(output).trim().split(' ').pop();
      const raw = JSON.stringify({event:'payment.captured',payload:{payment:{entity:{
        status:'captured',currency:'INR',amount:9995,order_id:verify.razorpayOrderId,id:verify.razorpayPaymentId
      }}}},null,2);
      const signature = createHmac('sha256',webhookKey).update(raw).digest('hex');
      const send = body => fetch('http://127.0.0.1:'+port+'/api/bookings/webhook',{
        method:'POST',body,headers:{'Content-Type':'application/json','X-Razorpay-Signature':signature}
      });
      assert.equal((await send(raw+' ')).status,400);
      assert.equal((await send(raw)).status,200);
      assert.equal((await send(raw)).status,200);
    } finally {receiver.kill();}
  });
  await t.test('admission is event scoped and single use',async ()=>{
    const pass = {eventId:event.id,bookingRef:order.bookingRef};
    await post('check-in',other,pass,409);
    const results = await Promise.all([1,2].map(()=>post('check-in',owner,pass,0)));
    assert.deepEqual(results.sort(),[200,409]);
  });
  await t.test('50 concurrent attempts on one seat yield exactly one winner',async ()=>{
    const participants = [];
    for (let batch=0;batch<5;batch++) {
      participants.push(...await Promise.all(Array.from({length:10},()=>account('ATTENDEE'))));
    }
    const durations=[];
    const started=performance.now();
    const results = await Promise.all(participants.map(async person=>{
      const start=performance.now();
      const status=await post('lock',person,{
      eventId:event.id,seatIds:[seats[2].id]
      },0);
      durations.push(performance.now()-start);
      return status;
    }));
    const wall=performance.now()-started;
    durations.sort((a,b)=>a-b);
    const percentile=p=>Number(durations[Math.ceil(p*durations.length)-1].toFixed(1));
    console.log('Lock burst (ms)',{p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),wall:Math.round(wall)});
    assert.equal(results.filter(code=>code===200).length,1);
    assert.equal(results.filter(code=>code===409).length,49);
  });
  await t.test('late capture cannot steal a newer hold',async ()=>{
    const next = {...data,seatIds:[seats[1].id]};
    const held = await post('lock',a,next);
    const late = await post('order',a,{...next,holdId:held.holdId},201);
    await db.seat.update({where:{id:seats[1].id},data:{heldUntil:new Date(0)}});
    await post('lock',b,next);
    const result = await settle({id:randomUUID(),order_id:late.razorpayOrderId,status:'captured',currency:'INR',amount:9995});
    assert.equal(result.status,'FAILED');
    assert.equal((await api('events/'+event.id,b)).seats[1].mine,true);
    assert.equal((await api('bookings/my-bookings',a))[0].status,'REFUND REVIEW');
  });
});
