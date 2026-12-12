import 'dotenv/config';
import { randomBytes } from 'node:crypto';

export const production = process.env.NODE_ENV === 'production';
export const mock = !production && process.env.ALLOW_MOCK_PAYMENT === 'true';
export const secret = process.env.JWT_SECRET || randomBytes(48).toString('hex');

export function validateConfig() {
  const required = ['DATABASE_URL'];
  if (production) required.push('FRONTEND_URL','JWT_SECRET');
  if (!mock) required.push('RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET');
  for (const key of required) {
    if (!process.env[key]?.trim() || process.env[key].includes('placeholder')) throw new Error('Configure ' + key);
  }
  if (production && (secret.length < 32 || new URL(process.env.FRONTEND_URL).protocol !== 'https:')) {
    throw new Error('Set a strong JWT_SECRET (32+ characters) and HTTPS FRONTEND_URL');
  }
}
