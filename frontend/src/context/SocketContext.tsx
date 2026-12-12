'use client';

import { useEffect } from 'react';
import { io } from 'socket.io-client';

// Subscribe only while a seat map is mounted. Rejoin even after a transport reconnect.
export function useInventory(url: string, id: string, refresh: () => void, enabled=true) {
  useEffect(() => {
    if(!enabled)return;
    const socket = io(url, { transports: ['websocket'] });
    let pending: number | undefined;
    const schedule = () => {
      if (pending || document.hidden) return;
      pending = window.setTimeout(() => {
        pending = undefined;
        refresh();
      }, 250);
    };
    socket.on('connect', () => {
      socket.emit('join:event', id);
      schedule();
    });
    socket.on('inventory', schedule);
    document.addEventListener('visibilitychange', schedule);
    const poll = window.setInterval(schedule, 30000);
    return () => {
      clearInterval(poll);
      clearTimeout(pending);
      document.removeEventListener('visibilitychange', schedule);
      socket.disconnect();
    };
  }, [url, id, refresh,enabled]);
}
