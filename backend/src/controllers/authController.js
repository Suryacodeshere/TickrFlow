import dotenv from 'dotenv';
dotenv.config();
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { OAuth2Client } from 'google-auth-library';

const getJwtSecret = () => process.env.JWT_SECRET || 'tickrflow-secret-jwt-token-key';
let googleClient = null;

function getGoogleClient() {
  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }
  return googleClient;
}

export async function signup(req, res) {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    // Check if role is valid
    const userRole = role === 'ORGANIZER' ? 'ORGANIZER' : 'ATTENDEE';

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
        role: userRole,
      },
    });

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      getJwtSecret(),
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
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      getJwtSecret(),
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
    const { token, email, name, isMock } = req.body;
    let userEmail = email;
    let userName = name;

    const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

    if (isMock) {
      // Mock login strictly disallowed in production or when not explicitly enabled via ALLOW_MOCK_AUTH
      const isMockAllowed = process.env.NODE_ENV !== 'production' && process.env.ALLOW_MOCK_AUTH === 'true';
      if (!isMockAllowed) {
        return res.status(403).json({ error: 'Mock Google login is disabled' });
      }
      if (!userEmail) {
        return res.status(400).json({ error: 'Email is required for mock Google login' });
      }
    } else {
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

      if (!payload || !payload.email) {
        return res.status(401).json({ error: 'Failed to verify Google authentication ID token' });
      }

      userEmail = payload.email;
      userName = payload.name || payload.email.split('@')[0];
    }

    // Find or create user
    let user = await prisma.user.findUnique({
      where: { email: userEmail }
    });

    if (!user) {
      // Generate dummy password for external auth accounts
      const dummyRawPassword = Math.random().toString(36).slice(-8) + Date.now().toString();
      const hashedPassword = await bcrypt.hash(dummyRawPassword, 10);

      user = await prisma.user.create({
        data: {
          email: userEmail,
          name: userName || userEmail.split('@')[0],
          password: hashedPassword,
          role: 'ATTENDEE'
        }
      });
      console.log(`👤 Registered new Google user: ${userEmail}`);
    } else if (userName && user.name !== userName) {
      try {
        user = await prisma.user.update({
          where: { email: userEmail },
          data: { name: userName }
        });
        console.log(`✏️ Updated Google user name: ${userEmail} → ${userName}`);
      } catch (updateErr) {
        console.warn('Could not update user name:', updateErr.message);
      }
    }

    // Generate JWT token
    const jwtToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      getJwtSecret(),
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

