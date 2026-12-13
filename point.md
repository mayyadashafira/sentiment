# Catatan diskusi (point.md)

Tanggal: 13 Desember 2026. Gunakan file ini untuk melanjutkan diskusi di akun lain: unggah file ini bersama `sentiment-dashboard.zip`, lalu jelaskan perubahan yang diinginkan.

## 1. Permintaan
- Buat dashboard yang simpel dan mudah dipahami, sesuai data dari `Sentiment140_Kel2_revisi.ipynb` dan `sentiment140_model_export.zip`.
- Hasil harus bisa di-deploy ke Vercel.
- Catat setiap poin diskusi di `point.md` (terutama sebelum limit token) agar bisa dilanjutkan di akun lain.

## 2. Isi file input (ringkas)
- Notebook: proyek Kelompok 2, Analisis Big Data, Sistem Komputer Universitas Sriwijaya. PySpark + NLP pada 1,6 juta tweet Sentiment140.
- Zip: `sentiment_model.json` (855 KB, 43.113 istilah + bias), `sentiment_predictor.py`, `model_metadata.json`, folder `eda/` (CSV dan PNG), `spark_pipeline_model/`, contoh FastAPI.
- Model terpilih: LinearSVC (regParam=0.01), TF-IDF unigram. Skor = bias (0,4156) + jumlah(kemunculan x bobot). Positif bila skor > 0.

## 3. Angka kunci
- Data: 1.600.000 mentah -> 1.513.444 bersih (latih 1.210.700, uji 302.744). Label seimbang 800.000 / 800.000.
- Duplikat: 1.685 ID, 18.534 teks mentah. Total dibuang 86.556 baris (5,4%).
- Data uji: akurasi 78,46%, presisi 77,26%, recall 80,21%, F1 78,71%, AUC 0,8566.
- Data latih (sampel 20%): akurasi 80,64%, F1 80,81%, AUC 0,8785.
- Seleksi model: 18 kombinasi di data validasi. Unigram mengalahkan unigram+bigram; LinearSVC terbaik (F1 validasi 0,7758).
- Waktu terlama: seleksi model 232,6 dtk, praproses+dedup 114,7 dtk (Colab 2 core).
- Parity test notebook: Spark vs Python murni 100% sama.

## 4. Temuan yang perlu diingat
- Pada 17-25 Juni 2009 data hanya berisi tweet negatif (9 hari) -> pengumpulan data tidak merata. Ditampilkan sebagai catatan di dashboard.
- Proporsi positif per jam berkisar 43,3%-59,4%. Model hanya membaca teks, jadi pola jam tidak ikut dipelajari.
- Contoh kelemahan model: "not good at all" diprediksi positif (p sekitar 0,52). Di dashboard, keyakinan < 60% ditampilkan sebagai "Ragu" (saran dari notebook).
- Nilai persen di dashboard adalah sigmoid dari margin SVM, bukan probabilitas murni (`probability_calibrated = false`).
- Label dibuat otomatis dari emotikon, sehingga akurasi sekitar 78% wajar; skor di atas 90% patut dicurigai.

## 5. Keputusan teknis
- Situs statis murni (HTML + JS), tanpa backend: model JSON dimuat di peramban, teks pengguna tidak dikirim ke server. Cocok untuk Vercel tanpa build. Ditambah komponen cloud Supabase (lihat bagian 10); teks tetap tidak dikirim.
- Fungsi `clean()` di JS meniru `sentiment_predictor.py` (regex ASCII, urutan sama). Satu tambahan kecil: tanda kutip lengkung (’) diubah ke ' agar keyboard ponsel tidak merusak negasi.
- Chart.js 4.4.7 disertakan di `vendor/` (tanpa CDN). Font: Plus Jakarta Sans dari Google Fonts, dengan fallback sistem.
- Warna: negatif #D55E00, positif #0072B2 (sama dengan notebook, aman untuk buta warna). Mode gelap otomatis.
- `data.json` dibuat oleh `scripts/build_data.py` dari folder `eda/` dan `model_metadata.json`.

## 6. Isi dashboard
1. Ringkasan: akurasi, F1, AUC, jumlah tweet bersih + info model.
2. Coba prediksi: kotak teks, 5 contoh, label (Positif/Negatif/Ragu), meter, kata penentu.
3. Data: donat label, tabel corong pembersihan, proporsi positif per jam, tweet per hari.
4. Kata: 10 kata tersering (bertumpuk), kata paling khas (log-odds).
5. Model: papan peringkat 18 kombinasi (6 teratas, bisa dibuka semua), tabel latih vs uji.
6. Big Data: waktu proses per tahap.

## 7. Pengujian yang sudah dilakukan
- Prediksi JS vs Python pada 13 kalimat (termasuk URL, mention, negasi, huruf berulang, karakter non-ASCII, teks kosong): 13/13 sama (teks bersih, skor, jumlah istilah dikenal).
- Sintaks JS diperiksa dengan `node --check`.
- Belum diuji: tampilan di peramban (render visual) dan deploy sungguhan di Vercel.

## 8. Cara deploy
Lihat README.md di dalam zip. Ringkas: `vercel --prod` di folder proyek (Framework: Other, tanpa build command), atau impor repositori GitHub di vercel.com. Preview lokal: `python -m http.server 8000`.

## 9. Ide lanjutan (belum dikerjakan)
- Histogram panjang tweet dan jumlah kata per tweet (data ada di `eda/`).
- Matriks konfusi data uji (belum ada di ekspor; perlu diekspor dari notebook).
- Prediksi massal (unggah CSV) di sisi peramban.
- Tombol ganti tema terang/gelap, halaman bahasa Inggris.

## 10. Cloud (Supabase) dan keamanan
- Tugas mewajibkan komponen cloud gratis dengan keamanan; dipilih Supabase (database + RLS) di samping hosting Vercel Hobby.
- Proyek Supabase sudah dibuat. Tabel `prediksi` dan `umpan_balik`, RLS aktif, pengunjung hanya INSERT; statistik lewat fungsi `ringkasan_prediksi()`. Skrip lengkap: `supabase/schema.sql`.
- Tes Console: insert 201, rpc 200, select tidak mengembalikan baris (RLS bekerja). Langkah pengetatan (`revoke all` lalu `grant insert`) sudah ada di `schema.sql`; hasil tes ulang belum dilaporkan.
- Yang disimpan: label, skor, keyakinan, penilaian benar/salah. Teks tweet tidak dikirim ke server.
- Front-end memakai publishable key (bukan anon/secret). Key `anon` akan dihentikan Supabase (akhir 2026 sampai awal 2027).
- Vercel Hobby: Password Protection tidak tersedia (Pro $20 per proyek per bulan). Vercel Authentication ada, tetapi dokumentasi tidak konsisten soal domain production; cek di Settings > Deployment Protection.
- CSP ketat di `vercel.json`: JS dan CSS dipindah ke `app.js` dan `style.css`, atribut style inline diganti kelas.
- Batasan: Supabase Free di-pause setelah 1 minggu tanpa aktivitas; endpoint INSERT publik bisa di-spam; login JS tidak melindungi file statis (model.json dan data.json tetap publik, datanya memang publik).
- Belum diuji: tampilan di peramban dan deploy sungguhan di Vercel dengan CSP baru (cek Console untuk error CSP).
- Ide lanjutan: Supabase Auth untuk halaman riwayat, pembatasan laju lewat fungsi serverless Vercel.
