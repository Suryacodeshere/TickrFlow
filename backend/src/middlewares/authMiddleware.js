import jwt from 'jsonwebtoken';
import { secret } from '../config/runtime.js';
import db from '../config/db.js';

export async function authenticate(req,res,next) {
  let claims;
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new Error();
    claims = jwt.verify(header.slice(7), secret, { algorithms:['HS256'] });
    if (!Number.isInteger(claims.id)) throw new Error();
  } catch {
    return res.status(401).json({error:'Please sign in again.'});
  }
  try {
    req.user = await db.user.findUnique({where:{id:claims.id},select:{id:true,role:true}});
    if (!req.user) return res.status(401).json({error:'Account unavailable'});
    next();
  } catch (err) { next(err); }
}

export const requireRole = role => (req,res,next) => req.user?.role === role
  ? next() : res.status(403).json({error:'Access denied'});
