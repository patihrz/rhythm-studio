# Rhythm Studio User Guide (Plain-English Beginner Guide)

**Rhythm Studio** is a local control dashboard and automation engine built for the official **PR.Social Worker API v1**.
Whereas a single-browser extension works inside the PR.Social website for one session, **Rhythm Studio** lets you paste one `prsa_...` API key, link up to **500 Instagram accounts**, set per-hour and per-day safety limits, and monitor live earnings from your Windows/macOS/Linux computer or Android device.

> A Full HD video walkthrough is included in this repository at [`docs/rhythm-studio-guide.mp4`](./docs/rhythm-studio-guide.mp4) with English captions at [`docs/rhythm-studio-guide.en.srt`](./docs/rhythm-studio-guide.en.srt).

---

## Part 1 — Using Rhythm Studio on Desktop (Windows, macOS, Linux)

### Step 1: What You Need First
1. **Node.js 20 or newer**: download from [https://nodejs.org](https://nodejs.org) (choose **LTS**) and install with default options.
2. **Google Chrome** or **Microsoft Edge** installed on your computer.
3. **Your PR.Social API Key**: open [https://pr.social/worker/key](https://pr.social/worker/key) and copy the token starting with `prsa_...` (keep this private!).

### Step 2: Download & Open the Folder
- Download the latest `rhythm-studio-v1.0.0.zip` and extract it to a simple folder (for example `C:\rhythm-studio`), **or** clone with Git:
  ```powershell
  git clone https://github.com/patihrz/rhythm-studio.git
  cd rhythm-studio
  ```
- *(Optional checksum check in Windows PowerShell: `Get-FileHash -Algorithm SHA256 .\rhythm-studio-v1.0.0.zip`)*

### Step 3: Install Packages & Start Locally
Open a terminal (**PowerShell** on Windows, **Terminal** on macOS/Linux) inside the `rhythm-studio` folder and run:

```powershell
npm install
Copy-Item .env.example apps/backend/.env
npm run migrate
npm run dev
```
*(On macOS/Linux, use `cp .env.example apps/backend/.env` instead of `Copy-Item`.)*

Wait until the terminal shows the backend running on port `3000` and the dashboard on `http://localhost:5173`. Keep this terminal window open while the worker runs.

### Step 4: Connect Your API Key & Start Your First Tasks
1. Open Chrome or Edge and visit **`http://localhost:5173`**.
2. Go to **API Manager**:
   - Paste your `prsa_...` API key.
   - Make sure **Offline Simulator Mode** is turned **OFF**.
   - Click **Save configuration**, then click **Test live connection** to confirm it says **Connected**.
3. Go to **IG Accounts**:
   - Click **+ Link accounts** and add your Instagram username(s) (for example `@your_ig_handle`).
   - Sign in by clicking **Browser login** (log into Instagram in the window that pops up) **or** paste session cookies using **Import cookies** until status says **Ready**.
   - If PR.Social asks for account confirmation, click **Check confirmation**.
4. Go to **Services** and click **Sync services** to load active **Follow on Instagram** and **Like on Instagram** jobs.
5. Go to **Worker & Quotas**, verify your hourly/daily limits and pacing delays, click **Save all settings**, and press **Start worker**.

You can track pulled/settled jobs under **API Orders**, view live charts on **Dashboard**, and switch between Light and Dark Forest themes under **Settings**.

---

## Part 2 — Using Rhythm Studio on Android (Termux + Quetta / Lemur)

Android phones cannot run desktop Playwright Chrome natively inside Termux without a heavy Linux container. The cleanest and lightest way on Android is running the **Rhythm Studio server in Termux** paired with the **Rhythm Studio Companion extension (`extension/`)** inside **Quetta** or **Lemur Browser**.

### Method 1: Run Directly on Your Android Phone

#### A. Install Termux (from F-Droid, NOT Google Play)
1. Install **Termux** from **[F-Droid](https://f-droid.org/packages/com.termux/)** *(the Play Store build is outdated and breaks modern Node.js installs)*.
2. Open Termux and run:
   ```bash
   pkg update && pkg upgrade -y
   pkg install nodejs-lts git -y
   ```
   *(Press `y` + Enter if prompted to continue).*

#### B. Clone, Install, and Launch in Termux
```bash
git clone https://github.com/patihrz/rhythm-studio.git
cd rhythm-studio
npm install
cp .env.example apps/backend/.env
npm run migrate
```

Start the backend and dashboard:
```bash
npm run dev:backend &
npm run dev:frontend
```
*(In Termux notification controls, enable **Acquire wakelock** and set Termux battery optimization to **Unrestricted** so Android does not sleep the server).*

#### C. Load the Companion Extension in Quetta / Lemur
1. Extract or copy the `extension/` folder from `rhythm-studio` onto your phone storage (for instance `Download/rhythm-studio/extension`).
2. Open **Quetta** or **Lemur Browser** → **Extensions** → enable **Developer mode** → load the `extension/` folder.
3. Open a browser tab and sign into **instagram.com** with the account you want to use.
4. Open another tab to **`http://localhost:5173`**:
   - Paste your `prsa_...` key in **API Manager** and save.
   - Link your Instagram handle in **IG Accounts**.
   - In **Worker & Quotas**, switch **Browser execution mode** to **`extension`**, click **Save all settings**, confirm the **Rhythm Companion** popup shows **Connected**, and click **Start worker**.

> **Advanced Note:** Running headless Playwright Chromium inside Termux requires `proot-distro` (`ubuntu`) + system `chromium` and at least **6 GB+ RAM**. Using **`extension` mode with Quetta/Lemur** is much lighter and recommended for Android.

---

### Method 2: Remote Control from Android / iPhone (Engine on PC or VPS)
If Rhythm Studio is running on your home PC or a VPS:
1. Connect your phone and PC to the **same Wi-Fi** (or use **Tailscale / Cloudflare Tunnel** remotely).
2. Open `http://<PC-IP>:5173` on your phone browser (Safari/Chrome) to start, pause, stop, or inspect orders and quotas anytime.

---

## Beginner FAQ

- **Why does Test live connection fail?**
  Double-check that your full `prsa_...` key from `https://pr.social/worker/key` has no extra spaces and **Offline Simulator Mode** is turned OFF.
- **Why does the worker say running but pull 0 orders?**
  Open **IG Accounts** and make sure at least one linked account shows **Ready** under Browser session and is not stuck unconfirmed.
- **Keep secrets safe:** Never share your `apps/backend/.env`, `dev.db`, or real `prsa_...` key with anyone.
