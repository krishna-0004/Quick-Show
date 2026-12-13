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
