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
