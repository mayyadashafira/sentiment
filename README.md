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

## DistilBERT lewat API (Hugging Face Spaces)
Model fine-tuning dari notebook `Sentiment140_Kel2_FineTuning_DistilBERT` (akurasi uji 84,9% vs linear sekitar 78%) tidak bisa jalan di Vercel statis, jadi dijalankan sebagai API terpisah. Folder `hf-space/` adalah isi Space; folder ini TIDAK ikut ke Vercel (lihat `.vercelignore`) dan `hf-space/model/` TIDAK boleh masuk GitHub (lihat `.gitignore`, bobot 255 MB melewati batas GitHub).
1. Dari notebook DistilBERT, ekstrak `distilbert_sentiment140_web_export.zip`. Salin isi `web_export/model/` ke `hf-space/model/` (config.json, tokenizer, model.safetensors).
2. Di huggingface.co/new-space: SDK **Docker** (Blank), hardware **CPU basic (free)**, visibilitas **Public** (agar bisa dipanggil dari peramban tanpa token).
3. Unggah isi `hf-space/` ke Space: lewat tab Files > Add file > Upload files, atau CLI (`pip install -U huggingface_hub`, `hf auth login`, lalu `hf upload NAMAANDA/NAMA-SPACE hf-space . --repo-type=space`; sintaks CLI bisa berbeda antarversi).
4. Space > Settings > Variables and secrets > New variable: `ALLOWED_ORIGINS` = alamat dasbor persis, mis. `https://nama-proyek.vercel.app` (tanpa garis miring di akhir). Opsional `ALLOWED_ORIGIN_REGEX` untuk deployment preview Vercel.
5. Tunggu build selesai (beberapa menit), lalu buka `https://NAMAANDA-NAMA-SPACE.hf.space/health`. Harus terlihat `"model_loaded": true`.
6. Di `app.js` isi `API.url` dengan alamat itu. Di `vercel.json` ganti `https://*.hf.space` pada `connect-src` dengan alamat persis Space. `git push`.
7. Buka dasbor: opsi "DistilBERT" dan "Bandingkan keduanya" aktif. Coba "not good at all".
- Space gratis tertidur setelah sekitar 48 jam tanpa aktivitas; permintaan pertama sesudahnya butuh sekitar 30-60 detik. Buka dasbor dan jalankan satu prediksi sebelum demo.
- Privasi: mode DistilBERT mengirim teks ke API. Kode API tidak menyimpan atau mencatat teks (uvicorn `--no-access-log`).
- Pengaman API: CORS hanya untuk `ALLOWED_ORIGINS`, batas 500 karakter, batas 8 KB per permintaan, batas laju per klien dan global, batas permintaan serentak. Setelan lewat variabel lingkungan (lihat docstring `hf-space/app.py`).
- Setelah memperbarui `supabase/schema.sql` (kolom `model`, `p_positif`, statistik per model), jalankan di Supabase SEBELUM men-deploy `app.js` baru.

## Unggah CSV (prediksi massal)
- Bagian "Analisis banyak teks sekaligus": pilih file CSV/TSV, kolom teks dipilih otomatis (bisa diganti), lalu klik Analisis.
- Pemisah (koma, titik koma, tab) dan encoding (UTF-8 atau Windows-1252) dideteksi otomatis. Batas 25 MB dan 200.000 baris.
- Diproses sepenuhnya di peramban: isi file tidak dikirim ke server dan tidak masuk statistik Supabase.
- Hasil bisa diunduh: kolom asli + label_sentimen, skor, keyakinan, catatan. Sel yang diawali = + - @ diberi tanda kutip agar tidak dieksekusi sebagai formula Excel.

## Cloud (Supabase)
- Dibuat di supabase.com (Free). Jalankan `supabase/schema.sql` di SQL Editor.
- `app.js` (bagian `CLOUD`) berisi Project URL dan **publishable key** (aman publik). Jangan pernah menaruh secret key atau service_role di sini.
- Yang disimpan: model yang dipakai, label, skor/probabilitas, keyakinan, penilaian benar/salah, dan **teks yang diketik hanya bila pengunjung mencentang kotak izin (tidak tercentang bawaan)** (maks. 500 karakter). Pengunjung tidak bisa membaca teks siapa pun; hanya pemilik proyek yang melihatnya di Supabase Table Editor.
- Jika proyek Supabase sudah ada sebelum kolom `teks`, jalankan `supabase/schema.sql` dulu (ada `alter table ... add column if not exists`) sebelum men-deploy kode baru.
- Jika mengganti proyek Supabase, ubah `CLOUD.url` di `app.js` dan alamat di `connect-src` pada `vercel.json`.
- Proyek Free di-pause setelah 1 minggu tanpa aktivitas; buka dashboard Supabase dan klik Restore bila perlu.

## Keamanan
- Row Level Security aktif; pengunjung hanya boleh INSERT, statistik lewat fungsi agregat `ringkasan_prediksi()`.
- `vercel.json` memasang CSP ketat (tanpa inline script/style), X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy.
- Batasan: endpoint INSERT bersifat publik sehingga bisa dibanjiri data (spam). Untuk produksi, tambahkan pembatasan laju (mis. lewat fungsi serverless).
