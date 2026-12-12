# Panduan Pakai Rhythm Studio (Bahasa Indonesia — Ramah Pemula)

**Rhythm Studio** adalah aplikasi kontrol lokal resmi untuk **PR.Social Worker API v1**.
Kalau **Rhythm Extension** (ekstensi IG) bekerja langsung di halaman web PR.Social untuk 1 akun browser, **Rhythm Studio** seperti mesin studio pusat: kamu cukup menaruh 1 kunci API PR.Social (`prsa_...`) lalu bisa menghubungkan banyak akun Instagram sekaligus (hingga 500 akun), mengatur batas aman per jam/per hari, dan memantau penghasilan secara otomatis di laptop/PC maupun HP Android.

> Video panduan lengkap juga tersedia di repo ini: [`docs/rhythm-studio-guide.mp4`](./docs/rhythm-studio-guide.mp4) (dengan subtitle [`docs/rhythm-studio-guide.en.srt`](./docs/rhythm-studio-guide.en.srt)).

---

## Bagian 1 — Cara Pakai di Laptop / PC (Windows, macOS, Linux)

### Langkah 1: Siapkan Bahan Utama
1. **Node.js versi 20 ke atas**: unduh di [https://nodejs.org](https://nodejs.org) (pilih tombol **LTS**), lalu install seperti aplikasi biasa (*Next → Next → Finish*).
2. **Google Chrome** atau **Microsoft Edge**: pastikan sudah terpasang di laptop.
3. **Kunci API PR.Social**: buka [https://pr.social/worker/key](https://pr.social/worker/key), lalu salin kode yang diawali `prsa_...` (simpan baik-baik, jangan dibagikan ke orang lain).

### Langkah 2: Unduh & Buka Folder Rhythm Studio
- Unduh file `.zip` rilis terbaru lalu ekstrak ke folder yang gampang diingat (misal `C:\rhythm-studio`), **atau** kalau memakai Git:
  ```powershell
  git clone https://github.com/patihrz/rhythm-studio.git
  cd rhythm-studio
  ```
- *(Jika unduh `.zip`, cek keaslian file di PowerShell dengan `Get-FileHash -Algorithm SHA256 .\rhythm-studio-v1.0.0.zip` lalu samakan dengan checksum resmi).*

### Langkah 3: Pasang & Nyalakan Aplikasi
Buka terminal (**PowerShell** di Windows atau **Terminal** di macOS/Linux) di dalam folder `rhythm-studio`, lalu jalankan berurutan:

```powershell
npm install
Copy-Item .env.example apps/backend/.env
npm run migrate
npm run dev
```
*(Untuk macOS/Linux, ganti `Copy-Item` menjadi `cp .env.example apps/backend/.env`.)*

Tunggu sebentar sampai terminal menampilkan tulisan backend aktif di port `3000` dan frontend di `http://localhost:5173`. Jangan tutup jendela terminal ini selama bot berjalan.

### Langkah 4: Hubungkan API Key & Akun Instagram Pertama
1. Buka browser Chrome/Edge lalu kunjungi: **`http://localhost:5173`**
2. Masuk ke menu **API Manager**:
   - Tempel kunci `prsa_...` milikmu.
   - Pastikan **Simulator Mock** dalam posisi **Mati (OFF)** supaya memakai server PR.Social asli.
   - Klik **Simpan konfigurasi**, lalu klik **Uji koneksi langsung** sampai muncul keterangan berhasil (*Connected*).
3. Masuk ke menu **Akun IG**:
   - Klik **+ Tautkan akun**, masukkan username IG kamu (misal `@username_ig`), lalu klik kirim.
   - Login akun IG tersebut dengan klik **Login browser** (lalu login IG seperti biasa di jendela yang terbuka) **atau** tempel cookie lewat **Impor cookie** sampai status berubah menjadi **Siap login**.
   - Jika diminta konfirmasi akun oleh PR.Social, klik **Cek konfirmasi**.
4. Masuk ke menu **Layanan**, klik **Sinkronisasi layanan** agar daftar **Follow on Instagram** dan **Like on Instagram** masuk.
5. Masuk ke menu **Worker & Batas**, atur batas aman per jam/per hari sesuai kenyamananmu, klik **Simpan semua pengaturan**, lalu klik **Mulai bot**.

Selesai! Kamu bisa memantau order di menu **Order API** dan grafik pendapatan di **Dashboard** (bisa juga pilih tema **Terang** atau **Gelap Hijau Hutan** di menu **Pengaturan**).

---

## Bagian 2 — Cara Pakai di HP Android (Termux + Quetta / Lemur)

Karena di HP Android belum ada Google Chrome desktop bawaan Playwright, cara paling ringan dan stabil adalah **menjalankan server Rhythm Studio di Termux** lalu memakai **ekstensi pendamping (`extension/`) di browser Android (Quetta atau Lemur)** untuk mengerjakan aksi Instagram-nya.

### Metode 1: Jalan Penuh di 1 HP Android (Termux + Quetta / Lemur)

#### A. Install Termux (Wajib dari F-Droid, Bukan Play Store)
1. Unduh dan pasang aplikasi **Termux** versi terbaru dari **[F-Droid](https://f-droid.org/packages/com.termux/)** *(versi Play Store sudah usang dan sering gagal install Node.js)*.
2. Buka Termux, ketik perintah berikut satu per satu lalu tekan **Enter**:
   ```bash
   pkg update && pkg upgrade -y
   pkg install nodejs-lts git -y
   ```
   *(Jika muncul pertanyaan `Do you want to continue? [Y/n]`, ketik `y` lalu Enter. Jika ditanya konfigurasi file, tekan Enter saja).*

#### B. Unduh & Jalankan Rhythm Studio di Termux
```bash
git clone https://github.com/patihrz/rhythm-studio.git
cd rhythm-studio
npm install
cp .env.example apps/backend/.env
npm run migrate
```

Lalu nyalakan aplikasinya di Termux:
```bash
npm run dev:backend &
npm run dev:frontend
```
*(Biarkan Termux berjalan; jika layar penuh notif baterai Android, aktifkan baterai **Tidak dibatasi / Unrestricted** untuk Termux dan nyalakan **Acquire wakelock** dari notifikasi Termux agar tidak dimatikan sistem).*

#### C. Pasang Ekstensi Pendamping di Quetta / Lemur Browser
1. Salin folder `extension/` (dari arsip `rhythm-studio-v1.0.0.zip` yang diekstrak ke penyimpanan internal HP, misalnya `Download/rhythm-studio/extension`).
2. Buka browser **Quetta** atau **Lemur** di Android → buka menu **Extensions / Ekstensi** → nyalakan **Developer mode** → pilih **Load / Muat dari folder (.zip atau folder `extension/`)** → pilih `extension/`.
3. Buka tab baru di Quetta/Lemur, login ke **Instagram.com** dengan akun IG yang ingin dipakai.
4. Buka tab lain ke **`http://localhost:5173`**, masuk menu **API Manager** → masukkan kunci `prsa_...` & simpan.
5. Masuk menu **Akun IG** → tautkan username IG yang sama.
6. Masuk menu **Worker & Batas**:
   - Pada **Mode eksekusi browser**, ubah ke **`extension`** → klik **Simpan semua pengaturan**.
   - Klik ikon ekstensi **Rhythm Companion** di browser untuk memastikan status **Connected** ke `localhost:3000`.
   - Klik **Mulai bot**.

> **Catatan pengguna lanjutan Android:** Jika ingin memakai mode `playwright` langsung di dalam Termux (tanpa ekstensi browser Android), kamu perlu menginstall Linux di Termux lewat `proot-distro` (`ubuntu`) + paket `chromium`, dan minimal membutuhkan HP dengan RAM **6 GB+**. Untuk kebanyakan HP Android, mode **`extension` via Quetta/Lemur jauh lebih ringan**.

---

### Metode 2: HP Hanya untuk Pantau & Kontrol (Bot Jalan di PC / VPS)
Kalau kamu sudah menyalakan Rhythm Studio di Laptop/PC atau VPS:
1. Hubungkan HP (Android atau iPhone/iPad) dan Laptop ke **Wi-Fi yang sama** (atau pakai **Tailscale / Cloudflare Tunnel** jika dari luar rumah).
2. Buka browser HP ke `http://<IP-LAPTOP>:5173`.
3. Kamu bisa **Mulai / Jeda / Stop worker**, cek akun, dan lihat grafik real-time langsung dari HP sementara proses beratnya berjalan aman di Laptop/PC.

---

## Pertanyaan Umum Pemula (FAQ)

- **Kenapa saat test koneksi di API Manager gagal?**
  Pastikan kunci `prsa_...` disalin utuh tanpa spasi dari `https://pr.social/worker/key`, dan tombol **Simulator Mock** dalam keadaan mati.
- **Kenapa akun IG sudah ditautkan tapi bot belum mengambil order?**
  Di menu **Akun IG**, pastikan **Sesi browser** bertuliskan **Siap login** (jika belum, klik **Login browser** atau **Impor cookie**) dan **Konfirmasi** bukan gagal.
- **Apakah aman memakai banyak akun sekaligus?**
  Atur angka **Maks / jam** dan **Jeda** di menu **Worker & Batas** secara wajar (default bawaan 12 follow/jam sudah konservatif). Jangan membagikan file `apps/backend/.env` maupun database `.db` ke siapa pun.
