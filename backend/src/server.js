import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { rateLimit } from 'express-rate-limit';

import authRoutes from './routes/authRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import { connectRedis } from './config/redis.js';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// Robust CORS options validating complete origin URLs
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname;

      // Allow exact localhost or 127.0.0.1
      if (host === 'localhost' || host === '127.0.0.1') return callback(null, true);

      // Allow local private network IP addresses (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
      if (/^(10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/.test(host)) return callback(null, true);

      // Allow exact configured FRONTEND_URL
      if (process.env.FRONTEND_URL) {
        try {
          const frontendParsed = new URL(process.env.FRONTEND_URL);
          if (parsed.origin === frontendParsed.origin) return callback(null, true);
        } catch (_) {}
      }

      // Allow Vercel preview and production deployments owned by TickrFlow / Surya
      if (host === 'tickrflow.vercel.app' || host.endsWith('-suryas-projects-b65a9565.vercel.app')) {
        return callback(null, true);
      }

      if (process.env.NODE_ENV !== 'production') return callback(null, true);
    } catch (_) {}

    callback(new Error(`CORS: Origin ${origin} not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

// Initialize Socket.IO
const io = new Server(server, {
  cors: corsOptions
});

// Store io instance on app to make it accessible in controllers
app.set('socketio', io);

// Global Middlewares
app.use(cors(corsOptions));

// Rate Limiting (Only apply in production to allow local load testing)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // Limit each IP to 200 requests per window
  standardHeaders: true, 
  legacyHeaders: false, 
  message: { error: 'Too many requests from this IP, please try again after 15 minutes' },
});

if (process.env.DISABLE_RATE_LIMIT !== 'true' || process.env.NODE_ENV === 'production') {
  app.use('/api', apiLimiter);
}

// IMPORTANT: Razorpay webhook requires the raw body to verify signature.
// We must place this route BEFORE applying express.json() globally.
app.post('/api/bookings/webhook', express.raw({ type: 'application/json' }));

// For all other routes, parse JSON bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Redis Keep-Alive Check (For Upstash & Cron jobs)
app.get('/api/keep-alive', async (req, res) => {
  try {
    const { redisClient } = await import('./config/redis.js');
    if (redisClient.isReady) {
      await redisClient.ping();
      res.json({ status: 'alive', message: 'Redis pinged successfully' });
    } else {
      res.status(500).json({ status: 'error', message: 'Redis not ready' });
    }
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);

// Socket.IO Room Coordination
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // Room subscription for event page seat map tracking
  socket.on('join:event', (eventId) => {
    const roomName = `event:${eventId}`;
    socket.join(roomName);
    console.log(`👤 Client ${socket.id} joined room: ${roomName}`);
  });

  socket.on('leave:event', (eventId) => {
    const roomName = `event:${eventId}`;
    socket.leave(roomName);
    console.log(`👤 Client ${socket.id} left room: ${roomName}`);
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// Graceful Start Server
const PORT = process.env.PORT || 5000;

async function bootstrap() {
  try {
    // Connect to Redis (falls back to memory lock manager if offline)
    await connectRedis();

    server.listen(PORT, () => {
      console.log(`🚀 TickrFlow Server running on port ${PORT}`);
      console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('❌ Failed to bootstrap the server:', error);
    process.exit(1);
  }
}

bootstrap();
