import db from '../config/db.js';
import { route, ensure, validId } from '../utils/http.js';

const fields = { id:true, title:true, description:true, location:true, date:true, totalSeats:true };

export const createEvent = route(async (req,res) => {
  const { title, location, date, description = '', rows, seatsPerRow, seatCategories } = req.body;
  const starts = new Date(date);
  ensure([title,location].every(v => typeof v === 'string' && v.trim() && v.length <= 160)
    && typeof description === 'string' && description.length <= 4000 && starts > new Date(),
    400, 'Enter a title, venue and future event date.');
  ensure(Array.isArray(rows) && rows.length && new Set(rows).size === rows.length &&
    rows.every(row => typeof row === 'string' && /^[A-Z0-9]{1,5}$/.test(row)) &&
    validId(seatsPerRow) && seatsPerRow <= 100 && rows.length * seatsPerRow <= 5000,
    400, 'Use unique row labels, up to 100 seats per row and 5,000 seats in total.');
  const tiers = new Map();
  for (const [category, config] of Object.entries(seatCategories ?? {})) {
    ensure(category.trim() && category.length <= 50 && Array.isArray(config?.rows) &&
      typeof config.price === 'number' && config.price >= 1 && config.price <= 100000 &&
      Number(config.price.toFixed(2)) === config.price, 400, 'Enter a valid tier and price in rupees.');
    for (const row of config.rows) {
      ensure(rows.includes(row) && !tiers.has(row), 400, 'Assign every row to exactly one tier.');
      tiers.set(row, { category, price:config.price });
    }
  }
  ensure(tiers.size === rows.length, 400, 'Assign every row to a price tier.');
  const seats = rows.flatMap(row => Array.from({ length: seatsPerRow }, (_,i) =>
    ({ row, number:i+1, ...tiers.get(row) })));
  res.status(201).json(await db.event.create({
    data: { organizerId:req.user.id, title:title.trim(), location:location.trim(), description,
      date:starts, totalSeats:seats.length, seats:{createMany:{data:seats}} }, select:fields
  }));
});

export const getAllEvents = route(async (req,res) => {
  const events = await db.event.findMany({
    where:{ date:{gt:new Date()} }, orderBy:[{date:'asc'},{id:'asc'}],
    select:{ ...fields, _count:{select:{ seats:{where:{status:'AVAILABLE'}} }} }
  });
  res.json(events.map(({_count,...event}) => ({ ...event, remaining:_count.seats })));
});

export const dashboard = route(async (req,res) => {
  const rows = await db.$queryRaw`
    SELECT e.id, e.title, e.date, e.location, e."totalSeats",
      COUNT(s.id)::int AS booked, COALESCE(SUM(s.price),0)::float8 AS revenue,
      (SELECT COUNT(*)::int FROM "Booking" b WHERE b."eventId"=e.id AND b."checkedInAt" IS NOT NULL) AS admitted,
      (SELECT json_agg(t) FROM (
        SELECT category, COUNT(*)::int AS capacity,
          COUNT(*) FILTER(WHERE status='BOOKED')::int AS sold,
          COUNT(*) FILTER(WHERE "heldUntil" > (now() AT TIME ZONE 'UTC'))::int AS held
        FROM "Seat" WHERE "eventId"=e.id GROUP BY category ORDER BY category
      ) t) AS tiers,
      (SELECT json_agg(d) FROM (
        SELECT to_char(b."createdAt" + interval '330 minutes','YYYY-MM-DD') AS day,
          SUM(b."totalAmount") AS revenue, COUNT(*)::int AS orders
        FROM "Booking" b WHERE b."eventId"=e.id AND b.status='CONFIRMED'
          AND b."createdAt" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - interval '31 days'
        GROUP BY 1 ORDER BY 1
      ) d) AS daily
    FROM "Event" e LEFT JOIN "Seat" s ON s."eventId"=e.id AND s.status='BOOKED'
    WHERE e."organizerId"=${req.user.id} GROUP BY e.id ORDER BY e.date DESC`;
  res.json(rows);
});

export const getEventDetails = route(async (req,res) => {
  const id = Number(req.params.id);
  ensure(validId(id),400,'Invalid event');
  const event = await db.event.findUnique({where:{id}, select:{
    ...fields, seats:{orderBy:[{row:'asc'},{number:'asc'}]}
  }});
  ensure(event,404,'Event not found');
  const now = new Date();
  const seats = event.seats.map(({heldUntil,heldBy,holdId,price,...seat}) => ({
    ...seat, price:Number(price), isLocked:heldUntil > now,
    heldUntil:heldUntil > now ? heldUntil : null,
    mine:heldUntil > now && heldBy === req.user?.id,
    holdId:heldUntil > now && heldBy === req.user?.id ? holdId : undefined
  }));
  res.json({...event, seats, serverTime:now});
});
