# Rhythm Studio (Rhythm Web) — PR.Social Worker API v1

A local-first desktop web dashboard, SQLite order queue, and multi-account Playwright worker built for the official **PR.Social Worker API v1** (`https://api.pr.social/api/v1`). Runs locally on Windows/macOS/Linux with Light and Dark Forest themes.

---

## Features

- **Official PR.Social Worker API v1 Client**: Connects with your `prsa_...` token (`/services`, `/accounts/add`, `/accounts`, `/getOrders`, `/getOrder`, `/report`, `/ignore`, `/cancel`, `/health`).
- **Multi-Account Instagram Fleet (Up to 500 Accounts)**: Link accounts in bulk, sign in via Playwright Chrome/Edge or import session cookies, monitor confirmation states, and track per-account server/local limits.
- **Smart Worker & Safety Guardrails**: Configurable parallel concurrency, hourly/daily Follow and Like caps, human-like randomized delays, 10-minute assignment TTL auto-ignore margin, and automatic `Try Again Later` cooldown protection.
- **Real-Time Telemetry & Audit Logs**: Live Socket.IO updates, 24-hour throughput chart, automatic `prsa_` token redaction in logs, and RFC-4180 CSV export.
- **Organic Light & Dark Forest UI**: Built with React 18, TypeScript, Tailwind CSS, and Indonesian/English (`ID / EN`) support.

---

## Prerequisites

- **Node.js 20+** (`node -v`) and **npm 10+** (`npm -v`)
- **Google Chrome** or **Microsoft Edge** installed (for Playwright browser sessions)

---

## Quick Start

### 1. Download & Extract
Clone this repository or download `rhythm-studio-v1.0.0.zip` and verify its SHA-256 checksum:

```powershell
git clone https://github.com/patihrz/rhythm-web.git
cd rhythm-web
```

*(If downloading a release `.zip`, verify on Windows PowerShell with:)*

```powershell
Get-FileHash -Algorithm SHA256 .\rhythm-studio-v1.0.0.zip
```

### 2. Install Dependencies & Configure Environment

```powershell
npm install
Copy-Item .env.example apps/backend/.env
```

Edit `apps/backend/.env` and set your local auth token and optional API token:
- `PORT=3000`
- `DATABASE_URL="file:./dev.db"`
- `LOCAL_AUTH_TOKEN=<your-local-secret>`
- `MOCK_MODE=false` (set `false` when using your live PR.Social API key)

### 3. Run Database Migration & Launch

```powershell
npm run migrate
npm run dev
```

This starts:
- **Web Dashboard**: `http://localhost:5173`
- **Backend API**: `http://localhost:3000`
- **Worker Engine**: Playwright / Hybrid runner

---

## Connecting Your PR.Social API Key & Running First Tasks

1. Open **[PR.Social API Key](https://pr.social/worker/key)** and copy your `prsa_...` API key.
2. In Rhythm Studio (`http://localhost:5173`), open **API Manager**, paste your API key, make sure **Simulator Mock Mode** is **OFF**, click **Save Configuration**, and run **Test Live Connection**.
3. Open **IG Accounts**, click **+ Link Accounts** (up to 500 Instagram usernames), then click **Browser Login** or **Import Cookies** so the browser session shows **Ready**.
4. Open **Services** and click **Sync Services** to fetch active `Follow on Instagram` and `Like on Instagram` rates.
5. Open **Worker & Quotas**, verify your hourly/daily limits, and click **Start Bot**. Completed orders report automatically via `/report` and appear in **API Orders** and **Dashboard**.

---

## Chrome Companion Extension (Optional)

If you want to run orders through the companion browser extension (`extension/`):
1. Open `chrome://extensions/` and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder inside this repository.
