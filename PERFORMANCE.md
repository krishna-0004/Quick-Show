# QuickShow Performance Baseline & Comparison

This document records **real, locally measured** performance data before and after the production upgrade. No numbers are estimated or interpolated.

## Hardware & Test Environment

- **CPU**: AMD Ryzen 7 7435HS (16 logical cores, ~3094 MHz)
- **Memory**: 15.82 GB RAM
- **OS**: Windows (`win32`, release `10.0.26300`, x64)
- **Node.js / npm**: `v22.20.0` / `10.9.3`
- **Database & Cache Target**: Local native Windows MongoDB single-node replica set (`rs0`) + local Memurai (Redis-compatible) with deterministic seed data (`backend/scripts/seedBaseline.mjs`: 21 users, 25 movies, 30 schedules, 150 bookings, 120 payments)
- **Rate-Limit Test Setting**: Rate limits configured via environment variables (`RATE_LIMIT_*`) and raised to `1,000,000` req/min *only* during local load testing so `429` responses do not distort throughput/latency baselines.

---

## Phase 1: Baseline (Before Changes)

### 1. Frontend Production Bundle Size (`vite build`)

Measured on `feat/production-upgrade` from `frontend/` using `vite build` (`vite v7.0.6`, 985 modules):

| Output Asset | Raw Size | Gzip Size | Notes |
| --- | --- | --- | --- |
| `dist/index.html` | 0.53 kB | 0.33 kB | Loads external Razorpay script synchronously |
| `dist/assets/index-CSMDBZcb.js` | 635.46 kB | 201.01 kB | Single monolithic JS chunk (Vite `> 500 kB` warning) |
| `dist/assets/index-CvTYDt9D.css` | 60.19 kB | 13.11 kB | Combined stylesheet |
| `dist/assets/1-DBTJow7K.png` | 1,040.29 kB | — | Unoptimized hero PNG |
| `dist/assets/5-D0jlroTm.jpeg` | 278.74 kB | — | Unoptimized hero JPEG |
| `dist/assets/2-y-xNWf_R.jpeg` | 250.33 kB | — | Unoptimized hero JPEG |
| `dist/assets/3-C4gS6uRO.jpeg` | 193.08 kB | — | Unoptimized hero JPEG |
| `dist/assets/4-Kaieri5O.jpeg` | 154.09 kB | — | Unoptimized hero JPEG |
| `dist/logo.png` | 98.89 kB | — | Unoptimized navbar/favicon PNG |
| `dist/assets/ajax-loader-BcnMEykj.gif` | 4.18 kB | — | `slick-carousel` asset |
| `dist/assets/slick-BlzDm7g2.svg` | 2.15 kB | 0.91 kB | `slick-carousel` font/icon |

*(Note: `frontend/src/assets/wallpapers/6.jpeg` [280.66 kB] and `7.jpeg` [292.57 kB] also sit unused in the repository.)*

### 2. API Throughput, Latency (p95) & Error Rate (Autocannon on Localhost)

*Pending execution*: Requires local MongoDB (`rs0`) + Memurai/Redis running and `autocannon` available, then running:
```bash
node backend/scripts/seedBaseline.mjs
node backend/scripts/benchmarkBaseline.mjs
```

### 3. Slow MongoDB Queries (`explain("executionStats")`)

*Pending execution*: Will be captured automatically by `backend/scripts/benchmarkBaseline.mjs` against the seeded local MongoDB replica set (`rs0`).

### 4. Lighthouse Scores (Localhost Production Preview)

*Pending execution*: Requires `lighthouse` installed (`npm install -D lighthouse` or global) and running against local backend + `vite preview` with Chrome.
