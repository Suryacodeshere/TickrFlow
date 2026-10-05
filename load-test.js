import http from 'k6/http';
import { check, sleep } from 'k6';

// Test configuration
export const options = {
  stages: [
    { duration: '30s', target: 200 },  // Ramp up to 200 users over 30s
    { duration: '1m', target: 1000 },  // Spike to 1,000 concurrent users for 1 minute
    { duration: '30s', target: 0 },    // Ramp down to 0 users over 30s
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests should complete within 500ms
    http_req_failed: ['rate<0.05'],   // Less than 5% of requests should fail
  },
};

// The base URL of your deployed Render backend or frontend
// The base URL of your backend
const BASE_URL = 'http://localhost:5000';

export default function () {
  // 1. Simulate a user hitting the health check / keep-alive endpoint
  const healthRes = http.get(`${BASE_URL}/api/keep-alive`);
  
  check(healthRes, {
    'Health check is 200': (r) => r.status === 200,
  });

  sleep(1); // User waits 1 second

  // 2. Simulate a user fetching the list of events
  const eventsRes = http.get(`${BASE_URL}/api/events`);
  
  check(eventsRes, {
    'Events loaded successfully': (r) => r.status === 200,
  });
  
  // Wait between 1 and 3 seconds before next iteration to simulate real user behavior
  sleep(Math.random() * 2 + 1); 
}
