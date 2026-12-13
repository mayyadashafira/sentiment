"""API sentimen DistilBERT untuk Hugging Face Spaces (Docker, CPU).

Titik akhir:  GET /health   |   POST /predict  {"text": "..."}
Privasi: teks TIDAK disimpan dan TIDAK dicatat di log (uvicorn dijalankan dengan --no-access-log).
Pengaturan lewat variabel lingkungan (Space > Settings > Variables):
  ALLOWED_ORIGINS      daftar asal yang boleh memanggil API, pisahkan koma, mis. https://nama.vercel.app
  ALLOWED_ORIGIN_REGEX (opsional) mis. https://sentiment-dashboard-.*\\.vercel\\.app untuk deployment preview
  RATE_PER_MIN=20      batas per klien per menit      GLOBAL_PER_MIN=240   batas seluruh klien per menit
  MAX_CHARS=500        MAX_CONCURRENT=2     QUANTIZE=1 (int8)     AMBANG_RAGU=0.6     TORCH_THREADS=2
"""
import os
import re
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

MODEL_PATH = os.environ.get("MODEL_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "model"))
MAX_LEN = 128
MAX_CHARS = int(os.environ.get("MAX_CHARS", "500"))
QUANTIZE = os.environ.get("QUANTIZE", "1") == "1"
AMBANG_RAGU = float(os.environ.get("AMBANG_RAGU", "0.6"))
RATE_PER_MIN = int(os.environ.get("RATE_PER_MIN", "20"))
GLOBAL_PER_MIN = int(os.environ.get("GLOBAL_PER_MIN", "240"))
MAX_CONCURRENT = int(os.environ.get("MAX_CONCURRENT", "2"))
THREADS = int(os.environ.get("TORCH_THREADS", "2"))
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000").split(",") if o.strip()]
ALLOWED_ORIGIN_REGEX = os.environ.get("ALLOWED_ORIGIN_REGEX") or None


def light_clean_raw(t: str) -> str:
    """Harus sama dengan aturan di notebook Spark (bagian 4b) dan app_fastapi_distilbert.py dari notebook."""
    t = re.sub(r"http\S+|www\.\S+", "http", t)
    t = re.sub(r"@\w+", "@user", t)
    t = t.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"')
    return re.sub(r"\s+", " ", t).strip()


def load_predictor():
    """Mengembalikan fungsi teks -> probabilitas kelas positif (indeks 1, sama dengan notebook)."""
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    if not os.path.isdir(MODEL_PATH):
        raise RuntimeError(f"Folder model tidak ditemukan: {MODEL_PATH}. Unggah isi web_export/model ke folder 'model'.")
    torch.set_num_threads(THREADS)
    tok = AutoTokenizer.from_pretrained(MODEL_PATH)
    model = AutoModelForSequenceClassification.from_pretrained(MODEL_PATH).eval()
    if QUANTIZE:
        model = torch.ao.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)

    def predict(text: str) -> float:
        enc = tok(text, truncation=True, max_length=MAX_LEN, return_tensors="pt")
        with torch.inference_mode():
            p = torch.softmax(model(**enc).logits.float(), dim=-1)[0]
        return float(p[1])

    return predict


class Limiter:
    """Pembatas laju jendela-geser sederhana di memori (cukup untuk satu proses)."""

    def __init__(self, per_min: int):
        self.per, self.hits, self.lock = per_min, defaultdict(deque), threading.Lock()

    def allow(self, key: str):
        now = time.monotonic()
        with self.lock:
            if len(self.hits) > 5000:  # buang kunci yang sudah lama diam
                for k in [k for k, q in self.hits.items() if not q or now - q[-1] > 60]:
                    del self.hits[k]
            q = self.hits[key]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= self.per:
                return False, int(60 - (now - q[0])) + 1
            q.append(now)
            return True, 0


per_client, overall = Limiter(RATE_PER_MIN), Limiter(GLOBAL_PER_MIN)
slots = threading.BoundedSemaphore(MAX_CONCURRENT)


def client_key(request: Request) -> str:
    # Di belakang proxy Hugging Face, request.client.host adalah alamat proxy. Entri paling kanan X-Forwarded-For
    # adalah yang ditambahkan proxy terdekat. Jika asumsi ini keliru, batas GLOBAL_PER_MIN tetap melindungi CPU.
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[-1].strip()
    return request.client.host if request.client else "?"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.environ.get("SKIP_MODEL_LOAD") != "1":
        app.state.predict = load_predictor()
    yield


app = FastAPI(title="Sentiment140 DistilBERT", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


@app.middleware("http")
async def batasi_ukuran(request: Request, call_next):
    """Tolak badan permintaan besar sebelum diurai. Didaftarkan SEBELUM CORS agar respons 413 tetap membawa header CORS."""
    cl = request.headers.get("content-length")
    if request.method == "POST" and cl and cl.isdigit() and int(cl) > 8192:
        return JSONResponse({"detail": "Permintaan terlalu besar."}, status_code=413)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=ALLOWED_ORIGIN_REGEX,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    allow_credentials=False,
    max_age=3600,
)


class Masukan(BaseModel):
    text: str


@app.get("/")
def root():
    return {"service": "sentiment140-distilbert", "status": "ok"}


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": hasattr(app.state, "predict"), "quantized": QUANTIZE}


@app.post("/predict")
def predict(item: Masukan, request: Request):
    for limiter, key in ((per_client, client_key(request)), (overall, "*")):
        ok, retry = limiter.allow(key)
        if not ok:
            raise HTTPException(429, "Terlalu banyak permintaan. Coba lagi sebentar.", headers={"Retry-After": str(retry)})
    if len(item.text) > MAX_CHARS:
        raise HTTPException(422, f"Teks terlalu panjang (maksimal {MAX_CHARS} karakter).")
    teks = light_clean_raw(item.text)
    if not teks:
        raise HTTPException(422, "Teks kosong.")
    fn = getattr(app.state, "predict", None)
    if fn is None:
        raise HTTPException(503, "Model belum siap.", headers={"Retry-After": "10"})
    if not slots.acquire(timeout=5):
        raise HTTPException(503, "Server sibuk. Coba lagi.", headers={"Retry-After": "5"})
    try:
        t0 = time.perf_counter()
        p = fn(teks)
        ms = (time.perf_counter() - t0) * 1000
    finally:
        slots.release()
    p = min(1.0, max(0.0, p))
    yakin = max(p, 1 - p)
    label = "ragu" if yakin < AMBANG_RAGU else ("positif" if p >= 0.5 else "negatif")
    return {"label": label, "p_positif": round(p, 4), "confidence": round(yakin, 4), "ms": round(ms, 1), "quantized": QUANTIZE}
