#!/usr/bin/env python3
"""Menambal situs dasbor: hapus footer "Sumber: ...", hapus keterangan "Dijalankan di Colab ...",
dan pasang bagian DistilBERT (bert-model.js + bert.json).

Pemakaian (dari folder berisi index.html, style.css, app.js):
    python patch_web.py [folder_web]            # folder_web bawaan: .
    python patch_web.py [folder_web] --tanpa-catatan   # jangan tambahkan catatan "kirim teks ke server"

Aman dijalankan berulang kali (idempoten). Berkas asli disalin ke *.bak sebelum diubah.
"""
import re
import shutil
import sys
from pathlib import Path

args = [a for a in sys.argv[1:] if not a.startswith("--")]
web = Path(args[0] if args else ".")
tanpa_catatan = "--tanpa-catatan" in sys.argv

html_path, css_path = web / "index.html", web / "style.css"
for p in (html_path, css_path, web / "bert.json", web / "bert-model.js"):
    if not p.exists():
        sys.exit(f"Tidak ditemukan: {p}. Salin bert.json dan bert-model.js ke folder web dulu.")

html = html_path.read_text(encoding="utf-8")
css = css_path.read_text(encoding="utf-8")
for p in (html_path, css_path):
    bak = p.with_name(p.name + ".bak")
    if not bak.exists():          # cadangan asli hanya dibuat sekali
        shutil.copy(p, bak)
laporan = []

# 1. hapus footer
html, n = re.subn(r"\s*<footer\b.*?</footer>", "", html, flags=re.S)
laporan.append(("hapus <footer>", n))

# 2. hapus keterangan Colab di bagian Big Data
html, n = re.subn(r"\s*<p\b[^>]*>[^<]*Dijalankan di Colab dengan 2 core[^<]*</p>", "", html)
laporan.append(("hapus keterangan Colab", n))

# 3. catatan singkat: mode DistilBERT mengirim teks ke server (pengganti info yang ada di footer)
CATATAN = ('<p class="cap" id="srvnote">Mode DistilBERT dan Bandingkan mengirim teks ke server API '
           '(Hugging Face Spaces) untuk diproses. Kode API tidak menyimpan atau mencatat teks.</p>')
if tanpa_catatan:
    laporan.append(("catatan server (dilewati)", 0))
elif 'id="srvnote"' in html:
    laporan.append(("catatan server (sudah ada)", 0))
else:
    html, n = re.subn(r'(<label\b[^>]*class="[^"]*consent[^"]*"[^>]*>.*?</label>)',
                      lambda m: m.group(1) + "\n    " + CATATAN, html, count=1, flags=re.S)
    laporan.append(("catatan server setelah kotak izin", n))

# 4. pasang skrip bagian DistilBERT (setelah app.js)
if "bert-model.js" in html:
    laporan.append(("script bert-model.js (sudah ada)", 0))
else:
    html, n = re.subn(r"(\s*)</body>", r'\1<script src="bert-model.js"></script>\1</body>', html, count=1)
    laporan.append(("pasang <script bert-model.js>", n))

# 5. CSS tambahan
MARK = "/* --- bagian DistilBERT --- */"
if MARK in css:
    laporan.append(("CSS (sudah ada)", 0))
else:
    css = css.rstrip() + "\n" + MARK + """
h3.sub{font-size:1.05rem;margin:32px 0 4px}
td.good{font-weight:700}
td.ok{background:var(--posbg);font-weight:700}
td.bad{background:var(--negbg)}
.bex{list-style:none;padding:0;margin:8px 0 0}
.bex li{padding:6px 0;border-bottom:1px solid var(--line)}
"""
    laporan.append(("CSS ditambahkan", 1))

html_path.write_text(html, encoding="utf-8")
css_path.write_text(css, encoding="utf-8")
for nama, n in laporan:
    print(f"{'OK ' if n else '-- '} {nama} ({n})")
if "<footer" in html or "Dijalankan di Colab dengan 2 core" in html:
    print("\nPerhatian: footer atau keterangan Colab masih ada di index.html (susunan HTML berbeda). Hapus manual.")
