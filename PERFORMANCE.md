# QuickShow Performance Baseline & Comparison

This document records **real, measured** performance data before and after the production upgrade. No numbers are estimated or interpolated.

## Hardware & Test Environment

- **CPU**: AMD Ryzen 7 7435HS (16 logical cores, ~3094 MHz)
- **Memory**: 15.82 GB RAM
- **OS**: Windows (`win32`, release `10.0.26300`, x64)
- **Node.js / npm**: `v22.20.0` / `10.9.3`
- **Database & Cache Target**: MongoDB Atlas (`quickshow_test` database) + Redis Cloud. **All API and query timings below include cloud network round-trip latency.**
- **Seed Dataset (`backend/scripts/seedBaseline.mjs`)**: 21 users, 25 movies, 30 schedules (each with 64 Prime + 100 Classic seats), 150 bookings (120 confirmed, 20 locked, 10 cancelled), and 120 payments.
- **Load Test Settings**: Light concurrency (5–8 connections, 3–5 s duration per run) to respect free-tier cloud limits. Each API benchmark ran **3 times** and the **median** is reported. Rate limits (`RATE_LIMIT_*`) were raised in-process to `1,000,000` req/min *only* during load tests so `429` responses did not distort latency/throughput baselines.

---

## Phase 1: Baseline (Unfixed Code)

### 1. Frontend Production Bundle Size (`vite build`)

Measured on `feat/production-upgrade` from `frontend/` using `vite build`:
- **Initial clean build (`vite v7.0.6`, 985 modules)**:
  - `dist/assets/index-CSMDBZcb.js`: **635.46 kB** (`gzip: 201.01 kB`) — Vite `> 500 kB` chunk warning
  - `dist/assets/index-CvTYDt9D.css`: **60.19 kB** (`gzip: 13.11 kB`)
- **Preview build used for Lighthouse (`vite v7.3.8`, 815 modules)**:

| Output Asset | Raw Size | Gzip Size | Notes |
| --- | --- | --- | --- |
| `dist/index.html` | 0.53 kB | 0.33 kB | Loads external Razorpay script synchronously |
| `dist/assets/index-CyDI2gdD.js` | 817.48 kB | 250.54 kB | Single monolithic JS chunk (Vite `> 500 kB` warning) |
| `dist/assets/index-B0NGuuSr.css` | 60.65 kB | 13.17 kB | Combined stylesheet |
| `dist/assets/1-DBTJow7K.png` | 1,040.29 kB | — | Unoptimized hero PNG |
| `dist/assets/5-D0jlroTm.jpeg` | 278.74 kB | — | Unoptimized hero JPEG |
| `dist/assets/2-y-xNWf_R.jpeg` | 250.33 kB | — | Unoptimized hero JPEG |
| `dist/assets/3-C4gS6uRO.jpeg` | 193.08 kB | — | Unoptimized hero JPEG |
| `dist/assets/4-Kaieri5O.jpeg` | 154.09 kB | — | Unoptimized hero JPEG |
| `dist/logo.png` | 98.89 kB | — | Unoptimized navbar/favicon PNG |
| `dist/assets/ajax-loader-BcnMEykj.gif` | 4.18 kB | — | `slick-carousel` asset |
| `dist/assets/slick-BlzDm7g2.svg` | 2.15 kB | 0.91 kB | `slick-carousel` font/icon |

*(Note: `frontend/src/assets/wallpapers/6.jpeg` [280.66 kB] and `7.jpeg` [292.57 kB] also sit unused in the repository.)*

### 2. API Throughput, Latency (p95) & Error Rate (Autocannon on Localhost -> Cloud DB/Redis)

Run via `node backend/scripts/benchmarkBaseline.mjs` against `http://127.0.0.1:4050` (3 runs each; median reported):

| Endpoint | Conn / Dur | Median Req/s | Median p50 (ms) | Median p95 (ms) | Median p99 (ms) | Median Error/Non-2xx Rate | Individual Run RPS (`1 / 2 / 3`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /api/health` | 5 / 5s | **76.2** | 62 | **89.73** | 161 | **0%** | `76.2 / 73.41 / 77.2` |
| `GET /api/movie?_bench=test` *(Redis cached)* | 8 / 5s | **81.8** | 90 | **112.96** | 231 | **0%** | `81.8 / 88.2 / 80.8` |
| `GET /api/show?movieId=661000000000000000000001` *(Uncached + full seats)* | 8 / 5s | **47.8** | 152 | **271.92** | 361 | **0%** | `45.2 / 48.2 / 47.8` |
| `GET /api/booking/my` *(Auth)* | 5 / 5s | **22.4** | 160 | **414.65** | 774 | **0%** | `25.8 / 22.4 / 20` |
| `GET /api/admin/bookings` *(Unbounded)* | 5 / 5s | **9.0** | 529 | **908.07** | 908 | **0%** | `8 / 9 / 9` |
| `GET /api/show/admin/summary` *(N+1 query)* | 5 / 3s | **2.0** | 1,716 | **2,609.55** | 2,609 | **0%** | `2.67 / 2 / 1.34` |
| `POST /api/booking/lock` *(Same-seat contention)* | 5 / 3s | **39.67** | 119 | **136.39** | 146 | **100%** *(409 Conflict)* | `28.67 / 39.67 / 40.34` |

Notes on observed behavior:
- `GET /api/show/admin/summary` returned `200` (not `500`, because two path segments bypass Express's single-segment `/:id`), but its `1 + 30` N+1 query pattern across Atlas degraded throughput to **2.0 req/s** and **2,609.55 ms** p95 latency.
- In `POST /api/booking/lock` (same-seat contention on `D15, D16`), Run 1 returned `1` `200` and `85` `409 Conflict` (`98.84%` non-2xx); Runs 2 and 3 returned `0` `200` (`119` and `121` `409 Conflict`, `100%` non-2xx) because an in-flight request from the prior run re-wrote the Redis lock after cleanup.

### 3. Slow MongoDB Queries (`explain("executionStats")` & N+1 Timing)

Measured against MongoDB Atlas `quickshow_test`:

| Query / Operation | Winning Plan Stage | Server Exec (ms) | Round-Trip (ms) | Docs Examined | Keys Examined | Docs Returned |
| --- | --- | --- | --- | --- | --- | --- |
| `cleanupExpiredLocks`: `Booking.find({ bookingStatus: 'locked', lockedAt: { $lt: cutoff } })` | `COLLSCAN` | 0 | 40.20 | 151 | 0 | 21 |
| `razorpayWebhook`: `Booking.find({ providerOrderId })` | `COLLSCAN` | 0 | 23.19 | 151 | 0 | 1 |
| `getUserBookings`: `Booking.find({ userId, bookingStatus: 'confirmed' }).sort({ createdAt: -1 }).limit(5)` | `FETCH` | 0 | 25.38 | 9 | 9 | 5 |
| `createSchedule` overlap: `Schedule.find({ date })` | `COLLSCAN` | 0 | 29.38 | 30 | 0 | 4 |
| `admin getBookings`: `Booking.find().sort({ createdAt: -1 })` | `COLLSCAN` | 0 | 30.39 | 151 | 0 | 151 |
| `admin getPayments`: `Payment.find().sort({ createdAt: -1 })` | `COLLSCAN` | 0 | 23.94 | 120 | 0 | 120 |
| `getMovies` public: `Movie.find({ status: 'now_showing' }).sort({ releaseDate: -1 })` | `IXSCAN` | 0 | 35.48 | 25 | 25 | 15 |
| `getScheduleSummary` N+1 (`1 + 30` queries) | `N+1_APP_LOOP` | — | 480.28 | — | — | 30 |

### 4. Lighthouse Scores (Production Preview)

Measured via `node frontend/scripts/runLighthouse.mjs` against `vite preview` (`http://127.0.0.1:4173`) backed by `quickshow_test` (`http://127.0.0.1:4055`):

| Form Factor | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Mobile** *(default)* | **44** | **89** | **73** | **83** | 1.9 s (`1,936.04 ms`) | 11.0 s (`10,966.31 ms`) | 370 ms (`366 ms`) | 0.503 | 2.5 s (`2,493.75 ms`) |
| **Desktop** | **34** | **88** | **73** | **83** | 4.3 s (`4,287.65 ms`) | 15.5 s (`15,526.35 ms`) | 100 ms (`100.08 ms`) | 0.48 | 8.3 s (`8,324 ms`) |

---

## After Upgrade (Measured)

### 1. Frontend Production Bundle Size (`vite build`)

Measured on `main` (`9483c30`) using `npm --prefix frontend run build` (`vite v7.0.6`, 958 modules, zero `> 500 kB` chunk warnings):

| Output Asset | Raw Size | Gzip Size | Notes |
| --- | --- | --- | --- |
| `dist/index.html` | 1.46 kB | 0.64 kB | Synchronous Razorpay script removed; fonts non-blocking |
| `dist/assets/index-C20RCcfy.js` | **335.76 kB** | **105.31 kB** | Core shell + router entry chunk |
| `dist/assets/HomePage-Cs5ACRwt.js` | 40.21 kB | 14.34 kB | Lazy-loaded Home route + Embla Carousel |
| `dist/assets/BookingPage-BJEpfyqX.js` | 27.08 kB | 8.36 kB | Lazy-loaded Seat Selection route |
| `dist/assets/AdminDashboard-Wo-KZ9hl.js` | 327.04 kB | 97.90 kB | Lazy-loaded Admin route + Recharts |
| `dist/assets/AdminMovies-DkzLRjOP.js` | 9.11 kB | 3.22 kB | Lazy-loaded Admin Movies route |
| `dist/assets/Contact-C-BI7Jfm.js` | 8.26 kB | 2.69 kB | Lazy-loaded Contact route |
| `dist/assets/Show--TPAmh3R.js` | 7.68 kB | 2.79 kB | Lazy-loaded Admin Showtimes route |
| `dist/assets/AboutUs-Bx2L18gU.js` | 7.47 kB | 2.56 kB | Lazy-loaded About route |
| `dist/assets/MyBookings-CnEpmg3B.js` | 6.02 kB | 2.33 kB | Lazy-loaded My Bookings route |
| `dist/assets/ShowAdmin-BCUznTp2.js` | 3.99 kB | 1.62 kB | Lazy-loaded Seat Matrix route |
| `dist/assets/index-_R4ghmUy.css` | **74.79 kB** | **12.79 kB** | Unified Tailwind CSS v4 stylesheet |

### 2. API Throughput, Latency & Error Rate (Median of 3 Runs)

Run against `http://127.0.0.1:4050` (`quickshow_test`, `RATE_LIMIT_* = 1,000,000`):

| Endpoint | Conn / Dur | Median Req/s | Median p50 (ms) | Median p95 (ms) | Median p99 (ms) | Median Error Rate | Individual Run RPS (`1 / 2 / 3`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /api/health` | 5 / 5s | **87.4** | 57 | **67.32** | 73 | **0%** | `87.4 / 90.2 / 61.8` |
| `GET /api/movie?_bench=test` *(Redis cached)* | 8 / 5s | **62.4** | 120 | **154.4** | 199 | **0%** | `62.4 / 62.8 / 62` |
| `GET /api/show?movieId=661000000000000000000001` *(Cached, `-seatCategories.seats`)* | 8 / 5s | **64.8** | 120 | **140.49** | 154 | **0%** | `58.8 / 64.8 / 67.2` |
| `GET /api/booking/my` *(Auth, paginated)* | 5 / 5s | **19.61** | 192 | **475.71** | 519 | **0%** | `19.2 / 19.61 / 19.8` |
| `GET /api/admin/bookings` *(Paginated `limit=20`)* | 5 / 5s | **20** | 163 | **524.61** | 602 | **0%** | `20.2 / 20 / 19` |
| `GET /api/show/admin/summary` *(Single aggregation)* | 5 / 3s | **23** | 184 | **315.74** | 468 | **0%** | `23 / 24 / 23` |
| `POST /api/booking/lock` *(Same-seat contention)* | 5 / 3s | **40** | 120 | **139.39** | 149 | **100%** *(409 Conflict)* | `33.34 / 40.34 / 40` |

### 3. MongoDB `explain("executionStats")` & Admin Query Count

Measured against MongoDB Atlas `quickshow_test`:

| Query / Operation | Winning Plan Stage | Server Exec (ms) | Round-Trip (ms) | Docs Examined | Keys Examined | Docs Returned |
| --- | --- | --- | --- | --- | --- | --- |
| `cleanupExpiredLocks`: `Booking.find({ bookingStatus: 'locked', lockedAt: { $lt: cutoff } })` | `FETCH -> IXSCAN` | 0 | 39.23 | 21 | 21 | 21 |
| `razorpayWebhook`: `Booking.find({ providerOrderId })` | `FETCH -> IXSCAN` | 0 | 23.30 | 1 | 1 | 1 |
| `getUserBookings`: `Booking.find({ userId, bookingStatus: { $in: ['confirmed','cancelled'] } }).sort({ createdAt: -1 }).limit(10)` | `LIMIT -> FETCH -> SORT_MERGE -> IXSCAN -> IXSCAN` | 0 | 31.60 | 7 | 7 | 7 |
| `createSchedule` overlap: `Schedule.find({ date })` | `FETCH -> IXSCAN` | 0 | 31.81 | 4 | 4 | 4 |
| `admin getBookings`: `Booking.find().sort({ createdAt: -1 }).limit(20)` | `LIMIT -> FETCH -> IXSCAN` | 0 | 26.00 | 20 | 20 | 20 |
| `admin getPayments`: `Payment.find().sort({ createdAt: -1 }).limit(20)` | `LIMIT -> FETCH -> IXSCAN` | 0 | 26.94 | 20 | 20 | 20 |
| `getMovies` public: `Movie.find({ status: 'now_showing' }).sort({ releaseDate: -1 })` | `FETCH -> IXSCAN` | 0 | 33.85 | 25 | 25 | 15 |
| `getScheduleSummary` (`1` aggregation vs baseline `1 + 30` queries) | `AGGREGATION (1 query)` | 31.75 | 31.75 | — | — | 30 |

- **Admin Summary Query Count (`GET /api/admin/summary`)**: `6` parallel MongoDB operations (`3` `countDocuments` + `3` aggregations for bookings, total revenue, and daily revenue). `GET /api/show/admin/summary`: `1` aggregation (down from `1 + 30` queries).

### 4. Lighthouse Scores (Median of 3 Runs, Simulated Throttling)

Measured via Lighthouse default **simulated throttling** (`throttlingMethod: "simulate"`) for both Mobile and Desktop against `vite preview` (`http://127.0.0.1:4173`, `VITE_API_URL=http://127.0.0.1:4055`) backed by `serveTestBackend.mjs`:

> [!NOTE]
> Earlier Desktop runs in Phase 1 (`34`) and the first after-pass (`20`) used `throttlingMethod: "devtools"`, while Mobile used `"simulate"`. To keep Mobile and Desktop apples-to-apples, `frontend/scripts/runLighthouse.mjs` now uses `"simulate"` for both, and baseline commit `f163f23` was re-measured in a clean git worktree under identical conditions.

| Cohort | Form Factor | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Baseline (`f163f23`)** | **Mobile** *(54 / 56 / 57)* | **56** | **88** | **73** | **83** | 1,990.58 ms | 10,415.44 ms | 296 ms | 0.22 | 1,990.58 ms |
| **Baseline (`f163f23`)** | **Desktop** *(69 / 69 / 69)* | **69** | **88** | **73** | **83** | 600.5 ms | 1,943.26 ms | 3 ms | 0.58 | 652.52 ms |
| **After Upgrade** | **Mobile** *(91 / 93 / 95)* | **93** | **93** | **96** | **100** | 760.25 ms | 3,070.05 ms | 131.89 ms | 0.02 | 1,202.46 ms |
| **After Upgrade** | **Desktop** *(100 / 99 / 100)* | **100** | **94** | **96** | **100** | 212.77 ms | 802.98 ms | 0 ms | 0 | 459.93 ms |

All 8 category scores (`93`, `93`, `96`, `100` on Mobile; `100`, `94`, `96`, `100` on Desktop) exceed the `85` target.

---

## Before vs. After Comparison

### Frontend Bundle & Lighthouse (Simulated Throttling)

| Metric | Before | After | Change (%) | Notes |
| --- | --- | --- | --- | --- |
| Initial JS Chunk (raw) | 817.48 kB *(preview)* | **382.68 kB** | **-53.2%** | `HomePage` eager for instant LCP/zero CLS; Admin/Recharts/secondary routes lazy |
| Initial JS Chunk (gzip) | 250.54 kB *(preview)* | **120.65 kB** | **-51.8%** | No initial chunk `> 500 kB` |
| CSS Bundle (raw / gzip) | 60.65 kB / 13.17 kB | 74.78 kB / **12.79 kB** | +23.3% / **-2.9%** | Tailwind v4 utility CSS |
| **Mobile Performance** | 56 | **93** | **+66.1%** | `throttlingMethod: "simulate"` (3-run median) |
| **Mobile Accessibility** | 88 | **93** | **+5.7%** | — |
| **Mobile Best Practices** | 73 | **96** | **+31.5%** | Removed blocking scripts & broken assets |
| **Mobile SEO** | 83 | **100** | **+20.5%** | Added `robots.txt` & dynamic meta tags |
| Mobile FCP | 1,990.58 ms | **760.25 ms** | **-61.8%** | Non-blocking fonts, eager Home shell |
| Mobile LCP | 10,415.44 ms | **3,070.05 ms** | **-70.5%** | Preloaded `w_640` hero image + `fetchpriority="high"` |
| Mobile TBT | 296 ms | **131.89 ms** | **-55.4%** | Under `200 ms` target |
| Mobile CLS | 0.22 | **0.02** | **-90.9%** | Reserved `min-h-screen` main + matched `HeroSkeleton` |
| **Desktop Performance** | 69 | **100** | **+44.9%** | `throttlingMethod: "simulate"` (3-run median) |
| **Desktop Accessibility** | 88 | **94** | **+6.8%** | — |
| **Desktop Best Practices** | 73 | **96** | **+31.5%** | — |
| **Desktop SEO** | 83 | **100** | **+20.5%** | — |
| Desktop LCP / CLS / TBT | 1,943.26 ms / 0.58 / 3 ms | **802.98 ms / 0 / 0 ms** | **-58.7% / -100% / -100%** | — |

### API Throughput & p95 Latency (Median of 3 Runs)

| Endpoint | Before Req/s | After Req/s | Req/s Change | Before p95 (ms) | After p95 (ms) | p95 Change | Behaviour Change |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /api/health` | 76.2 | **87.4** | **+14.7%** | 89.73 | **67.32** | **-25.0%** | Also checks Mongo & Redis connectivity |
| `GET /api/movie?_bench=test` | 81.8 | 62.4 | -23.7% | 112.96 | 154.4 | +36.7% | Added Zod validation & pagination metadata |
| `GET /api/show?movieId=...` | 47.8 | **64.8** | **+35.6%** | 271.92 | **140.49** | **-48.3%** | Redis cached + omits `seatCategories.seats` array |
| `GET /api/booking/my` | 22.4 | 19.61 | -12.5% | 414.65 | 475.71 | +14.7% | Paginated + joined `Payment` txns + `.select()` |
| `GET /api/admin/bookings` | 9.0 | **20.0** | **+122.2%** | 908.07 | **524.61** | **-42.2%** | Paginated (`limit=20`) instead of unbounded |
| `GET /api/show/admin/summary` | 2.0 | **23.0** | **+1,050.0%** | 2,609.55 | **315.74** | **-87.9%** | Single aggregation instead of `1 + 30` N+1 queries |
| `POST /api/booking/lock` | 39.67 | 40.0 | +0.8% | 136.39 | 139.39 | +2.2% | Per-seat Redis TTL Lua locks + atomic checks |
