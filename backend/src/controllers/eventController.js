import prisma from '../config/db.js';
import { getLockedSeatsForEvent } from '../config/redis.js';

function getFutureDate(daysAhead) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  d.setUTCHours(14, 0, 0, 0); // 19:30 IST (UTC+5:30)
  return d;
}

export async function createEvent(req, res) {
  try {
    const { title, description, date, location, rows, seatsPerRow, seatCategories } = req.body;

    if (!title || !date || !location || !rows || !seatsPerRow || !seatCategories) {
      return res.status(400).json({ error: 'Missing required event creation fields' });
    }

    // Parse seatsPerRow to integer
    const colsCount = parseInt(seatsPerRow, 10);
    if (isNaN(colsCount) || colsCount <= 0) {
      return res.status(400).json({ error: 'Invalid seats per row configuration' });
    }

    // seatCategories structure: { VIP: { rows: ['A', 'B'], price: 1500 }, General: { rows: ['C', 'D', 'E'], price: 500 } }
    const rowCategoryMap = new Map();
    for (const [categoryName, config] of Object.entries(seatCategories)) {
      const configRows = Array.isArray(config.rows) ? config.rows : [config.rows];
      for (const row of configRows) {
        rowCategoryMap.set(row.toUpperCase(), {
          name: categoryName,
          price: parseFloat(config.price) || 0
        });
      }
    }

    // Create the event in a transaction, then create seats
    const event = await prisma.$transaction(async (tx) => {
      const totalSeatsCount = rows.length * colsCount;
      
      const newEvent = await tx.event.create({
        data: {
          title,
          description: description || '',
          date: new Date(date),
          location,
          totalSeats: totalSeatsCount
        }
      });

      // Prepare seats data
      const seatsData = [];
      for (const rowLetter of rows) {
        const uRow = rowLetter.toUpperCase();
        const catInfo = rowCategoryMap.get(uRow) || { name: 'General', price: 500 };

        for (let col = 1; col <= colsCount; col++) {
          seatsData.push({
            eventId: newEvent.id,
            row: uRow,
            number: col,
            category: catInfo.name,
            price: catInfo.price,
            status: 'AVAILABLE'
          });
        }
      }

      // Bulk insert seats
      await tx.seat.createMany({
        data: seatsData
      });

      return newEvent;
    });

    // Return created event with its seats
    const eventWithSeats = await prisma.event.findUnique({
      where: { id: event.id },
      include: { seats: true }
    });

    res.status(201).json(eventWithSeats);
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Failed to create event and seats' });
  }
}

let seedPromise = null;

async function seedDefaultEventsIfEmpty() {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      await prisma.$transaction(async (tx) => {
        const count = await tx.event.count();
        if (count > 0) return;

        console.log('🌱 Database has 0 events. Auto-seeding default future events atomically...');

        const eventsData = [
          {
            title: 'Coldplay Live: Music of the Spheres',
            description: 'Experience Coldplay live in Mumbai. An evening filled with lights, color, and stellar performances.',
            date: getFutureDate(30),
            location: 'D.Y. Patil Stadium, Mumbai',
            totalSeats: 40,
            seatsConfig: [
              { rows: ['A', 'B'], cols: 8, category: 'VIP', price: 1500 },
              { rows: ['C', 'D'], cols: 8, category: 'General', price: 800 },
              { rows: ['E'], cols: 8, category: 'Balcony', price: 500 },
            ],
          },
          {
            title: 'Boiler Room: Techno Syndicate',
            description: 'An underground warehouse techno session featuring international underground producers and DJs.',
            date: getFutureDate(15),
            location: 'The Warehouse Project, Bangalore',
            totalSeats: 18,
            seatsConfig: [
              { rows: ['A'], cols: 6, category: 'VIP', price: 1200 },
              { rows: ['B', 'C'], cols: 6, category: 'General', price: 600 },
            ],
          },
          {
            title: 'Dua Lipa: Radical Optimism Tour',
            description: 'Global pop phenomenon Dua Lipa brings her electrifying arena tour with full stage production and live band.',
            date: getFutureDate(45),
            location: 'Jawaharlal Nehru Stadium, Delhi NCR',
            totalSeats: 36,
            seatsConfig: [
              { rows: ['A', 'B'], cols: 9, category: 'VIP', price: 1800 },
              { rows: ['C', 'D'], cols: 9, category: 'General', price: 900 },
            ],
          },
          {
            title: 'Arijit Singh: Symphony of Souls Live',
            description: 'A mesmerizing 3-hour orchestral concert featuring Arijit Singh accompanied by a 40-piece grand orchestra.',
            date: getFutureDate(60),
            location: 'Gachibowli Outdoor Stadium, Hyderabad',
            totalSeats: 40,
            seatsConfig: [
              { rows: ['A'], cols: 8, category: 'VIP', price: 2000 },
              { rows: ['B', 'C', 'D'], cols: 8, category: 'General', price: 1000 },
              { rows: ['E'], cols: 8, category: 'Balcony', price: 600 },
            ],
          },
          {
            title: 'Sunburn Electronic Arena: Goa',
            description: "Asia's largest dance music festival featuring world top DJs, cutting-edge visual laser stages, and seaside vibes.",
            date: getFutureDate(22),
            location: 'Vagator Beach Arena, Goa',
            totalSeats: 30,
            seatsConfig: [
              { rows: ['A', 'B'], cols: 6, category: 'VIP', price: 2500 },
              { rows: ['C', 'D', 'E'], cols: 6, category: 'General', price: 1200 },
            ],
          },
        ];

        for (const item of eventsData) {
          const created = await tx.event.create({
            data: {
              title: item.title,
              description: item.description,
              date: item.date,
              location: item.location,
              totalSeats: item.totalSeats,
            },
          });

          const seatsData = [];
          for (const { rows, cols, category, price } of item.seatsConfig) {
            for (const r of rows) {
              for (let col = 1; col <= cols; col++) {
                seatsData.push({
                  eventId: created.id,
                  row: r,
                  number: col,
                  category,
                  price,
                  status: 'AVAILABLE',
                });
              }
            }
          }

          await tx.seat.createMany({ data: seatsData });
        }
        console.log('✅ Auto-seeded 5 default future events and seats atomically.');
      });
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}

export async function getAllEvents(req, res) {
  try {
    await seedDefaultEventsIfEmpty().catch(err => {
      console.warn('Auto-seed default events check warning:', err.message);
    });

    const events = await prisma.event.findMany({
      orderBy: { date: 'asc' }
    });

    res.json(events);
  } catch (error) {
    console.error('Get all events error:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
}

export async function getEventDetails(req, res) {
  try {
    const eventId = parseInt(req.params.id, 10);
    if (isNaN(eventId)) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        seats: {
          orderBy: [
            { row: 'asc' },
            { number: 'asc' }
          ]
        }
      }
    });

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const lockedSeatsMap = await getLockedSeatsForEvent(eventId);

    const seatsWithLocks = (event.seats || []).map(seat => {
      const lockedBy = lockedSeatsMap[seat.id] || null;
      return {
        ...seat,
        isLocked: lockedBy !== null,
        lockedBy: lockedBy
      };
    });

    res.json({
      ...event,
      seats: seatsWithLocks
    });
  } catch (error) {
    console.error('Get event details error:', error);
    res.status(500).json({ error: 'Failed to fetch event details' });
  }
}

