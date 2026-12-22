# CricBid — Real-Time Cricket Player Auction Platform

![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)
![Django](https://img.shields.io/badge/Django-REST_+_Channels-092E20?logo=django&logoColor=white)
![WebSockets](https://img.shields.io/badge/WebSockets-Realtime-010101)
![Vercel](https://img.shields.io/badge/Live-Vercel-000000?logo=vercel)

**Live demo:** [crick-auction-eight.vercel.app](https://crick-auction-eight.vercel.app)

CricBid is a full-stack platform for running cricket player auctions — from team and player registration to a live, real-time bidding room and a broadcast-quality LED display screen for the venue. An operator runs the entire auction from one laptop while every connected screen updates instantly over WebSockets.

## Key Features

- **Live auction engine** — real-time bidding over WebSockets with timer controls, SOLD/UNSOLD, skip, re-auction and full **undo** (including reversing completed sales).
- **Smart max-bid calculator** — backend-validated maximum bid per team that reserves purse for remaining squad size, role quotas (batters, bowlers, all-rounders, wicketkeepers) and overseas limits; invalid bids are rejected atomically.
- **LED broadcast screen** — fullscreen 16:9 stadium display with player spotlight, team budgets, countdown and animated SOLD/UNSOLD overlays; auto-reconnects and recovers state.
- **Operator console** — searchable player queue, live team panels, bid controls and an audit event log.
- **Self-registration portals** — shareable team and player registration links with logo/photo upload, bulk CSV/Excel import and public status checker.
- **Payments** — manual verification workflow with optional Razorpay integration.
- **Reports** — team spending, squad and role breakdowns exported as CSV, Excel and PDF.
- **Multi-tournament** — unlimited tournaments, teams and players with full isolation and role-based access.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Framer Motion, Axios, React Router |
| Backend | Python, Django, Django REST Framework, Django Channels, Daphne (ASGI) |
| Real-time | WebSockets, Redis channel layer |
| Database | PostgreSQL / MySQL / SQLite (via dj-database-url) |
| Storage & reports | Cloudinary, Pillow, openpyxl, ReportLab |
| Deployment | Vercel (frontend), Render (backend), WhiteNoise |

## Project Structure

```
backend/
  config/            settings, ASGI (Channels), URLs
  apps/
    users/           custom user, organizations, auth & roles
    tournaments/     tournaments, settings, categories, reports
    teams/           teams & self-registration
    players/         players, bulk import, status lookup
    payments/        payment tracking, Razorpay integration
    auction/         real-time engine, max-bid calculator, WebSocket consumers
frontend/src/        React app (operator console, LED display, admin, registration)
docs/                architecture and deployment guides
```

## Getting Started

**Prerequisites:** Python 3.11+, Node.js 20+.

```bash
git clone https://github.com/Vasundharadevii/Crick_Auction.git
cd Crick_Auction

# Backend
cd backend
python -m venv .venv && .venv\Scripts\activate     # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
python manage.py migrate
daphne -p 8000 config.asgi:application

# Frontend (new terminal)
cd frontend
cp .env.example .env
npm install && npm run dev
```

On Windows you can simply run `RUN_CRICBID.bat`. Deployment steps: [docs/FREE_DEPLOYMENT_GUIDE.md](docs/FREE_DEPLOYMENT_GUIDE.md) · full feature guide: [docs/GUIDE.md](docs/GUIDE.md).

## Author

**Vasundhara Devi Somarouthu** — [GitHub](https://github.com/Vasundharadevii) · [LinkedIn](https://www.linkedin.com/in/vasundharadevisomarouthu)
