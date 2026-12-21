# HammerSold Free Cloud Deployment Guide (Vercel + Render + Neon + Cloudinary)

This guide deploys HammerSold completely **FREE** (no credit card required on Neon, Cloudinary, or Vercel; Render Free Web Service for the Django + WebSockets backend; no Netlify).

---

## Architecture Overview

| Layer | Free Service | Purpose |
| :--- | :--- | :--- |
| **Frontend (React + Vite)** | **Vercel** (Hobby Free) | Global CDN, automatic HTTPS, React Router SPA |
| **Backend (Django + Daphne ASGI)** | **Render** (Free Web Service) | REST API + Live WebSockets (`wss://`) |
| **Database (PostgreSQL)** | **Neon** (Free Tier — never expires) | Persistent cloud database (preserves all data across restarts) |
| **Media Storage (Photos/Logos/QR)** | **Cloudinary** (Free Tier — 25 GB/mo) | Persistent uploads so player photos & logos never vanish on Render restarts |

---

## Important Free-Tier Limitations (Good to Know)

1. **Render Free Web Service Cold Start**: Spins down after **15 minutes of inactivity**. The first visitor after a pause waits ~30–50 seconds for wake-up. During an active live auction, keep the Operator Console open — its 25-second WebSocket heartbeat keeps the server awake!
2. **Single-Worker WebSockets**: Render Free runs 1 single process, so Django Channels' `InMemoryChannelLayer` works cleanly without needing Redis.
3. **Ephemeral Local Disk on Render**: Any file saved to Render's local disk disappears on restart. That is why **Cloudinary Free Tier** is wired into `settings.py` (`USE_CLOUDINARY=True`) to keep all player photos, team logos, and payment QR codes permanent.

---

## Step-by-Step Deployment Checklist

### Step 1: Push Your Updated Code to GitHub
Run in VS Code terminal (`c:\Users\Admin\OneDrive\Documents\Desktop\Crick_Auction`):
```powershell
git add .
git commit -m "Prepare HammerSold for free cloud deployment (Render, Vercel, Neon, Cloudinary)"
git push origin main
```
*(Your local `backend/db.sqlite3`, `.env`, and `.venv/` are safely ignored by `.gitignore` and are NEVER uploaded to GitHub.)*

---

### Step 2: Create Free PostgreSQL Database on Neon
1. Go to https://neon.tech and sign up with GitHub (Free).
2. Click **Create Project**:
   - Name: `cricbid`
   - Region: choose nearest (e.g. **Asia Pacific (Singapore)** for India)
   - Click **Create Project**.
3. Copy the **Connection String** (starts with `postgresql://...`). Save it safely — this is your `DATABASE_URL`.

---

### Step 3: Create Free Media Storage on Cloudinary
1. Go to https://cloudinary.com and sign up (Free — 25 GB/month).
2. Open the **Dashboard** (or **Programmable Media → Settings → API Keys**).
3. Copy these 3 values:
   - `Cloud Name` → `CLOUDINARY_CLOUD_NAME`
   - `API Key` → `CLOUDINARY_API_KEY`
   - `API Secret` → `CLOUDINARY_API_SECRET`

---

### Step 4: Deploy Django Backend on Render (Free)
1. Go to https://render.com and sign up with GitHub.
2. Click **New + → Web Service** (or **Blueprint** to auto-read `render.yaml`).
3. Connect your GitHub repo: `Vasundharadevii/Crick_Auction`.
4. Configure these exact settings:
   - **Name**: `cricbid-backend`
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3`
   - **Build Command**: `bash build.sh`
   - **Start Command**: `daphne -b 0.0.0.0 -p $PORT config.asgi:application`
   - **Instance Type**: **Free**
5. Add these **Environment Variables** on Render:
   - `PYTHON_VERSION` = `3.12.7`
   - `DJANGO_DEBUG` = `False`
   - `DJANGO_SECRET_KEY` = *(paste a long random 50-character string)*
   - `DATABASE_URL` = *(paste your Neon PostgreSQL connection string)*
   - `USE_CLOUDINARY` = `True`
   - `CLOUDINARY_CLOUD_NAME` = *(from Cloudinary)*
   - `CLOUDINARY_API_KEY` = *(from Cloudinary)*
   - `CLOUDINARY_API_SECRET` = *(from Cloudinary)*
   - `CORS_ALLOWED_ORIGINS` = `https://your-vercel-domain.vercel.app` *(update once Step 5 finishes)*
   - `CSRF_TRUSTED_ORIGINS` = `https://your-vercel-domain.vercel.app`
6. Click **Create Web Service**.
7. Once deployed, test your Render health URL:
   `https://<your-render-service>.onrender.com/api/health/`
   You should see: `{"status": "ok", "db_engine": "postgresql", "cloudinary_enabled": true, ...}`

---

### Step 5: Deploy React Frontend on Vercel (Free)
1. Go to https://vercel.com and sign up with GitHub.
2. Click **Add New → Project** and import `Vasundharadevii/Crick_Auction`.
3. Configure:
   - **Framework Preset**: `Vite`
   - **Root Directory**: click **Edit** and select `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Open **Environment Variables** and add:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com/api`
   *(Note: `VITE_WS_BASE_URL` and `VITE_MEDIA_BASE_URL` are automatically derived from `VITE_API_BASE_URL`, or you can explicitly set `VITE_WS_BASE_URL=wss://<your-render-service>.onrender.com/ws` and `VITE_MEDIA_BASE_URL=https://<your-render-service>.onrender.com`.)*
5. Click **Deploy**.
6. Copy your live Vercel URL (e.g. `https://crick-auction.vercel.app`).

---

### Step 6: Connect CORS & CSRF on Render
1. Go back to **Render → cricbid-backend → Environment**.
2. Set:
   - `CORS_ALLOWED_ORIGINS` = `https://<your-vercel-app>.vercel.app`
   - `CSRF_TRUSTED_ORIGINS` = `https://<your-vercel-app>.vercel.app,https://<your-render-service>.onrender.com`
3. Click **Save Changes** (Render redeploys automatically in ~1 min).

---

### Step 7: Migrate Existing Local SQLite Data Safely (Optional — Non-Destructive!)
Your local `backend/db.sqlite3` is NEVER deleted or modified. To copy your existing local users, tournaments, teams, and players into Neon PostgreSQL:

```powershell
# 1. Export local SQLite data safely (read-only)
cd backend
.\.venv\Scripts\python.exe manage.py dumpdata --natural-foreign --natural-primary --exclude contenttypes --exclude auth.permission --exclude admin.logentry --exclude sessions.session -o data_backup.json

# 2. Load into Neon PostgreSQL using your DATABASE_URL (does NOT touch db.sqlite3!)
$env:DATABASE_URL="postgresql://YOUR_NEON_CONNECTION_STRING"
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py loaddata data_backup.json

# 3. Create or verify your Website Admin login on Neon
.\.venv\Scripts\python.exe manage.py set_admin --name "Admin" --email "YOUR_EMAIL" --password "YOUR_PASSWORD" --remove-demo-admin

# Clear temporary env variable in terminal
Remove-Item Env:\DATABASE_URL
```
*(Or if you prefer a fresh cloud database with demo data, simply run `manage.py seed_demo_data` and `manage.py set_admin` against `DATABASE_URL`.)*
