---
title: Sentiment140 DistilBERT API
emoji: 💬
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# API sentimen DistilBERT (Sentiment140)

Layanan FastAPI untuk dasbor sentimen. Model: `distilbert-base-uncased` hasil fine-tuning (notebook `Sentiment140_Kel2_FineTuning_DistilBERT`), dijalankan di CPU dengan kuantisasi int8.

- `GET /health` memeriksa status dan apakah model sudah termuat.
- `POST /predict` dengan body `{"text": "..."}` mengembalikan `label`, `p_positif`, `confidence`, `ms`.
- Teks tidak disimpan dan tidak dicatat di log. CORS hanya untuk asal di `ALLOWED_ORIGINS`. Ada batas panjang teks, batas laju per klien dan global, serta batas permintaan serentak.

Folder `model/` harus berisi isi `web_export/model` dari notebook (config.json, tokenizer, model.safetensors). Lihat README proyek utama untuk langkah deploy.
