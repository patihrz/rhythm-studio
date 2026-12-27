# Update Rhythm Studio v1.0.1 (keeps your data)

This update adds the HTTP 400 fix, API check status, order lifecycle labels, balance/limit fields that are never invented, consecutive API-error pause, PIN-protected phone access, and Discord plus Telegram webhook notifications.

**Kept intact when you follow the steps below:**
- the API key in `apps/backend/.env`
- accounts, orders, and settings in `apps/backend/prisma/dev.db`
- Instagram login sessions in `data/`
- the worker concurrency you already saved

Do not delete those data locations. Do not copy `.env.example` over an existing `.env`.

---

## 1. Stop Studio
Close the terminal that is running `npm run dev` with `Ctrl + C`. Make sure the worker has stopped.

## 2. Back up the current install
Copy the current folder, for example `C:\rhythm-studio`, to `C:\rhythm-studio-backup-2026-12-27`.

Minimum backup:
- `apps/backend/.env`
- `apps/backend/prisma/dev.db`
- the `data/` folder

## 3A. Update a Git install
In the root `rhythm-studio` folder:

```powershell
git pull origin main
npm install
npm run generate --workspace=apps/backend
npm run migrate:prod
npm run dev
```

## 3B. Update a ZIP install

1. Download `rhythm-studio-v1.0.1.zip` and its checksum file.
2. Verify the archive:

```powershell
Get-FileHash -Algorithm SHA256 .\rhythm-studio-v1.0.1.zip
```

3. Extract the zip to a temporary folder, for example `C:\rhythm-studio-v1.0.1`.
4. Copy **program files only** from the new folder into the existing install. Do not overwrite saved data.

Safe to overwrite:
- `apps/` except `apps/backend/.env` and `apps/backend/prisma/dev.db`
- `packages/`
- `extension/`
- `docs/`
- `package.json`, `package-lock.json`, `README.md`, `GUIDE-ID.md`, `GUIDE-EN.md`, `UPDATE-ID.md`, `UPDATE-EN.md`

Must keep:
- `apps/backend/.env`
- `apps/backend/prisma/dev.db`
- `apps/backend/prisma/dev.db-journal` if present
- `data/`

Example in-place PowerShell update:

```powershell
$old = "C:\rhythm-studio"
$new = "C:\rhythm-studio-v1.0.1"
Copy-Item "$new\apps\backend\src" "$old\apps\backend\src" -Recurse -Force
Copy-Item "$new\apps\backend\prisma\schema.prisma" "$old\apps\backend\prisma\schema.prisma" -Force
Copy-Item "$new\apps\backend\prisma\migrations" "$old\apps\backend\prisma\migrations" -Recurse -Force
Copy-Item "$new\apps\frontend" "$old\apps\frontend" -Recurse -Force
Copy-Item "$new\apps\worker" "$old\apps\worker" -Recurse -Force
Copy-Item "$new\packages" "$old\packages" -Recurse -Force
Copy-Item "$new\extension" "$old\extension" -Recurse -Force
Copy-Item "$new\package.json" "$old\package.json" -Force
Copy-Item "$new\package-lock.json" "$old\package-lock.json" -Force
Copy-Item "$new\README.md","$new\GUIDE-ID.md","$new\GUIDE-EN.md","$new\UPDATE-ID.md","$new\UPDATE-EN.md" $old -Force
```

If the extracted `apps\frontend` or `apps\worker` folders contain `node_modules`, ignore them. The next step installs dependencies.

5. In the existing install folder:

```powershell
cd C:\rhythm-studio
npm install
npm run generate --workspace=apps/backend
npm run migrate:prod
npm run dev
```

## 4. Check after updating
1. Open `http://localhost:5173`.
2. Confirm API Manager still shows the saved key.
3. Confirm Instagram accounts and login status are still listed.
4. Open **Worker & Quotas** and confirm hourly/daily limits and concurrency were not reset.
5. To control from a phone, open **Settings**, save a panel PIN, then open `http://PC-IP:5173` from the phone on the same Wi-Fi.
6. To enable alerts, open **Settings**, add your Discord webhook or Telegram bot, then send a test. The webhook URL and bot token are secrets.

If data is missing, stop Studio and restore the backed-up `.env`, `dev.db`, and `data/` folder.

## Android (Termux Ubuntu)
Enter `proot-distro login ubuntu`, stop the server, back up `~/rhythm-studio/apps/backend/.env`, `~/rhythm-studio/apps/backend/prisma/dev.db`, and `~/rhythm-studio/data`, then follow the same Git or ZIP steps in `~/rhythm-studio`.
