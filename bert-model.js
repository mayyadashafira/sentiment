/* Bagian "DistilBERT dan perbandingannya" di dasbor.
   Membaca bert.json lalu menyisipkan bagian baru tepat sebelum judul "Big Data".
   Tidak bergantung pada app.js. */
(function () {
  'use strict';

  const id = (n) => Number(n).toLocaleString('id-ID');
  const dec = (x, d) => Number(x).toFixed(d).replace('.', ',');
  const pct = (x, d) => dec(100 * x, d === undefined ? 1 : d);
  const poin = (a, b) => {
    const v = 100 * (a - b);
    return (v >= 0 ? '+' : '\u2212') + dec(Math.abs(v), 1);
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function panel(title) {
    const p = el('div', 'panel');
    p.appendChild(el('h3', null, title));
    return p;
  }
  function cell(row, text, cls, head) {
    const c = el(head ? 'th' : 'td', cls || null, text);
    row.appendChild(c);
    return c;
  }
  function table(headers, rows, rightFrom) {
    const t = el('table');
    if (headers) {
      const r = el('tr');
      headers.forEach((h, i) => cell(r, h, i >= (rightFrom || 1) ? 'r' : null, true));
      t.appendChild(r);
    }
    rows.forEach((cols) => {
      const r = el('tr');
      cols.forEach((c, i) => {
        const o = typeof c === 'object' && c !== null ? c : { t: c };
        cell(r, o.t, [i >= (rightFrom || 1) ? 'r' : '', o.cls || ''].join(' ').trim() || null);
      });
      t.appendChild(r);
    });
    return t;
  }
  function grid() { return el('div', 'grid2'); }

  function build(B) {
    const L = B.baseline, T = B.test, C = B.confusion;
    const sec = el('div');
    sec.id = 'bertsec';

    sec.appendChild(el('h3', 'sub', 'DistilBERT dan perbandingannya dengan model linear'));
    sec.appendChild(el('p', 'lead',
      'DistilBERT adalah versi ringkas dari BERT, model bahasa yang lebih dulu dilatih pada teks bahasa Inggris dalam jumlah besar. ' +
      'Di proyek ini model dasar ' + B.model + ' dilatih lanjut (fine-tuning) untuk membedakan tweet negatif dan positif. ' +
      'Model linear menimbang kata satu per satu, sedangkan DistilBERT membaca seluruh kalimat, sehingga urutan kata dan negasi bisa ikut dipertimbangkan. ' +
      'Kedua model diuji pada ' + id(B.n_test) + ' tweet uji yang sama.'));

    // ---- baris 1: pengaturan | metrik ----
    const g1 = grid();
    const pSet = panel('Pengaturan fine-tuning');
    pSet.appendChild(table(null, [
      ['Model dasar', B.model + ' (huruf kecil semua)'],
      ['Epoch, batch, laju belajar', B.epochs + ' epoch, batch ' + B.batch + ', ' + B.lr.toExponential(0).replace('e-', 'e\u2212')],
      ['Panjang maksimal', B.max_len + ' token'],
      ['Teks masukan', 'Teks asli; hanya URL menjadi \u201chttp\u201d dan @mention menjadi \u201c@user\u201d'],
      ['Data latih / validasi / uji', id(B.n_train) + ' (seimbang) / ' + id(B.n_val) + ' / ' + id(B.n_test)],
      ['Waktu fine-tuning', dec(B.waktu_finetuning_dtk / 60, 1) + ' menit di ' + B.gpu],
      ['Checkpoint dipakai', 'Epoch ' + B.epoch_terbaik + ' (F1 validasi tertinggi)']
    ], 99));
    g1.appendChild(pSet);

    const pMet = panel('Metrik pada data uji');
    const rows = [['Akurasi', 'accuracy'], ['Presisi', 'precision'], ['Recall', 'recall'], ['F1', 'f1']].map(([n, k]) =>
      [n, pct(L[k]) + '%', { t: pct(T[k]) + '%', cls: 'good' }, poin(T[k], L[k]) + ' poin']);
    rows.push(['AUC', dec(L.auc, 3), { t: dec(T.auc, 3), cls: 'good' }, (T.auc >= L.auc ? '+' : '\u2212') + dec(Math.abs(T.auc - L.auc), 3)]);
    pMet.appendChild(table(['', 'Linear', 'DistilBERT', 'Selisih'], rows));
    pMet.appendChild(el('p', 'cap',
      'Selisih akurasi ' + poin(T.accuracy, L.accuracy).replace('+', '') + ' poin. Dengan ' + id(B.n_test) +
      ' tweet uji, selang kepercayaan 95% akurasi DistilBERT hanya ' + pct(B.ci_akurasi[0]) + '\u2013' + pct(B.ci_akurasi[1]) +
      '%, jadi selisih ini jauh di atas derau pengambilan sampel. Catatan: DistilBERT dilatih pada ' + id(B.n_train) +
      ' tweet, sedangkan model linear pada seluruh data latih (sekitar 1,2 juta).'));
    g1.appendChild(pMet);
    sec.appendChild(g1);

    // ---- baris 2: matriks konfusi | validasi per epoch ----
    const g2 = grid();
    const pCm = panel('Matriks konfusi DistilBERT');
    const negTot = C.tn + C.fp, posTot = C.fn + C.tp;
    pCm.appendChild(table(['', 'Prediksi negatif', 'Prediksi positif'], [
      ['Sebenarnya negatif', { t: id(C.tn), cls: 'ok' }, { t: id(C.fp), cls: 'bad' }],
      ['Sebenarnya positif', { t: id(C.fn), cls: 'bad' }, { t: id(C.tp), cls: 'ok' }]
    ]));
    pCm.appendChild(el('p', 'cap',
      'Dari tiap 100 tweet berlabel negatif, ' + dec(100 * C.tn / negTot, 0) + ' ditebak benar. Dari tiap 100 tweet berlabel positif, ' +
      dec(100 * C.tp / posTot, 0) + ' ditebak benar.'));
    g2.appendChild(pCm);

    const pVal = panel('Data validasi per epoch');
    pVal.appendChild(table(['Epoch', 'Loss', 'Akurasi', 'F1', 'AUC'], B.validasi.map((v) => [
      { t: String(v.epoch) + (v.epoch === B.epoch_terbaik ? ' \u2713' : ''), cls: v.epoch === B.epoch_terbaik ? 'good' : '' },
      dec(v.loss, 3), pct(v.accuracy) + '%', pct(v.f1) + '%', dec(v.auc, 3)])));
    pVal.appendChild(el('p', 'cap',
      'Akurasi dan F1 validasi tertinggi ada di epoch ' + B.epoch_terbaik + ', jadi checkpoint itu yang dipakai. Loss validasi justru naik di epoch terakhir, ' +
      'tanda model mulai terlalu yakin pada prediksinya, sehingga menambah epoch belum tentu membantu.'));
    g2.appendChild(pVal);
    sec.appendChild(g2);

    // ---- baris 3: kecepatan | label berisik ----
    const g3 = grid();
    const pSp = panel('Kecepatan prediksi');
    const sp = el('div', 'scrollx');
    sp.appendChild(table(['Mode', 'ms per tweet', 'p95 (ms)', 'tweet per detik'], B.kecepatan.map((k) => [
      k.mode, dec(k.ms, 1), k.p95 === null ? '\u2014' : dec(k.p95, 1), k.per_detik === null ? '\u2014' : (k.per_detik >= 100 ? id(Math.round(k.per_detik)) : dec(k.per_detik, 1))])));
    pSp.appendChild(sp);
    const q = B.int8;
    pSp.appendChild(el('p', 'cap',
      'CPU diukur dengan ' + B.cpu_core + ' core, jadi hanya gambaran kasar. Model linear berjalan di peramban tanpa server. ' +
      'Kuantisasi int8 memperkecil model dari ' + q.mb_fp32 + ' ke ' + q.mb_int8 + ' MB dan mempercepat CPU, tetapi pada ' + id(q.n) +
      ' tweet akurasinya turun ' + dec(100 * (q.acc_fp32 - q.acc_int8), 1) + ' poin dan ' + dec(100 * (1 - q.label_sama), 1) +
      '% label berubah, jadi int8 layak dipakai hanya bila kecepatan lebih penting daripada akurasi.'));
    g3.appendChild(pSp);

    const pNo = panel('Kesalahan yang paling yakin');
    pNo.appendChild(el('p', 'cap',
      B.label_berisik.jumlah_diperiksa + ' kesalahan dengan keyakinan tertinggi (sekitar 99,9%) semuanya berlabel negatif, padahal sebagian besar teksnya terbaca positif. Contoh:'));
    const ul = el('ul', 'bex');
    B.label_berisik.contoh.forEach((c) => {
      const li = el('li', null, '\u201c' + c.teks + '\u201d ');
      li.appendChild(el('span', 'chip n', 'label: ' + c.label));
      ul.appendChild(li);
    });
    pNo.appendChild(ul);
    pNo.appendChild(el('p', 'cap',
      'Label Sentiment140 dibuat otomatis dari emotikon, bukan oleh manusia, sehingga sebagian \u201ckesalahan\u201d model kemungkinan adalah kesalahan label. ' +
      'Ini sebabnya akurasi tidak mendekati 100%. DistilBERT juga tetap bisa keliru pada sarkasme dan bahasa selain Inggris.'));
    g3.appendChild(pNo);
    sec.appendChild(g3);
    return sec;
  }

  function init(B) {
    // 1) penjelasan bagian Model: sekarang mencakup dua model
    const h = document.getElementById('model');
    const lead = h && h.nextElementSibling;
    if (lead && lead.classList.contains('lead')) {
      lead.textContent =
        'Dua model diuji pada data uji yang sama, dan data uji baru dibuka sekali setelah model dipilih. ' +
        'Model linear (' + B.baseline.model + ') dipilih dari 18 kombinasi algoritma, fitur, dan parameter pada data validasi; ' +
        'papan peringkat dan tabel latih-uji di bawah ini milik model linear. ' +
        'Setelahnya ada DistilBERT, model bahasa berbasis Transformer yang di-fine-tune, beserta perbandingannya dengan model linear.';
    }
    // 2) sisipkan bagian baru sebelum judul "Big Data"
    if (document.getElementById('bertsec')) return;
    const anchor = document.getElementById('bigdata');
    if (!anchor) return;
    anchor.parentNode.insertBefore(build(B), anchor);
  }

  fetch('bert.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('bert.json ' + r.status); return r.json(); })
    .then(init)
    .catch((e) => { console.warn('Bagian DistilBERT tidak dimuat:', e.message); });
})();
