# INDRI CLASS — Dashboard (Firebase)

Dashboard web responsif berbahasa Indonesia untuk INDRI CLASS (English Learning — Learning Made Personal), kursus bahasa Inggris rumahan di Baubau tingkat SD–SMA, dibimbing langsung oleh Ms. Indri. Hanya owner/administrator yang memakai sistem.

Identitas brand: Pine Green `#2E7D5B`, Sage Green `#B7C9A3`, Sunny Yellow `#FFD75E`, Warm Cream `#FBF8EF`; Manrope ExtraBold untuk judul, Nunito Sans untuk isi. Layanan: Private Class, Group Class, dan Home Class (guru datang ke rumah siswa, dikelola sebagai Private Class).

Stack gratis awal:

- **Firebase Hosting** untuk akses langsung dari web.
- **Firebase Authentication** email/password untuk satu admin.
- **Cloud Firestore** untuk data siswa, grup, jadwal, absensi, dan pembayaran.
- Vite + React + TypeScript + Tailwind CSS.

Modul: dashboard overview, siswa, Group/Private Class, jadwal mingguan, absensi, pembayaran/tunggakan, laporan Excel/PDF, backup/restore JSON.

> Mulai dari paket gratis **Spark**. Jangan upgrade ke Blaze hanya karena muncul tombol upgrade; baca dulu kebutuhan dan konsekuensi biayanya. Untuk dashboard admin kecil, Spark biasanya cukup untuk memulai, tetapi kuota tetap berlaku.

## Gambaran alur

1. Buat project Firebase dengan akun Google.
2. Aktifkan login email/password dan buat user admin.
3. Buat Firestore Database.
4. Ganti email admin di `firestore.rules`.
5. Ambil konfigurasi web app dan isi `.env`.
6. Install Firebase CLI, login, hubungkan folder ini ke project.
7. Deploy Hosting + Firestore Rules.
8. Buka URL `web.app` / `firebaseapp.com` dan tes.

Tidak perlu membuat akun siswa/orang tua. Mereka tidak login ke sistem ini.

---

## 1. Buat project Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/).
2. Login dengan akun Google yang akan menjadi pemilik project.
3. Klik **Create a project** / **Add project**.
4. Beri nama, misalnya `english-course-dashboard`.
5. Google Analytics boleh dimatikan agar setup lebih sederhana.
6. Tunggu project selesai dibuat.

Catat **Project ID** bila terlihat. Project ID bukan password.

## 2. Aktifkan Authentication dan buat admin

1. Di menu kiri Firebase Console, buka **Build > Authentication**.
2. Klik **Get started**.
3. Buka tab **Sign-in method**.
4. Pilih **Email/Password**, aktifkan, lalu **Save**.
5. Buka tab **Users**.
6. Klik **Add user**.
7. Isi email admin dan password yang kuat.
8. Simpan password di password manager pribadi.

Penting:

- Gunakan email admin yang sama persis di langkah Firestore Rules.
- Tulis email dalam huruf kecil semua agar tidak membingungkan.
- Jangan membuat user untuk siswa/orang tua.
- Dashboard tidak menyediakan halaman daftar publik.

## 3. Buat Firestore Database

1. Di menu kiri, buka **Build > Firestore Database**.
2. Klik **Create database**.
3. Pilih lokasi database yang dekat dengan pengguna, misalnya region Asia yang tersedia.
4. Pilih **Start in production mode**.
5. Klik **Enable/Create**.

Mode production aman karena akses awalnya ditolak. Rules khusus dashboard akan di-deploy pada langkah berikutnya.

Collection berikut akan terbentuk otomatis saat data pertama disimpan:

- `students`
- `groups` — anggota grup disimpan sebagai array `studentIds`
- `schedules`
- `attendance`
- `payments`

Tidak perlu membuat collection manual satu per satu.

## 4. Ganti email admin di Firestore Rules

Buka file [`firestore.rules`](firestore.rules). Cari baris:

```javascript
&& request.auth.token.email.lower() == "ADMIN_EMAIL@example.com";
```

Ganti `ADMIN_EMAIL@example.com` dengan email admin asli dalam huruf kecil semua. Contoh format:

```javascript
&& request.auth.token.email.lower() == "admin.kursus@gmail.com";
```

Contoh di atas hanya format; gunakan email admin milik sendiri.

Rules ini berarti:

- Pengunjung tanpa login: ditolak.
- User login dengan email lain: ditolak.
- User login dengan email admin: boleh membaca dan menulis data dashboard.
- Collection selain lima collection dashboard: ditolak.

Jangan deploy sebelum placeholder email diganti, karena admin tidak akan bisa mengakses data.

## 5. Daftarkan Web App dan ambil konfigurasi

1. Di Firebase Console, buka **Project settings** melalui ikon gerigi.
2. Pada bagian **Your apps**, klik ikon **Web** (`</>`).
3. Beri nickname, misalnya `INDRI CLASS Dashboard`.
4. Tidak perlu mencentang Firebase Hosting pada tahap pendaftaran app bila opsinya membingungkan; Hosting akan dihubungkan lewat CLI.
5. Klik **Register app**.
6. Firebase menampilkan konfigurasi seperti:

   ```javascript
   const firebaseConfig = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

7. Salin nilainya ke file `.env` lokal.

Buat `.env` dari contoh:

```bash
cp .env.example .env
```

Di Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Isi `.env`:

```env
VITE_FIREBASE_API_KEY=nilai_apiKey
VITE_FIREBASE_AUTH_DOMAIN=nilai_authDomain
VITE_FIREBASE_PROJECT_ID=nilai_projectId
VITE_FIREBASE_STORAGE_BUCKET=nilai_storageBucket
VITE_FIREBASE_MESSAGING_SENDER_ID=nilai_messagingSenderId
VITE_FIREBASE_APP_ID=nilai_appId
```

Firebase web config bukan password dan memang dipakai aplikasi web. Walaupun begitu:

- Tetap jangan commit `.env`.
- Keamanan data dijaga oleh Authentication dan Firestore Rules.
- Jangan pernah memasukkan password admin ke `.env`, GitHub, atau chat.

## 6. Install dependensi dan tes lokal

Butuh Node.js versi modern.

```bash
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite, biasanya `http://localhost:5173`.

Login memakai user admin yang dibuat di Firebase Console. Jika login berhasil tetapi data gagal dimuat, periksa:

1. Email di `firestore.rules` sudah diganti dan sama dengan email admin.
2. Rules terbaru sudah di-deploy.
3. Firestore Database sudah dibuat.
4. Nilai `.env` berasal dari project Firebase yang sama.

Build production lokal:

```bash
npm run build
```

Hasil build berada di folder `dist`.

## 7. Install dan login Firebase CLI

Install CLI secara global:

```bash
npm install -g firebase-tools
```

Login dengan akun Google pemilik project:

```bash
firebase login
```

Browser akan terbuka untuk proses login Google. Selesaikan login di browser.

Hubungkan folder project ini ke project Firebase:

```bash
firebase use --add
```

Pilih project yang baru dibuat, lalu beri alias misalnya `default`.

Perintah tersebut membuat `.firebaserc` lokal. File itu sudah masuk `.gitignore`. Contoh formatnya tersedia di `.firebaserc.example`, tetapi cara termudah adalah memakai `firebase use --add`.

## 8. Deploy Hosting dan Firestore Rules

Dari folder project ini, jalankan:

```bash
npm run build
firebase deploy --only hosting,firestore:rules
```

`firebase.json` sudah mengatur:

- Folder publik Hosting: `dist`
- SPA rewrite semua route ke `/index.html`
- Firestore Rules: `firestore.rules`

Setelah deploy berhasil, Firebase CLI menampilkan Hosting URL, biasanya berbentuk:

```text
https://PROJECT_ID.web.app
```

atau:

```text
https://PROJECT_ID.firebaseapp.com
```

Buka URL tersebut dari HP/laptop. Itulah akses langsung dari web untuk admin.

Untuk deploy berikutnya setelah mengubah kode:

```bash
npm run build
firebase deploy --only hosting,firestore:rules
```

## 9. Tes setelah deploy

1. Buka URL Hosting.
2. Login sebagai admin.
3. Tambah grup, misalnya `Sore`.
4. Tambah siswa Group Class dan masukkan ke grup.
5. Tambah siswa Private Class beserta lokasi mengajar.
6. Buat jadwal grup dan privat.
7. Catat absensi.
8. Catat pembayaran sebagian, lalu edit menjadi lunas.
9. Periksa dashboard, tunggakan, dan laporan.
10. Ekspor Excel dan PDF/cetak.
11. Download backup JSON.
12. Logout, lalu pastikan dashboard tidak bisa dibuka tanpa login.

Data uji boleh dihapus/arsipkan setelah pengujian. Project tidak berisi seed data palsu.

## 10. Backup rutin

Menu **Backup** mengunduh seluruh data ke file JSON. Simpan file itu di tempat aman dan lakukan berkala, misalnya setiap akhir bulan.

Restore akan mengganti seluruh data saat ini dengan isi file backup. Buat backup terbaru sebelum restore.

## 11. Alternatif: deploy ke GitHub Pages (gratis)

GitHub Pages bisa menggantikan Firebase Hosting untuk file statis dashboard ini. Database, login, dan aturan akses tetap memakai Firebase (Authentication + Firestore), jadi langkah 1–5 di atas tetap harus dilakukan dulu.

File workflow sudah disiapkan di `.github/workflows/deploy.yml`. Setiap push ke branch `main` akan otomatis build dan deploy ke GitHub Pages.

1. Buat repository GitHub baru, misalnya `english-course-dashboard`. **Harus Public** — di akun GitHub gratis, GitHub Pages hanya bisa dipakai untuk repo public. (Kode di repo ini aman untuk public karena tidak berisi password atau `.env`.)
2. Upload/push seluruh isi folder project ini ke branch `main` (tanpa `.env`, `dist`, dan `node_modules`).
3. Di repo GitHub, buka **Settings → Secrets and variables → Actions → New repository secret**, lalu tambahkan satu per satu dari konfigurasi web app Firebase:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
4. Buka **Settings → Pages**. Pada **Build and deployment → Source**, pilih **GitHub Actions**.
5. Push commit apa pun ke `main` (atau jalankan workflow manual dari tab **Actions**).
6. Tunggu workflow selesai, lalu buka URL yang ditampilkan, biasanya berbentuk:
   `https://NAMA-USERNAME.github.io/english-course-dashboard/`

Catatan:

- Workflow sudah mengatur `VITE_BASE` otomatis ke `/nama-repo/` agar aset termuat dengan benar.
- Nanti kalau sudah punya custom domain, domain dihubungkan lewat **Settings → Pages → Custom domain** di GitHub, lalu atur DNS di tempat membeli domain. Saat memakai custom domain, build harus memakai base `/` — kabari saja, nanti dibantu ubah workflow-nya.
- Firestore Rules tetap harus di-deploy agar data bisa diakses: `firebase deploy --only firestore:rules` (lihat langkah 8).

## 12. Jika memakai GitHub

Repository private disarankan. Pastikan file berikut tidak ikut ter-commit:

- `.env`
- `.firebaserc`
- folder `dist`
- folder `node_modules`

`.gitignore` sudah disiapkan untuk itu. Yang boleh masuk repo adalah `.env.example` tanpa nilai asli.

## Struktur project

```text
.
├── src/
│   ├── lib/
│   │   └── firebase.ts
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── types.ts
├── .env.example
├── .firebaserc.example
├── firebase.json
├── firestore.rules
├── index.html
├── package.json
└── vite.config.ts
```

## Di luar scope versi pertama

Sesuai SRS: belum ada akun siswa/orang tua, portal orang tua, aplikasi mobile, payment gateway, notifikasi WhatsApp otomatis, multi-teacher management, dan integrasi akuntansi eksternal.
