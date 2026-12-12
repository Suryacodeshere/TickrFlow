import express from 'express';
import { dashboard, createEvent, getAllEvents, getEventDetails } from '../controllers/eventController.js';
import { authenticate, requireRole } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', getAllEvents);
router.get('/dashboard', authenticate, requireRole('ORGANIZER'), dashboard);
router.get('/:id', (req,res,next) => req.headers.authorization ? authenticate(req,res,next) : next(), getEventDetails);
router.post('/', authenticate, requireRole('ORGANIZER'), createEvent);

export default router;
