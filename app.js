const $=s=>document.querySelector(s), css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const id=n=>Math.round(n).toLocaleString('id-ID'), c1=(n,d=1)=>n.toFixed(d).replace('.',','), pct=n=>c1(n*100)+'%';
const POS=css('--pos'),NEG=css('--neg'),LINE=css('--line'),MUTE=css('--mute');
Chart.defaults.font.family='"Plus Jakarta Sans",system-ui,sans-serif';Chart.defaults.color=MUTE;Chart.defaults.borderColor=LINE;
const chart=(el,type,data,o={})=>new Chart($(el),{type,data,options:{maintainAspectRatio:false,...o}});
const hz=(o={})=>({indexAxis:'y',...o});

/* ---------- Prediksi (sama dengan sentiment_predictor.py) ---------- */
const WS='[ \\t\\n\\r\\f\\v]';
function clean(t){
  return t.replace(/[\u2018\u2019]/g,"'").toLowerCase()
    .replace(new RegExp('http[^ \\t\\n\\r\\f\\v]+|www\\.[^ \\t\\n\\r\\f\\v]+','g'),' ')
    .replace(/@\w+|#\w+/g,' ').replace(/&[a-z]+;|&#\d+;/g,' ')
    .replace(/won't/g,'will not').replace(/can't/g,'can not').replace(/n't\b/g,' not')
    .replace(new RegExp('[^a-z \\t\\n\\r\\f\\v]','g'),' ').replace(/([a-z])\1{2,}/g,'$1$1')
    .replace(new RegExp(WS+'+','g'),' ').trim();
}
let model=null,stop=null;
function predict(text){
  const cleaned=clean(text),toks=cleaned.split(/[^a-zA-Z0-9_]+/).filter(t=>t.length>=model.preprocessing.min_token_length&&!stop.has(t));
  const terms=model.preprocessing.use_bigram?toks.concat(toks.slice(1).map((t,i)=>toks[i]+' '+t)):toks,cnt={};
  terms.forEach(t=>cnt[t]=(cnt[t]||0)+1);
  const contrib=Object.entries(cnt).filter(([t])=>t in model.terms).map(([t,n])=>[t,n*model.terms[t]]);
  const score=model.bias+contrib.reduce((a,[,v])=>a+v,0),p=1/(1+Math.exp(-score));
  return{cleaned,score,p,conf:Math.max(p,1-p),known:contrib.length,top:contrib.sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,6)};
}
function show(text){
  const r=predict(text),box=$('#res');box.replaceChildren();
  const add=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;box.appendChild(e);return e};
  if(!r.known){add('p','out','Tidak ada kata yang dikenali model. Coba kalimat bahasa Inggris yang lebih panjang.');return}
  const unsure=r.conf<0.6,lbl=unsure?'Ragu, cenderung '+(r.score>0?'positif':'negatif'):(r.score>0?'Positif':'Negatif');
  const v=add('div','verdict',lbl);v.style.color=unsure?'var(--ink)':(r.score>0?'var(--pos)':'var(--neg)');
  add('p','cap','Skor keyakinan '+pct(r.conf)+'. Ini skor margin SVM yang diubah ke persen, bukan probabilitas murni.');
  const m=add('div','meter');m.appendChild(document.createElement('i')).style.left=(r.p*100)+'%';
  const e=add('div','ends');e.innerHTML='<span>Negatif</span><span>Positif</span>';
  add('p','cap','Kata yang paling menentukan:');
  const ch=add('div','chips');r.top.forEach(([t,v])=>{const s=document.createElement('span');s.className='chip '+(v>0?'p':'n');s.textContent=t+' '+(v>0?'+':'−')+c1(Math.abs(v),2);ch.appendChild(s)});
  add('p','cap','Teks setelah dibersihkan: '+(r.cleaned||'(kosong)'));
  saveResult(r,unsure,add);
}
const EX=['I love this so much, best day ever!!!','This is the worst service, I hate it',"I don't hate it, it's actually pretty nice",'not good at all','going to the office today'];
EX.forEach(t=>{const b=document.createElement('button');b.className='ex';b.textContent=t.length>26?t.slice(0,24)+'…':t;b.onclick=()=>{$('#txt').value=t;if(model)show(t)};$('#ex').appendChild(b)});
const run=()=>{const t=$('#txt').value.trim();if(t&&model)show(t)};
$('#go').onclick=run;$('#txt').addEventListener('keydown',e=>{if(e.ctrlKey&&e.key==='Enter')run()});
fetch('model.json').then(r=>r.json()).then(m=>{model=m;stop=new Set(m.preprocessing.stopwords);$('#go').disabled=false;$('#go').textContent='Analisis'})
  .catch(()=>{$('#go').textContent='Model gagal dimuat';$('#res').innerHTML='<p class="err">Berkas model.json tidak bisa dimuat. Jalankan lewat server (bukan file://) dan pastikan model.json ada.</p>'});

/* ---------- Cloud (Supabase REST): hanya hasil prediksi, tanpa teks ---------- */
/* Kunci di bawah adalah publishable key: memang dirancang publik. Keamanan data dijaga oleh Row Level Security
   di database (pengunjung hanya boleh INSERT; statistik dibaca lewat fungsi agregat). Jangan taruh secret key di sini. */
const CLOUD={url:'https://ulowawqybjqpyyiqfoce.supabase.co',key:'sb_publishable_W2raxe45hm9fy2OSi5wmIg_h-CkUs-x'};
const cloudFetch=(path,opt={})=>fetch(CLOUD.url+'/rest/v1/'+path,{...opt,headers:{apikey:CLOUD.key,'Content-Type':'application/json',...(opt.headers||{})}});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?n:(n&3|8)).toString(16)});

function saveResult(r,unsure,add){
  const pid=uuid(),label=unsure?'ragu':(r.score>0?'positif':'negatif');
  const saved=cloudFetch('prediksi',{method:'POST',headers:{Prefer:'return=minimal'},
    body:JSON.stringify({id:pid,label,skor:clamp(r.score,-50,50),keyakinan:clamp(r.conf,0,1)})})
    .then(x=>{if(!x.ok)throw new Error(x.status);loadStats();return true}).catch(()=>false);
  const row=add('div','row'),q=document.createElement('span');q.className='cap';q.textContent='Apakah prediksi ini benar?';row.appendChild(q);
  const note=add('p','cap','Yang disimpan di cloud hanya label, skor, dan penilaian Anda, tanpa teks.');
  [['Benar',true],['Salah',false]].forEach(([t,v])=>{
    const b=document.createElement('button');b.className='ex';b.textContent=t;
    b.onclick=async()=>{
      row.querySelectorAll('button').forEach(x=>x.disabled=true);
      if(!(await saved)){note.textContent='Hasil belum tersimpan di cloud, jadi penilaian tidak bisa dikirim.';return}
      const x=await cloudFetch('umpan_balik',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({prediksi_id:pid,benar:v})}).catch(()=>null);
      if(x&&x.ok){note.textContent='Terima kasih, penilaian Anda tersimpan.';loadStats()}
      else{note.textContent='Penilaian gagal dikirim. Coba lagi.';row.querySelectorAll('button').forEach(y=>y.disabled=false)}
    };
    row.appendChild(b);
  });
}
function renderStats(s){
  const nilai=s.benar+s.salah;
  $('#cloudkpis').innerHTML=[[id(s.total),'Prediksi tersimpan','Dari semua pengunjung'],[id(s.positif)+' / '+id(s.negatif),'Positif / negatif','Hasil prediksi model'],[id(s.ragu),'Prediksi ragu','Keyakinan di bawah 60%'],[nilai?id(s.benar)+' dari '+id(nilai):'Belum ada','Dinilai benar','Penilaian pengunjung, bukan data uji']]
    .map(k=>`<div class="panel kpi"><b>${k[0]}</b><span>${k[1]}</span><small>${k[2]}</small></div>`).join('');
}
function loadStats(){
  cloudFetch('rpc/ringkasan_prediksi',{method:'POST',body:'{}'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(renderStats)
    .catch(()=>{$('#cloudkpis').innerHTML='<p class="err">Statistik cloud belum bisa dimuat. Prediksi tetap berjalan.</p>'});
}
loadStats();

/* ---------- Dashboard ---------- */
fetch('data.json').then(r=>r.json()).then(render).catch(()=>{$('#kpis').innerHTML='<p class="err">data.json tidak bisa dimuat. Jalankan lewat server (bukan file://).</p>'});
function render(D){
  const T=D.test,M=D.meta,F=D.funnel,clean_n=F[F.length-1].baris,raw=F[0].baris;
  $('#kpis').innerHTML=[[pct(T.accuracy),'Akurasi data uji','Tebakan acak hanya 50%'],[pct(T.f1),'F1-score','Gabungan presisi dan recall'],[c1(T.auc,3),'AUC','1 sempurna, 0,5 acak'],[c1(clean_n/1e6,2)+' juta','Tweet bersih','Dari '+c1(raw/1e6,1)+' juta data mentah']]
    .map(k=>`<div class="panel kpi"><b>${k[0]}</b><span>${k[1]}</span><small>${k[2]}</small></div>`).join('');
  $('#metaline').textContent=`Model terpilih: ${M.algorithm} (${M.hyperparameter}) dengan fitur ${M.features}, ${id(M.vocab_size)} istilah. Dilatih pada ${id(M.train_rows)} tweet dan diuji pada ${id(M.test_rows)} tweet.`;

  chart('#c-label','doughnut',{labels:['Negatif','Positif'],datasets:[{data:[D.label.negatif,D.label.positif],backgroundColor:[NEG,POS],borderWidth:0}]},{cutout:'62%',plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>' '+id(c.raw)+' tweet'}}}});
  $('#cap-label').textContent=`Seimbang sempurna (${id(D.label.negatif)} per kelas), jadi akurasi bermakna. Ada ${id(D.quality.duplikat_id)} ID dan ${id(D.quality.duplikat_teks)} teks duplikat; tidak ada nilai kosong.`;

  $('#funnel').innerHTML='<table><tr><th>Tahap</th><th class="r">Baris</th><th class="r">Dibuang</th></tr>'+F.map((f,i)=>`<tr><td>${f.tahap.replace(/^\d\. /,'')}</td><td class="r">${id(f.baris)}</td><td class="r minus">${i?'−'+id(F[i-1].baris-f.baris):'–'}</td></tr>`).join('')+'</table>';
  $('#cap-funnel').textContent=`Total ${id(raw-clean_n)} baris (${pct((raw-clean_n)/raw)}) dibuang; terbanyak karena teks duplikat.`;

  const hs=D.hourly.map(h=>h.share*100),lo=Math.min(...hs),hi=Math.max(...hs);
  chart('#c-hour','line',{labels:D.hourly.map(h=>h.jam),datasets:[{label:'Positif',data:hs,borderColor:POS,backgroundColor:POS,pointRadius:3,tension:.25},{label:'50%',data:hs.map(()=>50),borderColor:MUTE,borderDash:[5,4],pointRadius:0}]},
    {scales:{y:{suggestedMin:35,suggestedMax:65,ticks:{callback:v=>v+'%'}},x:{title:{display:true,text:'Jam pada data'}}},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c1(c.raw)+'%'}}}});
  $('#cap-hour').textContent=`Berkisar ${c1(lo)}% sampai ${c1(hi)}%. Model hanya membaca teks (bukan jam), jadi pola ini tidak ikut dipelajari.`;
  const one=D.daily.tgl.map((t,i)=>[t,D.daily.negatif[i],D.daily.positif[i]]).filter(x=>!x[1]||!x[2]);
  if(one.length){const f=t=>new Date(t+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}),k=new Set(one.map(x=>x[1]?'negatif':'positif'));
    $('#cap-day').textContent=`Hanya hari yang memiliki data. Pada ${one.length} hari (${f(one[0][0])} sampai ${f(one[one.length-1][0])}) hanya tweet ${[...k].join(' dan ')} yang tercatat, tanda pengumpulan data tidak merata. Ini keterbatasan dataset.`}
  chart('#c-day','line',{labels:D.daily.tgl,datasets:[{label:'Negatif',data:D.daily.negatif,borderColor:NEG,backgroundColor:NEG,pointRadius:2,tension:.2},{label:'Positif',data:D.daily.positif,borderColor:POS,backgroundColor:POS,pointRadius:2,tension:.2}]},
    {scales:{x:{ticks:{maxTicksLimit:7}},y:{ticks:{callback:v=>id(v)}}},plugins:{legend:{position:'bottom'}}});

  chart('#c-freq','bar',{labels:D.freq.map(w=>w.w),datasets:[{label:'Negatif',data:D.freq.map(w=>w.neg),backgroundColor:NEG},{label:'Positif',data:D.freq.map(w=>w.pos),backgroundColor:POS}]},
    hz({scales:{x:{stacked:true,ticks:{callback:v=>id(v/1000)+' rb'}},y:{stacked:true,grid:{display:false}}},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.dataset.label+': '+id(c.raw)}}}}));
  const dn=D.disc.neg.slice().reverse(),dp=D.disc.pos,ds=dp.concat(dn);
  chart('#c-disc','bar',{labels:ds.map(d=>d.t),datasets:[{data:ds.map(d=>d.w),backgroundColor:ds.map(d=>d.w>0?POS:NEG)}]},
    hz({scales:{x:{title:{display:true,text:'log-odds (kiri negatif, kanan positif)'}},y:{grid:{display:false}}},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'log-odds '+c1(c.raw,2)+', muncul '+id(ds[c.dataIndex].n)+' kali'}}}}));

  const B=D.board,tb=$('#board'),draw=all=>{tb.innerHTML='<tr><th>#</th><th>Fitur</th><th>Algoritma</th><th>Parameter</th><th class="r">F1</th><th class="r">AUC</th></tr>'+B.slice(0,all?B.length:6).map((b,i)=>`<tr class="${i?'':'best'}"><td>${i+1}</td><td>${b.fitur}</td><td>${b.algo}</td><td>${b.param}</td><td class="r">${c1(b.f1,4)}</td><td class="r">${c1(b.auc,4)}</td></tr>`).join('')};
  draw(false);let all=false;$('#more').onclick=e=>{all=!all;draw(all);e.target.textContent=all?'Tampilkan 6 teratas':'Tampilkan semua '+B.length};$('#more').textContent='Tampilkan semua '+B.length;
  const tr=D.train;$('#tt').innerHTML='<tr><th></th><th class="r">Akurasi</th><th class="r">F1</th><th class="r">AUC</th></tr>'
    +`<tr><td>Data latih (sampel 20%)</td><td class="r">${pct(tr.accuracy)}</td><td class="r">${pct(tr.f1)}</td><td class="r">${c1(tr.auc,3)}</td></tr><tr><td>Data uji</td><td class="r">${pct(T.accuracy)}</td><td class="r">${pct(T.f1)}</td><td class="r">${c1(T.auc,3)}</td></tr>`;
  $('#cap-tt').textContent=`Selisih akurasi latih dan uji ${c1((tr.accuracy-T.accuracy)*100)} poin, cukup kecil, tanda model tidak overfitting berat. Pada data uji, presisi ${pct(T.precision)} dan recall ${pct(T.recall)}.`;

  const bd=D.bigdata;
  chart('#c-time','bar',{labels:bd.map(b=>b.tahap.split(' (')[0]),datasets:[{data:bd.map(b=>b.dtk),backgroundColor:POS}]},
    hz({scales:{x:{title:{display:true,text:'detik'}},y:{grid:{display:false}}},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c1(c.raw,1)+' detik',afterLabel:c=>bd[c.dataIndex].thr?id(bd[c.dataIndex].thr)+' baris per detik':''}}}}));
}
