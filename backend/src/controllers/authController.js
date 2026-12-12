import dotenv from 'dotenv';
dotenv.config();
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { OAuth2Client } from 'google-auth-library';

import { secret, production } from '../config/runtime.js';
let googleClient = null;

function getGoogleClient() {
  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }
  return googleClient;
}

export async function signup(req, res) {
  try {
    const { password } = req.body;
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({error:'Use a valid name, email and a password of at least 10 characters (max 72 bytes).'});
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: 'ATTENDEE',
      },
    });

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      secret,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Internal server error during signup' });
  }
}

export async function login(req, res) {
  try {
    const { password } = req.body;
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (typeof email !== 'string' || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid || (production && password === 'password123' && ['organizer@tickrflow.com','attendee@tickrflow.com'].includes(email))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      secret,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error during login' });
  }
}

export async function googleLogin(req, res) {
  try {
    const { token } = req.body;
    const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
    let userEmail, userName;
    {
      if (!token) {
        return res.status(400).json({ error: 'Google credential token is required' });
      }

      if (!GOOGLE_CLIENT_ID) {
        return res.status(500).json({ error: 'Google OAuth client ID is not configured on the server' });
      }

      let payload;
      try {
        const client = getGoogleClient();
        const ticket = await client.verifyIdToken({
          idToken: token,
          audience: GOOGLE_CLIENT_ID,
        });
        payload = ticket.getPayload();
      } catch (verifyErr) {
        console.error('Google token verification failed:', verifyErr.message);
        return res.status(401).json({ error: 'Invalid or expired Google authentication token' });
      }

      if (!payload?.email_verified || !payload.email) {
        return res.status(401).json({ error: 'Failed to verify Google authentication ID token' });
      }

      userEmail = payload.email.toLowerCase();
      userName = payload.name || payload.email.split('@')[0];
    }

    // Find or create user
    let user = await prisma.user.findUnique({
      where: { email: userEmail }
    });

    if (!user) {
      // Generate dummy password for external auth accounts
      const dummyRawPassword = crypto.randomUUID();
      const hashedPassword = await bcrypt.hash(dummyRawPassword, 10);

      user = await prisma.user.create({
        data: {
          email: userEmail,
          name: userName || userEmail.split('@')[0],
          password: hashedPassword,
          role: 'ATTENDEE'
        }
      });
    } else if (userName && user.name !== userName) {
      try {
        user = await prisma.user.update({
          where: { email: userEmail },
          data: { name: userName }
        });
      } catch (updateErr) {
        console.warn('Could not update user name:', updateErr.message);
      }
    }

    // Generate JWT token
    const jwtToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      secret,
      { expiresIn: '24h' }
    );

    res.json({
      token: jwtToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Google authentication internal error:', error);
    res.status(500).json({ error: 'Authentication service temporarily unavailable' });
  }
}

