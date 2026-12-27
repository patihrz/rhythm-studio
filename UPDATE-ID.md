# Update Rhythm Studio v1.0.1 (tanpa menghapus data)

Pembaruan ini memperbaiki error 400 worker, pencatatan error yang disensor, dan jeda otomatis jika permintaan ditolak berulang.

**Yang tetap aman jika langkah di bawah diikuti:**
- kunci API di `apps/backend/.env`
- database akun, order, dan pengaturan di `apps/backend/prisma/dev.db`
- sesi login Instagram di folder `data/`

Jangan hapus ketiga lokasi itu. Jangan salin `.env.example` menimpa `.env` yang sudah ada.

---

## 1. Matikan Studio
Tutup jendela terminal yang menjalankan `npm run dev` dengan `Ctrl + C`. Pastikan worker sudah berhenti.

## 2. Cadangkan data lama
Salin folder instalasi yang sekarang, misalnya `C:\rhythm-studio`, ke `C:\rhythm-studio-backup-2026-12-27`.

Cadangan minimal:
- `apps/backend/.env`
- `apps/backend/prisma/dev.db`
- folder `data/`

## 3A. Update jika Anda memakai Git
Di folder utama `rhythm-studio`:

```powershell
git pull origin main
npm install
npm run generate --workspace=apps/backend
npm run migrate:prod
npm run dev
```

## 3B. Update jika Anda memakai file ZIP

1. Unduh `rhythm-studio-v1.0.1.zip` dan file checksum-nya.
2. Cek keaslian:

```powershell
Get-FileHash -Algorithm SHA256 .\rhythm-studio-v1.0.1.zip
```

3. Ekstrak zip ke folder sementara, misalnya `C:\rhythm-studio-v1.0.1`.
4. Salin **hanya file program** dari folder baru ke folder instalasi lama. Jangan timpa file data.

File/folder yang **boleh ditimpa**:
- `apps/` kecuali `apps/backend/.env` dan `apps/backend/prisma/dev.db`
- `packages/`
- `extension/`
- `docs/`
- `package.json`, `package-lock.json`, `README.md`, `GUIDE-ID.md`, `GUIDE-EN.md`, `UPDATE-ID.md`, `UPDATE-EN.md`

File/folder yang **wajib dibiarkan**:
- `apps/backend/.env`
- `apps/backend/prisma/dev.db`
- `apps/backend/prisma/dev.db-journal` jika ada
- `data/`

Contoh PowerShell untuk update di tempat:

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

Jika folder `apps\frontend` atau `apps\worker` di zip berisi `node_modules`, abaikan; `npm install` di langkah berikutnya yang memasang dependensi.

5. Di folder instalasi lama:

```powershell
cd C:\rhythm-studio
npm install
npm run generate --workspace=apps/backend
npm run migrate:prod
npm run dev
```

## 4. Cek setelah update
1. Buka `http://localhost:5173`.
2. Pastikan API Manager masih menampilkan kunci yang tersimpan.
3. Pastikan daftar akun IG dan status login masih ada.
4. Buka **Worker & Batas** dan pastikan batas jam/hari tidak kembali ke angka kosong.

Jika data hilang, matikan Studio lalu kembalikan file cadangan `.env`, `dev.db`, dan folder `data/`.

## Android (Termux Ubuntu)
Masuk `proot-distro login ubuntu`, hentikan server, cadangkan `~/rhythm-studio/apps/backend/.env`, `~/rhythm-studio/apps/backend/prisma/dev.db`, dan `~/rhythm-studio/data`, lalu jalankan langkah Git atau ZIP yang sama di `~/rhythm-studio`.
