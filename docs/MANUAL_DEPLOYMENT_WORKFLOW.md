# Manual Deployment & Local Preview Workflow

This workflow guarantees that **local edits in VS Code NEVER deploy automatically to production**. Production updates ONLY when you explicitly approve and publish them.

---

## 1. Local Development & Testing (Safe — Does NOT Touch Production)

1. Open the project in VS Code (`c:\Users\Admin\OneDrive\Documents\Desktop\Crick_Auction`).
2. Make and save changes freely — saving files only affects your computer.
3. Build & start the local server:
   - **Frontend build (for unified local preview):**
     ```powershell
     npm run build --prefix frontend
     ```
   - **Start local Django + Channels WebSocket server (serves both API & built frontend):**
     ```powershell
     backend\.venv\Scripts\python.exe -m daphne -b 127.0.0.1 -p 8000 config.asgi:application
     ```
   - Or for live hot-reload during development, run backend on `:8000` and `npm run dev --prefix frontend` on `:5173`.
4. Open **http://127.0.0.1:8000** in your browser and inspect every feature thoroughly.
   - Local development uses `backend/db.sqlite3` and `backend/media/`.
   - Production uses Neon PostgreSQL (`DATABASE_URL`) and Cloudinary (`USE_CLOUDINARY=True`) — completely isolated!

---

## 2. Keeping Local Git Commits Separate From Production

By default, Vercel and Render auto-deploy **only when commits are pushed to the configured production branch (`main`) on GitHub**.

- **Option A (Simplest — Local First, Push Only on Approval):**
  - Commit locally (`git add ...`, `git commit -m "..."`) and test locally.
  - Production is NOT updated until you explicitly run `git push origin main`.
- **Option B (Recommended for Extra Safety — Separate `dev` and `main` Branches):**
  1. Work and push backups on a development branch (`git checkout -b dev` → `git push origin dev`).
  2. In **Vercel Dashboard → Project Settings → Git**: verify **Production Branch** is `main` (and disable auto-deploy for non-production branches if desired).
  3. In **Render Dashboard → Service Settings → Build & Deploy**: verify **Branch** is `main` (or set **Auto-Deploy** to **Off** so Render deploys ONLY when you click **Manual Deploy → Deploy latest commit**!).

---

## 3. Manual Production Deployment (Only After Your Approval)

Once you have tested locally and approved the changes:

```powershell
# 1. Verify frontend builds cleanly
npm run build --prefix frontend

# 2. Verify backend tests pass
backend\.venv\Scripts\python.exe backend\manage.py test apps.auction -v 2

# 3. Review your changes (make sure no .env or secrets are staged)
git status

# 4. Stage, commit, and push to the production branch (main)
git add .
git commit -m "Approved release: <short summary>"
git push origin main
```

- Pushing to `main` updates **Vercel** (frontend, with strict `no-cache` on `index.html` + `version.json` so every user receives the exact same new version automatically) and **Render** (backend + automatic Neon PostgreSQL migrations via `backend/build.sh`).
- If you turned Render **Auto-Deploy = Off**, simply click **Manual Deploy → Deploy latest commit** in your Render dashboard after pushing!
