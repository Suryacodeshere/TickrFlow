import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const realPrisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

let isPostgresAvailable = false;
let fallbackActive = false;
let connectionChecked = false;

// Precomputed bcrypt hash for 'password123'
const DEFAULT_PASSWORD_HASH = '$2a$10$vDVeX9599mlr/.TF2fLqzucsBme8X5G6dAaP5mkkALYApPKwDvkj6';

// Helper to get dynamic future dates
function getFutureDate(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(19, 30, 0, 0); // 7:30 PM
  return d;
}

// In-Memory Fallback Database
class MemoryDatabase {
  constructor() {
    this.init();
  }

  init() {
    // 1. Users (Only seed default demo accounts in non-production environments)
    this.users = process.env.NODE_ENV !== 'production' ? [
      {
        id: 1,
        email: 'organizer@tickrflow.com',
        name: 'Sarah (Organizer)',
        password: DEFAULT_PASSWORD_HASH,
        role: 'ORGANIZER',
        createdAt: new Date(),
      },
      {
        id: 2,
        email: 'attendee@tickrflow.com',
        name: 'Guest Attendee',
        password: DEFAULT_PASSWORD_HASH,
        role: 'ATTENDEE',
        createdAt: new Date(),
      },
    ] : [];

    // 2. Events (Always scheduled on a future date!)
    this.events = [
      {
        id: 1,
        title: 'Coldplay Live: Music of the Spheres',
        description: 'Experience Coldplay live in Mumbai. An evening filled with lights, color, and stellar performances.',
        daysAhead: 30,
        location: 'D.Y. Patil Stadium, Mumbai',
        totalSeats: 40,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 2,
        title: 'Boiler Room: Techno Syndicate',
        description: 'An underground warehouse techno session featuring international underground producers and DJs.',
        daysAhead: 15,
        location: 'The Warehouse Project, Bangalore',
        totalSeats: 18,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // 3. Seats
    this.seats = [];
    let seatCounter = 1;

    // Event 1 Seats (40 seats: 5 rows A-E x 8 cols)
    const rowsE1 = ['A', 'B', 'C', 'D', 'E'];
    for (const r of rowsE1) {
      const cat = (r === 'A' || r === 'B') ? 'VIP' : (r === 'E' ? 'Balcony' : 'General');
      const price = cat === 'VIP' ? 1500 : (cat === 'Balcony' ? 500 : 800);
      for (let col = 1; col <= 8; col++) {
        this.seats.push({
          id: seatCounter++,
          eventId: 1,
          row: r,
          number: col,
          category: cat,
          price,
          status: 'AVAILABLE',
        });
      }
    }

    // Event 2 Seats (18 seats: 3 rows A-C x 6 cols)
    const rowsE2 = ['A', 'B', 'C'];
    for (const r of rowsE2) {
      const cat = r === 'A' ? 'VIP' : 'General';
      const price = cat === 'VIP' ? 1200 : 600;
      for (let col = 1; col <= 6; col++) {
        this.seats.push({
          id: seatCounter++,
          eventId: 2,
          row: r,
          number: col,
          category: cat,
          price,
          status: 'AVAILABLE',
        });
      }
    }

    // 4. Bookings & Payments
    this.bookings = [];
    this.bookingSeats = [];
    this.payments = [];
    this.nextUserId = 3;
    this.nextEventId = 3;
    this.nextSeatId = seatCounter;
    this.nextBookingId = 1;
    this.nextPaymentId = 1;
  }

  // Format event with dynamic future date or explicit stored date
  formatEvent(ev) {
    return {
      ...ev,
      date: ev.date ? new Date(ev.date) : getFutureDate(ev.daysAhead || 30),
    };
  }

  // USER Operations
  user = {
    findUnique: async ({ where }) => {
      if (where.email) {
        return this.users.find(u => u.email.toLowerCase() === where.email.toLowerCase()) || null;
      }
      if (where.id) {
        return this.users.find(u => u.id === Number(where.id)) || null;
      }
      return null;
    },
    findFirst: async ({ where } = {}) => {
      if (!where) return this.users[0] || null;
      return this.user.findUnique({ where });
    },
    create: async ({ data }) => {
      const newUser = {
        id: this.nextUserId++,
        email: data.email,
        name: data.name,
        password: data.password,
        role: data.role || 'ATTENDEE',
        createdAt: new Date(),
      };
      this.users.push(newUser);
      return newUser;
    },
    update: async ({ where, data }) => {
      const user = await this.user.findUnique({ where });
      if (!user) throw new Error('User not found');
      Object.assign(user, data);
      return user;
    },
  };

  // EVENT Operations
  event = {
    findMany: async ({ orderBy } = {}) => {
      const formatted = this.events.map(ev => this.formatEvent(ev));
      if (orderBy?.date === 'asc') {
        formatted.sort((a, b) => a.date.getTime() - b.date.getTime());
      }
      return formatted;
    },
    findUnique: async ({ where, include }) => {
      const id = Number(where.id);
      const ev = this.events.find(e => e.id === id);
      if (!ev) return null;
      const formatted = this.formatEvent(ev);
      if (include?.seats) {
        const evSeats = this.seats
          .filter(s => s.eventId === id)
          .sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number);
        formatted.seats = evSeats;
      }
      return formatted;
    },
    findFirst: async ({ where, include } = {}) => {
      if (!where) return this.events[0] ? this.formatEvent(this.events[0]) : null;
      return this.event.findUnique({ where, include });
    },
    create: async ({ data }) => {
      const newEv = {
        id: this.nextEventId++,
        title: data.title,
        description: data.description || '',
        date: data.date ? new Date(data.date) : null,
        daysAhead: data.date ? null : 30,
        location: data.location,
        totalSeats: data.totalSeats,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.events.push(newEv);
      return this.formatEvent(newEv);
    },
  };

  // SEAT Operations
  seat = {
    findMany: async ({ where }) => {
      let result = [...this.seats];
      if (where?.eventId) {
        result = result.filter(s => s.eventId === Number(where.eventId));
      }
      if (where?.id?.in && Array.isArray(where.id.in)) {
        const idSet = new Set(where.id.in.map(Number));
        result = result.filter(s => idSet.has(s.id));
      }
      if (where?.status) {
        result = result.filter(s => s.status === where.status);
      }
      return result;
    },
    findUnique: async ({ where }) => {
      return this.seats.find(s => s.id === Number(where.id)) || null;
    },
    findFirst: async ({ where } = {}) => {
      if (!where) return this.seats[0] || null;
      const list = await this.seat.findMany({ where });
      return list[0] || null;
    },
    update: async ({ where, data }) => {
      const s = this.seats.find(seat => seat.id === Number(where.id));
      if (!s) throw new Error('Seat not found');
      Object.assign(s, data);
      return s;
    },
    updateMany: async ({ where, data }) => {
      let matching = [...this.seats];
      if (where?.id?.in) {
        const idSet = new Set(where.id.in.map(Number));
        matching = matching.filter(s => idSet.has(s.id));
      }
      if (where?.eventId) {
        matching = matching.filter(s => s.eventId === Number(where.eventId));
      }
      if (where?.status) {
        matching = matching.filter(s => s.status === where.status);
      }
      for (const s of matching) {
        Object.assign(s, data);
      }
      return { count: matching.length };
    },
    createMany: async ({ data }) => {
      for (const item of data) {
        this.seats.push({
          id: this.nextSeatId++,
          ...item,
        });
      }
      return { count: data.length };
    },
  };

  // BOOKING Operations
  booking = {
    create: async ({ data }) => {
      const newBooking = {
        id: this.nextBookingId++,
        bookingRef: data.bookingRef,
        userId: Number(data.userId),
        eventId: Number(data.eventId),
        totalAmount: Number(data.totalAmount),
        status: data.status || 'PENDING',
        qrCode: data.qrCode || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.bookings.push(newBooking);
      return newBooking;
    },
    findUnique: async ({ where, include }) => {
      const b = where.id != null
        ? this.bookings.find(item => item.id === Number(where.id))
        : this.bookings.find(item => where.bookingRef != null && item.bookingRef === where.bookingRef);
      if (!b) return null;
      const res = { ...b };
      if (include?.event) {
        res.event = this.formatEvent(this.events.find(e => e.id === b.eventId));
      }
      if (include?.seats) {
        const bSeats = this.bookingSeats.filter(bs => bs.bookingId === b.id);
        res.seats = bSeats.map(bs => ({
          ...bs,
          seat: this.seats.find(s => s.id === bs.seatId),
        }));
      }
      return res;
    },
    findFirst: async ({ where, include } = {}) => {
      if (!where) {
        return this.bookings[0] ? this.booking.findUnique({ where: { id: this.bookings[0].id }, include }) : null;
      }
      return this.booking.findUnique({ where, include });
    },
    count: async ({ where } = {}) => {
      if (!where) return this.bookings.length;
      const list = await this.booking.findMany({ where });
      return list.length;
    },
    findMany: async ({ where, include, orderBy }) => {
      let list = where?.userId ? this.bookings.filter(b => b.userId === Number(where.userId)) : [...this.bookings];
      if (orderBy?.createdAt === 'desc') {
        list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      return list.map(b => {
        const res = { ...b };
        if (include?.event) {
          res.event = this.formatEvent(this.events.find(e => e.id === b.eventId));
        }
        if (include?.seats) {
          const bSeats = this.bookingSeats.filter(bs => bs.bookingId === b.id);
          res.seats = bSeats.map(bs => ({
            ...bs,
            seat: this.seats.find(s => s.id === bs.seatId),
          }));
        }
        return res;
      });
    },
    update: async ({ where, data }) => {
      const b = this.bookings.find(item => item.id === Number(where.id));
      if (!b) throw new Error('Booking not found');
      Object.assign(b, data, { updatedAt: new Date() });
      return b;
    },
  };

  // BOOKING SEAT Operations
  bookingSeat = {
    createMany: async ({ data }) => {
      for (const item of data) {
        this.bookingSeats.push({ ...item });
      }
      return { count: data.length };
    },
    findMany: async ({ where }) => {
      return this.bookingSeats.filter(bs => bs.bookingId === Number(where.bookingId));
    },
  };

  // PAYMENT Operations
  payment = {
    create: async ({ data }) => {
      const p = {
        id: this.nextPaymentId++,
        bookingId: Number(data.bookingId),
        razorpayOrderId: data.razorpayOrderId,
        razorpayPaymentId: data.razorpayPaymentId || null,
        razorpaySignature: data.razorpaySignature || null,
        amount: Number(data.amount),
        status: data.status || 'PENDING',
        createdAt: new Date(),
      };
      this.payments.push(p);
      return p;
    },
    findUnique: async ({ where, include }) => {
      let p = null;
      if (where.razorpayOrderId) {
        p = this.payments.find(item => item.razorpayOrderId === where.razorpayOrderId);
      } else if (where.bookingId) {
        p = this.payments.find(item => item.bookingId === Number(where.bookingId));
      } else if (where.id) {
        p = this.payments.find(item => item.id === Number(where.id));
      }
      if (!p) return null;
      const res = { ...p };
      if (include?.booking) {
        const b = this.bookings.find(item => item.id === p.bookingId);
        if (b) {
          const bookingObj = { ...b };
          if (include.booking.include?.seats) {
            const bSeats = this.bookingSeats.filter(bs => bs.bookingId === b.id);
            bookingObj.seats = bSeats.map(bs => ({
              ...bs,
              seat: this.seats.find(s => s.id === bs.seatId)
            }));
          }
          if (include.booking.include?.user) {
            bookingObj.user = this.users.find(u => u.id === b.userId);
          }
          res.booking = bookingObj;
        }
      }
      return res;
    },
    findFirst: async ({ where, include } = {}) => {
      if (!where) return this.payments[0] || null;
      return this.payment.findUnique({ where, include });
    },
    update: async ({ where, data }) => {
      let p = null;
      if (where.bookingId) {
        p = this.payments.find(item => item.bookingId === Number(where.bookingId));
      } else if (where.id) {
        p = this.payments.find(item => item.id === Number(where.id));
      } else if (where.razorpayOrderId) {
        p = this.payments.find(item => item.razorpayOrderId === where.razorpayOrderId);
      }
      if (!p) throw new Error('Payment not found');
      Object.assign(p, data);
      return p;
    },
  };

  // Transaction support with promise queue serialization and scoped mutation rollback
  _txQueue = Promise.resolve();

  async $transaction(callback) {
    if (Array.isArray(callback)) {
      return Promise.all(callback);
    }
    if (typeof callback !== 'function') {
      return callback;
    }
    const run = async () => {
      const snap = {
        users: this.users.map(u => ({ ...u })),
        bookings: this.bookings.map(b => ({ ...b })),
        bookingSeats: this.bookingSeats.map(bs => ({ ...bs })),
        payments: this.payments.map(p => ({ ...p })),
        events: this.events.map(e => ({ ...e })),
        seats: this.seats.map(s => ({ ...s })),
        nextUserId: this.nextUserId,
        nextEventId: this.nextEventId,
        nextSeatId: this.nextSeatId,
        nextBookingId: this.nextBookingId,
        nextPaymentId: this.nextPaymentId,
      };

      try {
        return await callback(this);
      } catch (e) {
        this.users = snap.users;
        this.bookings = snap.bookings;
        this.bookingSeats = snap.bookingSeats;
        this.payments = snap.payments;
        this.events = snap.events;
        this.seats = snap.seats;
        this.nextUserId = snap.nextUserId;
        this.nextEventId = snap.nextEventId;
        this.nextSeatId = snap.nextSeatId;
        this.nextBookingId = snap.nextBookingId;
        this.nextPaymentId = snap.nextPaymentId;
        throw e;
      }
    };
    const p = this._txQueue.then(run, run);
    this._txQueue = p.catch(() => {});
    return p;
  }

  async $disconnect() {
    return Promise.resolve();
  }
}

const memoryDb = new MemoryDatabase();

let connectionCheckPromise = null;

// Determine backend availability once at startup for the lifetime of the process
async function testDbConnection() {
  if (connectionChecked) return isPostgresAvailable;
  if (connectionCheckPromise) return connectionCheckPromise;

  connectionCheckPromise = (async () => {
    try {
      await realPrisma.$connect();
      // Test a basic lightweight query
      await realPrisma.user.findFirst();
      isPostgresAvailable = true;
      fallbackActive = false;
      console.log('✅ PostgreSQL Database connected successfully!');
    } catch (err) {
      isPostgresAvailable = false;
      const isFallbackAllowed = process.env.ENABLE_FALLBACK_DB === 'true' && process.env.NODE_ENV !== 'production';
      if (!isFallbackAllowed) {
        console.error('❌ Remote PostgreSQL connection failed and fallback DB is disabled:', err.message);
        throw err;
      }
      fallbackActive = true;
      console.warn('⚠️ Remote PostgreSQL database unreachable or paused (' + err.message.slice(0, 100) + '...).');
      console.log('⚡ Resilient in-memory database locked for process lifetime.');
    } finally {
      connectionChecked = true;
    }
    return isPostgresAvailable;
  })();

  return connectionCheckPromise;
}

// Initiate check in background with explicit rejection handling
testDbConnection().catch((err) => {
  console.error('Startup database connection check failed:', err.message);
});

// Smart proxy that routes to PostgreSQL when available, or MemoryDatabase when offline
const prisma = new Proxy(realPrisma, {
  get(target, prop) {
    if (prop === '$transaction') {
      return async (cb) => {
        if (!connectionChecked) await testDbConnection();
        if (fallbackActive) {
          return memoryDb.$transaction(cb);
        }
        return target.$transaction(cb);
      };
    }

    if (prop === '$disconnect') {
      return async () => {
        try {
          await target.$disconnect();
        } catch (e) {}
        await memoryDb.$disconnect();
      };
    }

    // Handled models: user, event, seat, booking, bookingSeat, payment
    if (['user', 'event', 'seat', 'booking', 'bookingSeat', 'payment'].includes(prop)) {
      return new Proxy(target[prop] || {}, {
        get(mTarget, mProp) {
          return async function (...args) {
            if (!connectionChecked) await testDbConnection();
            if (fallbackActive) {
              const handler = memoryDb[prop]?.[mProp];
              if (typeof handler !== 'function') {
                throw new Error(`Prisma method "${prop}.${String(mProp)}" is not supported in resilient memory mode.`);
              }
              return handler(...args);
            }
            const origMethod = target[prop]?.[mProp];
            if (typeof origMethod !== 'function') {
              return origMethod;
            }
            return origMethod.apply(target[prop], args);
          };
        }
      });
    }

    return target[prop];
  }
});

export async function getDbStatus() {
  await testDbConnection().catch(() => {});
  return { isPostgresAvailable, fallbackActive };
}

export default prisma;
export { memoryDb };
