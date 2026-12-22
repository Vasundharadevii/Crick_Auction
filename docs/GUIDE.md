# HammerSold — Cricket Player Auction Platform & Live LED Broadcast System

A complete full-stack cricket player auction management and real-time LED stadium broadcasting platform built with **React + TypeScript + Tailwind CSS + Framer Motion** and **Django + Django REST Framework + Django Channels (WebSockets) + MySQL/SQLite**.

---

## Key Features

- **Unlimited Tournaments, Teams & Players**: No hardcoded limits; complete multi-tournament isolation.
- **Live LED Broadcast Screen (`/auction/:tournamentId/display`)**:
  - Zero admin controls, pure fullscreen 16:9 futuristic blue stadium broadcast layout.
  - Tournament logo & title banner, pulsing `LIVE` badge, round & player counters.
  - Center illuminated holographic circular player spotlight with smooth animated transitions.
  - Left player profile HUD panel with icon-based details & stats.
  - Right current bidding team panel with animated logo, budget breakdown, max bid eligibility, countdown clock, and `"WAITING FOR FIRST BID"` standby state.
  - Prominent animated bottom-center current bid typography + bottom team budget & ticker strip.
  - Cinematic **SOLD!** (gold celebration) and **UNSOLD** overlays.
  - Automatic WebSocket reconnection and instant state recovery.
- **One-Laptop Operator Console (`/auction/:tournamentId/operator`)**:
  - Left searchable & filterable Player Queue (Upcoming / Sold / Unsold / All).
  - Center live block with custom bid option, countdown timer controls, and live audit event log.
  - Right Participating Teams panel displaying live **Dynamic Maximum Bid**, reserve required, remaining purse, and ineligible bid reasons.
  - Bottom tactile controls: `START AUCTION`, `NEXT PLAYER`, `BID +`, `BID −`, `TIMER START/PAUSE/RESET`, `SOLD`, `UNSOLD`, `SKIP`, `RE-AUCTION`, `UNDO` (reverses bids and even SOLD/UNSOLD sales!), `END AUCTION`, `OPEN DISPLAY`, `FULLSCREEN`.
- **Dynamic Backend-Validated Max Bid Calculator**:
  - Automatically reserves the exact minimum cost from the actual remaining eligible player pool to complete each team's required squad size and mandatory role quotas (batters, bowlers, all-rounders, wicketkeepers) and overseas limits.
  - Rejects invalid bids atomically on the backend.
- **Self-Registration Portals & Approvals**:
  - Unique shareable Team Self-Registration link (`/register/team/:token`) with logo upload.
  - Unique shareable Player Self-Registration link (`/register/player/:token`) with portrait upload, stats, and fee tracking.
  - Public Registration & Payment Status Checker (`/registration-status`).
  - Bulk player CSV/Excel import + downloadable template.
- **Payment Management**:
  - Full manual payment tracking & verification workflow (`PENDING`, `PAID`, `MANUALLY_VERIFIED`, `FAILED`, `REFUNDED`).
  - Optional Razorpay gateway integration when `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` are configured in `.env`.
- **Official Reports & Exports**:
  - Team-wise spending & squad reports, role breakdown, highest/lowest purchases.
  - Downloadable **CSV**, **Excel (`.xlsx`)**, and **PDF** reports.

---

## Project Structure

```text
Crick_Auction/
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── config/                # Settings, ASGI (Channels), URLs
│   └── apps/
│       ├── users/             # Custom User, Organization, Auth & Roles
│       ├── tournaments/       # Tournament, Settings, Categories, Reports
│       ├── teams/             # Teams & Public Self-Registration
│       ├── players/           # Players, Bulk CSV/Excel Import, Status Lookup
│       ├── payments/          # Payment Tracking & Optional Razorpay Integration
│       └── auction/           # Real-Time Engine, Max Bid Calculator, WebSockets, Seed Command
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── assets/            # Local broadcast stadium arena background
│       ├── components/
│       │   ├── broadcast/     # Modular LED Display components
│       │   ├── operator/      # Modular Operator Console components
│       │   └── dashboard/     # Modular Organizer Management tabs
│       ├── hooks/             # Auth context & WebSocket live sync hook
│       ├── layouts/
│       ├── pages/             # All Public, Organizer, Operator & Display pages
│       ├── services/          # API client & formatting helpers
│       └── types/             # TypeScript models
├── docs/
│   └── ARCHITECTURE.md
├── .env.example
└── start-dev.ps1
```

---

## Quick Start (Local Development)

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py makemigrations
python manage.py migrate
python manage.py seed_demo_data
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

*(You can also run `python manage.py runserver` during development — `daphne` is integrated in `INSTALLED_APPS` so WebSockets work out of the box with both `runserver` and `daphne`!)*

### 2. Frontend Setup (New Terminal)

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Demo Accounts (Seeded Demo Data)

| Role | Username | Password |
|------|----------|----------|
| Organizer / Admin | `organizer` | `cricbid123` |
| Auction Operator | `operator` | `cricbid123` |

### Conducting a Dual-Screen Test Auction
1. Sign in at `http://localhost:5173/login` using `organizer` / `cricbid123`.
2. Open the **Operator Console** at `http://localhost:5173/auction/1/operator`.
3. Click **Open Display** (or open `http://localhost:5173/auction/1/display` on a second monitor/TV/projector; double-click anywhere on the display to toggle fullscreen).
4. Place bids, test `BID +` / `BID −`, test invalid bids exceeding max bid, mark players **SOLD** / **UNSOLD**, try **UNDO**, and watch the LED display animate in real time!

---

## Optional Production Configuration

Copy `.env.example` to `.env` in the project root to configure:
- **MySQL 8+**: Set `DB_ENGINE=mysql`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` (create database `CREATE DATABASE cricbid_db CHARACTER SET utf8mb4;` first).
- **Redis Channel Layer**: Set `REDIS_URL=redis://127.0.0.1:6379/0` (install `channels-redis`).
- **Razorpay Payments**: Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- **Cloudinary Media**: Set `USE_CLOUDINARY=True` and your Cloudinary credentials.
