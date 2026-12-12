import express from 'express';
import {
  lockSeatsEndpoint,
  unlockSeatsEndpoint,
  createOrder,
  verifyPaymentEndpoint,
  checkIn,
  getUserBookings
} from '../controllers/bookingController.js';
import { authenticate, requireRole } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/check-in', authenticate, requireRole('ORGANIZER'), checkIn);
// Protected routes (require JWT)
router.post('/lock', authenticate, lockSeatsEndpoint);
router.post('/unlock', authenticate, unlockSeatsEndpoint);
router.post('/order', authenticate, createOrder);
router.post('/verify', authenticate, verifyPaymentEndpoint);
router.get('/my-bookings', authenticate, getUserBookings);

export default router;
