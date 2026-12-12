import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { production, validateConfig } from './config/runtime.js';
import db from './config/db.js';
import auth from './routes/authRoutes.js';
import events from './routes/eventRoutes.js';
import bookings from './routes/bookingRoutes.js';
import swagger from 'swagger-ui-express';
import spec from './openapi.js';
import { connectRedis, publish, race } from './config/redis.js';
import { razorpayWebhook } from './controllers/bookingController.js';

validateConfig();
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const server = http.createServer(app);
const allowed = [process.env.FRONTEND_URL, ...production ? [] : ['http://localhost:3000','http://127.0.0.1:3000']].filter(Boolean).map(url=>new URL(url).origin);
const options = { origin:allowed, methods:['GET','POST'] };
const io = new Server(server,{cors:options,maxHttpBufferSize:4096});
const broadcast = id => io.to('event:'+id).emit('inventory');
app.set('notify',id=>{ broadcast(id); publish(id); });
io.on('connection',socket=>{
  socket.on('join:event',id=>{
    if (socket.data.event) socket.leave(socket.data.event);
    if (/^[1-9]\d{0,9}$/.test(String(id))) {
      socket.data.event = 'event:'+id;
      socket.join(socket.data.event);
    }
  });
});
app.use(cors(options));
app.use((req,res,next)=>{
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  next();
});
app.get('/health',(_,res)=>res.json({status:'ok'}));
app.get(['/ready','/api/keep-alive'],async (_,res)=>{
  try {
    await db.seat.findFirst({select:{holdId:true}});
    res.json({status:'ready'});
  } catch { res.sendStatus(503); }
});
app.post('/api/bookings/webhook',express.raw({type:'application/json',limit:'256kb'}),razorpayWebhook);
app.use(express.json({limit:'64kb'}));
const limiter = (limit,windowMs) => rateLimit({limit,windowMs,standardHeaders:true,legacyHeaders:false,
  message:{error:'Too many attempts. Please wait before retrying.'}});
if (production || process.env.DISABLE_RATE_LIMIT !== 'true') {
  app.use('/api/auth',limiter(20,600000));
  app.use('/api',limiter(240,60000));
}
app.get('/openapi.json',(_,res)=>res.json(spec));
app.use('/docs',swagger.serve,swagger.setup(spec,{swaggerOptions:{supportedSubmitMethods:[],validatorUrl:null}}));

let running=false;
app.post('/api/demo/race',limiter(5,60000), rateLimit({
  windowMs:60000,limit:20,keyGenerator:()=> 'all-demo-runs',
  message:{error:'Demo busy. Retry shortly.'}
}),async (req,res,next)=>{
  if (![10,25,50].includes(req.body?.count)) return res.status(400).json({error:'Choose 10, 25 or 50.'});
  if (running) return res.status(429).json({error:'A race is already running. Try again shortly.'});
  running=true;
  try {
    const results=await race(req.body.count);
    if (!results) return res.status(503).json({error:'Redis is offline.'});
    res.json(results);
  } catch(err){next(err);}
  finally {running=false;}
});

app.use('/api/auth',auth);
app.use('/api/events',events);
app.use('/api/bookings',bookings);
app.use((req,res)=>res.status(404).json({error:'Not found'}));
app.use((err,req,res,next)=>{
  if (res.headersSent) return next(err);
  const status = err.publicMessage ? err.status : err.type === 'entity.too.large' ? 413 :
    err instanceof SyntaxError ? 400 : err.code === 'P2002' ? 409 : 500;
  if (status >= 500) console.error('Request failed',req.path,err.code || err.name);
  res.status(status).json({error:err.publicMessage || (status >= 500 ? 'Service unavailable. Please retry.' : 'Invalid request.')});
});

await db.seat.findFirst({select:{holdId:true}});
connectRedis(broadcast);
server.listen(Number(process.env.PORT || 5000),process.env.HOST,()=>console.log('TickrFlow listening',server.address().port));
process.once('SIGTERM',()=>{
  io.close();
  server.close(async ()=>{await db.$disconnect(); process.exit(0);});
});
