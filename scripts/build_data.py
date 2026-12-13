"""Bangun data.json untuk dashboard dari folder ekspor notebook.
Pakai:  python scripts/build_data.py <folder_ekspor> [data.json]
<folder_ekspor> = hasil ekstrak sentiment140_model_export.zip (berisi eda/ dan model_metadata.json)
"""
import csv, json, sys
from pathlib import Path

src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("export")
out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("data.json")
eda = src / "eda"


def rows(name):
    with open(eda / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


meta = json.load(open(src / "model_metadata.json", encoding="utf-8"))
label = {r["sentimen"]: int(r["count"]) for r in rows("eda_label_dist.csv")}
q = rows("eda_kualitas_data.csv")[0]

daily = {}
for r in rows("eda_trend_harian.csv"):
    daily.setdefault(r["tanggal"], {"negatif": 0, "positif": 0})[r["sentimen"]] = int(r["jumlah"])
dates = sorted(daily)

pembeda = sorted(((r["word"], float(r["logodds"]), int(r["neg"]), int(r["pos"])) for r in rows("eda_kata_pembeda.csv")), key=lambda x: x[1])
words = sorted(rows("eda_kata_dominan.csv"), key=lambda r: -int(r["total"]))[:10]

data = {
    "meta": {k: meta[k] for k in ["algorithm", "hyperparameter", "features", "vocab_size", "train_rows", "test_rows", "created_at"]},
    "test": meta["test_metrics"],
    "train": meta["metrics_train_sample"],
    "label": label,
    "quality": {k: int(v) for k, v in q.items()},
    "funnel": [{"tahap": r["tahap"], "baris": int(r["baris"])} for r in rows("funnel_data.csv")],
    "hourly": [{"jam": int(r["jam"]), "share": round(float(r["share_positif"]), 4)} for r in rows("eda_per_jam.csv")],
    "daily": {"tgl": dates, "negatif": [daily[d]["negatif"] for d in dates], "positif": [daily[d]["positif"] for d in dates]},
    "freq": [{"w": r["word"], "neg": int(r["neg"]), "pos": int(r["pos"]), "lo": float(r["logodds"])} for r in words],
    "disc": {"neg": [{"t": t, "w": round(w, 3), "n": n + p} for t, w, n, p in pembeda[:8]],
             "pos": [{"t": t, "w": round(w, 3), "n": n + p} for t, w, n, p in pembeda[-8:][::-1]]},
    "board": [{"fitur": r["fitur"], "algo": r["algoritma"], "param": r["param"], "f1": round(float(r["f1"]), 4),
               "auc": round(float(r["auc"]), 4), "acc": round(float(r["accuracy"]), 4), "dtk": float(r["waktu_latih_dtk"])}
              for r in sorted(rows("seleksi_model_validasi.csv"), key=lambda r: -float(r["f1"]))],
    "bigdata": [{"tahap": r["tahap"], "dtk": float(r["detik"]), "thr": float(r["throughput_baris_per_detik"] or 0)}
                for r in rows("ringkasan_bigdata.csv")],
}
out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("OK ->", out, out.stat().st_size, "bytes")
