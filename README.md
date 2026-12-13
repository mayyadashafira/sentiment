# Dasbor Sentimen Sentiment140

Situs statis (tanpa build). Prediksi berjalan di peramban memakai `model.json`. Hasil prediksi (tanpa teks) disimpan ke database cloud Supabase.

## Isi
- `index.html`, `style.css`, `app.js` : halaman dasbor (CSS dan JS dipisah agar CSP bisa ketat, tanpa inline)
- `model.json`  : bobot model LinearSVC dari notebook (`sentiment_model.json`)
- `data.json`   : ringkasan EDA, metrik, papan peringkat, waktu proses
- `vendor/chart.umd.js` : Chart.js 4.4.7 (disertakan agar tidak bergantung CDN)
- `vercel.json` : pengaturan cache dan header keamanan (CSP, dll)
- `supabase/schema.sql` : tabel, RLS, dan fungsi statistik untuk Supabase
- `scripts/build_data.py` : membuat ulang `data.json` dari folder ekspor notebook

## Deploy ke Vercel
Cara 1 (CLI): `npm i -g vercel`, lalu di folder ini jalankan `vercel --prod`.
Saat ditanya: Framework = Other, Build Command = kosong, Output Directory = kosong (root).

Cara 2 (GitHub): unggah folder ini ke repositori, lalu Import Project di vercel.com. Framework Preset = Other.

## Coba di komputer
`python -m http.server 8000` lalu buka http://localhost:8000
(Jangan buka index.html langsung dengan klik dua kali, karena `fetch` ditolak pada file://.)

## Memperbarui data
Ekstrak zip ekspor notebook yang baru, lalu:
`python scripts/build_data.py <folder_ekspor> data.json` dan salin `sentiment_model.json` menjadi `model.json`.

## Cloud (Supabase)
- Dibuat di supabase.com (Free). Jalankan `supabase/schema.sql` di SQL Editor.
- `app.js` (bagian `CLOUD`) berisi Project URL dan **publishable key** (aman publik). Jangan pernah menaruh secret key atau service_role di sini.
- Yang disimpan: label, skor, keyakinan, dan penilaian benar/salah. Teks tweet tidak dikirim.
- Jika mengganti proyek Supabase, ubah `CLOUD.url` di `app.js` dan alamat di `connect-src` pada `vercel.json`.
- Proyek Free di-pause setelah 1 minggu tanpa aktivitas; buka dashboard Supabase dan klik Restore bila perlu.

## Keamanan
- Row Level Security aktif; pengunjung hanya boleh INSERT, statistik lewat fungsi agregat `ringkasan_prediksi()`.
- `vercel.json` memasang CSP ketat (tanpa inline script/style), X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy.
- Batasan: endpoint INSERT bersifat publik sehingga bisa dibanjiri data (spam). Untuk produksi, tambahkan pembatasan laju (mis. lewat fungsi serverless).
