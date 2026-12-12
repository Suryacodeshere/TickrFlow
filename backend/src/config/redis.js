import { createClient } from 'redis';
import { randomUUID } from 'node:crypto';

// Redis is only a notification bus. Durable seat ownership lives in PostgreSQL.
const source = randomUUID();
const channel = 'tickrflow:inventory';
let publisher;
export function connectRedis(broadcast) {
  if (!process.env.REDIS_URL) return;
  publisher = createClient({url:process.env.REDIS_URL,disableOfflineQueue:true});
  const subscriber = publisher.duplicate();
  for (const client of [publisher,subscriber]) {
    client.on('error', () => console.warn('Inventory bus unavailable. Clients will refresh via HTTP.'));
  }
  void publisher.connect().catch(()=>{});
  void subscriber.connect().then(()=>subscriber.subscribe(channel, raw=>{
    try {
      const event = JSON.parse(raw);
      if (event.source !== source && Number.isInteger(event.id)) broadcast(event.id);
    } catch { console.warn('Ignored invalid inventory update'); }
  })).catch(()=>{});
}

export function publish(id) {
  if (publisher?.isReady) void publisher.publish(channel,JSON.stringify({source,id})).catch(()=>{});
}

// Competition keys are random, server-generated and never reference ticket inventory.
export async function race(count) {
  if (!publisher?.isReady) return null;
  const key='tickrflow:demo:'+randomUUID();
  // Randomize submission order so the same buyer is not always first in the pipeline.
  const participants=Array.from({length:count},(_,i)=>i+1);
  for(let i=count-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [participants[i],participants[j]]=[participants[j],participants[i]];
  }
  const start=performance.now();
  const attempts=await Promise.all(participants.map(async id=>{
    try {
      const reply=await publisher.set(key,String(id),{NX:true,EX:30});
      return {id,ms:Math.round((performance.now()-start)*100)/100,won:reply==='OK'};
    } catch { return {id,ms:Math.round(performance.now()-start),error:true}; }
  }));
  return {engine:'Redis',attempts};
}
