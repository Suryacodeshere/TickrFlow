# TickrFlow

**Real-time event ticketing with group seat reservations, Razorpay checkout and QR check-in.**

[Public demo](https://tickr-flow-nu.vercel.app) · [How booking works](#how-booking-works) · [Test results](#test-results) · [Run locally](#run-locally) · [Author](https://github.com/Suryacodeshere)

**50 buyers, one seat.** In a local PostgreSQL test, 50 accounts requested the same seat concurrently. One request secured the hold, 49 received the expected HTTP 409 conflict, and none returned a server error. [See the test and assertions](backend/booking.test.js).

![TickrFlow suggesting adjacent balcony seats E4, E5 and E6 for a party of three, with an itemized order totaling ₹1,950](docs/seat-selection.png)

*Seat selection in the current build using sample event data. The public demo runs an earlier version.*

## What you can do

- **Find a show.** Search by artist, venue or city and filter by date. Choose seats on the map or ask TickrFlow for the lowest-priced adjacent seats for your group.
- **Book together.** Reserve up to ten seats for five minutes. Refresh the page without losing an active hold, complete checkout and download a QR pass from **My Tickets**.
- **Run an event.** Define seating rows and price tiers, track gross sales and occupancy, then admit a group with one QR scan or booking reference. Each organizer sees only their own dashboard data.

## How booking works

The hardest case is a payment that arrives after a seat changes hands. Suppose one buyer's hold expires and another buyer reserves the seat. When the first payment arrives, TickrFlow checks the original hold ID, owner and expiry again. It preserves the newer reservation and flags the earlier payment for refund review.

```mermaid
flowchart LR
    UI["Next.js web app"] -->|HTTP| API["Express API"]
    API -->|Prisma transactions| DB[("PostgreSQL")]
    API -->|Create order| Pay["Razorpay"]
    Pay -->|Signed webhook| API
    API -->|Seat map updates| Socket["Socket.IO"]
    Socket -->|Refresh availability| UI
    API -.->|Across replicas| Bus[("Redis Pub/Sub")]
    Bus -.-> Socket
```

| Engineering challenge | Design decision | Implementation |
| --- | --- | --- |
| Two groups request overlapping seats | Lock seat rows in a consistent order. Commit the whole group together or roll back the reservation. | [Reservation transaction](backend/src/controllers/bookingController.js) |
| The browser callback and webhook arrive together | Verify the webhook against its original bytes. Both paths lock the same payment row before confirming the booking. A retry of the same payment returns the existing outcome. | [Payment settlement](backend/src/controllers/bookingController.js) |
| A browser disconnects during checkout | PostgreSQL stores hold ownership and expiry. Socket.IO signals changes, and the browser fetches fresh inventory after reconnecting or returning to the tab. | [Inventory subscription](frontend/src/context/SocketContext.tsx) · [Seat map](frontend/src/app/events/%5Bid%5D/page.tsx) |
| An organizer manages many events | One organizer-scoped SQL query returns sales, booked seats and admission counts. The dashboard refreshes every 30 seconds. | [Reporting query](backend/src/controllers/eventController.js) |
| Two staff members scan the same ticket | A conditional update admits a confirmed booking only if it belongs to the organizer's event and has no previous check-in. | [Admission UI](frontend/src/components/Admission.tsx) · [API](backend/src/routes/bookingRoutes.js) |

**Why PostgreSQL and Redis?** Keeping holds and bookings in PostgreSQL lets the API validate and update them in one transaction. Redis distributes inventory changes between API instances. If a notification is missed, clients refresh on a 30-second interval and at known hold expiry.

## Test results

The following checks passed locally against an isolated database. The contention test measures correctness for one contested seat. Production throughput and live payment processing still need separate validation.

| Check | Observed result |
| --- | --- |
| [Node.js and PostgreSQL tests](backend/booking.test.js) | 9 passed, including overlapping reservations, organizer isolation, late capture, webhook replay and duplicate admission |
| [Playwright checkout](frontend/checkout.spec.ts) | Signed in, selected adjacent seats, reloaded during the hold, completed simulated payment and opened the QR pass at mobile width |
| Frontend quality | Production build and TypeScript checks passed. ESLint reported zero errors and warnings. |

The [GitHub Actions workflow](.github/workflows/test.yml) provisions PostgreSQL and runs the API tests, lint, production build and browser checkout on pushes and pull requests.

## Tech stack

| Layer | Tools |
| --- | --- |
| Web | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Framer Motion |
| API | Node.js 22, Express, Socket.IO, JWT, bcrypt, Google sign-in |
| Data | [PostgreSQL and Prisma](backend/prisma/schema.prisma), Redis Pub/Sub |
| Payments and entry | Razorpay, QR codes, browser camera scanning with manual entry fallback |
| Testing and delivery | Node.js test runner, Playwright, k6, GitHub Actions, [Vercel](frontend/vercel.json), [Render](backend/render.yaml) |

## Run locally

Install Node.js 22 and npm, then create an empty local PostgreSQL database named `tickrflow`. The local demo works without Redis, Google sign-in or Razorpay credentials.

### 1. Get the project

```sh
git clone https://github.com/Suryacodeshere/TickrFlow.git
cd TickrFlow
```

### 2. Configure the API

Create `backend/.env` and replace the database username and password with your local credentials.

```dotenv
NODE_ENV=development
DATABASE_URL=postgresql://user:password@127.0.0.1:5432/tickrflow
DIRECT_URL=postgresql://user:password@127.0.0.1:5432/tickrflow
FRONTEND_URL=http://localhost:3000
ALLOW_MOCK_PAYMENT=true
```

Run these commands from the repository root in your first terminal.

```sh
cd backend
npm ci
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

The [seed script](backend/prisma/seed.js) requires an empty local development database. It creates five sample events and prints the attendee and organizer credentials. Skip seeding if you already have data. Without a development `JWT_SECRET`, sessions expire when the API restarts.

### 3. Start the web app

Create `frontend/.env.local` with the following setting.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Open a second terminal at the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [TickrFlow](http://localhost:3000) and check [API readiness](http://localhost:5000/ready).

### 4. Try the full flow

Sign in as the seeded attendee, choose a show and reserve two adjacent seats. Refresh the page to check the countdown, then complete the simulated payment. Open **My Tickets** and copy the booking reference. Sign in as the seeded organizer, open that event's **Check in tickets** panel and enter the reference twice. The first attempt admits the group. The second is rejected.

## Developer reference

<details>
<summary><strong>Reproduce the tests</strong></summary>

Use a disposable local PostgreSQL database. The integration tests insert records, and the browser test completes a simulated purchase. Seed before running the integration tests if the suites share a database.

- **API** — Run `npm test` in `backend` for signature checks. For the full suite, set `NODE_ENV=test`, `ALLOW_MOCK_PAYMENT=true`, `RUN_DB_TESTS=true` and both database URLs to a migrated instance on `127.0.0.1`. Run `npm test` again.
- **Frontend** — Run `npm run lint` and `npm run build` in `frontend`. The build retrieves Outfit from Google Fonts.
- **Browser** — Build with `NEXT_PUBLIC_API_URL=http://127.0.0.1:55482`. Set `TEST_DATABASE_URL` to a freshly migrated and seeded database on `127.0.0.1`. Run `npx playwright install chromium` and `npm run test:e2e` in `frontend`. Alternatively, set `TEST_BROWSER=msedge` for an installed Edge browser. [Playwright](frontend/playwright.config.ts) starts the web app on port 3107 and the API on 55482.
- **Contention** — The separate [k6 script](load-test/booking-stress.js) creates 50 users on a disposable local API. Start that API on port 5000 with `DISABLE_RATE_LIMIT=true` in development only. Supply an available seat and its event ID from the test database.

```sh
k6 run -e EVENT_ID=1 -e SEAT_ID=1 load-test/booking-stress.js
```

</details>

<details>
<summary><strong>Deployment and payment operations</strong></summary>

- Set `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, a random `JWT_SECRET` of at least 32 characters and the exact HTTPS `FRONTEND_URL`. The API defaults to five pooled connections per replica. Adjust `connection_limit` in `DATABASE_URL` for the available database capacity.
- Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` on the API. Use separate test and live credentials. Production disables mock payments. Configure capture and subscribe the HTTPS endpoint `/api/bookings/webhook` to `payment.captured` and `order.paid`. Verify signature handling and delayed delivery in staging.
- **Refunds require manual action.** Review `REFUND_REQUIRED` payments, confirm the original transaction in Razorpay, process any refund there and reconcile the database. Check aging pending orders against provider records. An expired seat hold alone does not establish whether a payment failed.
- Set `NEXT_PUBLIC_API_URL` before building the frontend. Google sign-in requires matching `GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` settings and the correct browser origin. Keep secrets on the server.
- Use `backend` as the Render service root. Apply migrations as a release step. Use `npm run build` and `npm start` in `frontend`. Configure TLS, one trusted reverse proxy hop, WebSocket upgrades, backups and monitoring. For multiple API replicas, configure a shared `REDIS_URL` and rate limiting at the edge. Built-in limits apply per process.
- Public registration creates attendee accounts. Verify organizers before granting the `ORGANIZER` role through a controlled database administration process. Have them sign in again after the role change.
- Keep booking references private. Each QR pass admits the entire group together. Camera scanning requires a secure context and browser support for `BarcodeDetector`. Manual entry and USB scanners are alternatives.

</details>

<details>
<summary><strong>Upgrade an existing database</strong></summary>

1. Back up the database and rehearse on a restored copy. Schedule a write pause, drain active checkouts and reconcile pending orders. Legacy reservations lack hold IDs.
2. For a database created with `db push`, compare the schema with the [baseline migration](backend/prisma/migrations/0001_baseline/migration.sql). Only when it matches and has no migration history, run `npx prisma migrate resolve --applied 0001_baseline` in `backend`. Resolve other migration histories or schema drift before continuing.
3. Review duplicate gateway payment IDs and existing prices. The [reservation migration](backend/prisma/migrations/0002_reservations/migration.sql) converts amounts to decimals with two fractional digits. Check for email case collisions before normalizing existing accounts to lowercase.
4. Run `npx prisma migrate deploy` and `npm run db:generate` in `backend`. Assign existing events to verified organizers using trusted records. Unassigned events remain public but cannot appear on organizer dashboards or accept check-ins.
5. Audit previously self-selected organizer roles, retire demo accounts and rotate JWT secrets. Deploy the API and frontend together. Check `/ready`, compare seating and revenue with the backup and exercise test-mode payments before opening sales. For rollback, restore the backup with the previous application version.

</details>
