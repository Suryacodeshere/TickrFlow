import http from 'k6/http';
import { check, fail } from 'k6';

import { Counter } from 'k6/metrics';
const wins = new Counter('reservations');
const conflicts = new Counter('conflicts');
export const options = {
  scenarios: {
    hotSeatStress: {
      executor: 'per-vu-iterations',
      vus: 50,          // 50 concurrent users
      iterations: 1,    // Each user makes exactly 1 attempt
      maxDuration: '10s'
    }
  },
  thresholds: {
    reservations: ['count==1'],
    conflicts: ['count==49'],
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
  }
};

const BASE_URL = __ENV.API_URL || 'http://localhost:5000';

// Setup phase: runs once. Here, we registers/logs in 50 test users to get their JWT tokens
export function setup() {
  const tokens = [];
  if (!__ENV.EVENT_ID || !__ENV.SEAT_ID) fail('Set EVENT_ID and SEAT_ID on a disposable test server');

  console.log(`🎬 Setup: Registering 50 unique users to simulate concurrent booking traffic...`);

  for (let i = 1; i <= 50; i++) {
    const email = `k6_user_${i}_${Date.now()}@test.com`;
    const password = 'password123';
    
    // Register
    const signupRes = http.post(`${BASE_URL}/api/auth/signup`, JSON.stringify({
      name: `K6 User ${i}`,
      email: email,
      password: password,
      role: 'ATTENDEE'
    }), {
      headers: { 'Content-Type': 'application/json' }
    });

    if (signupRes.status === 201) {
      const data = JSON.parse(signupRes.body);
      tokens.push({
        id: data.user.id,
        token: data.token
      });
    } else {
      console.warn(`⚠️ Failed to register test user ${i}: HTTP ${signupRes.status}`);
    }
  }

  console.log(`✅ Registered ${tokens.length} users successfully. Starting concurrency test...`);
  if (tokens.length !== 50) fail('Setup failed');
  return { tokens };
}

// Main virtual user execution loop
export default function (data) {
  // Get token for the current VU
  const vuIndex = __VU - 1;
  const userSession = data.tokens[vuIndex];

  if (!userSession) {
    console.error(`❌ No user session available for VU ${__VU}`);
    return;
  }

  // We all try to lock the exact same seat!
  const payload = JSON.stringify({eventId:Number(__ENV.EVENT_ID),seatIds:[Number(__ENV.SEAT_ID)]});
  const res = http.post(BASE_URL+'/api/bookings/lock',payload,{
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+userSession.token},
    responseCallback:http.expectedStatuses(200,409)
  });
  wins.add(res.status===200?1:0);
  conflicts.add(res.status===409?1:0);
  check(res,{'reservation or conflict':r=>r.status===200 || r.status===409});
}
