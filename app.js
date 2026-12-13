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
const ID_WORDS=new Set(['yang','dan','saya','aku','kamu','tidak','nggak','gak','banget','sekali','sangat','dengan','untuk','dari','adalah','ini','itu','bisa','tapi','sudah','belum','karena','kalau','jadi','kecewa','senang','enak','buruk','bagus','jelek','makanan','pelayanan']);
const looksIndo=t=>t.toLowerCase().split(/[^a-z]+/).filter(w=>ID_WORDS.has(w)).length>=2;
/* ---------- DistilBERT lewat API (Hugging Face Spaces) ---------- */
/* Isi url dengan alamat Space Anda setelah dibuat, mis. 'https://username-sentiment-distilbert.hf.space'. Kosong = DistilBERT nonaktif. */
const API={url:'https://api-sentiment-production.up.railway.app',timeoutMs:60000};
const apiOn=()=>/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(API.url);
const mdl=()=>{const r=document.querySelector('input[name="mdl"]:checked');return apiOn()&&r?r.value:'linear'};
const mkAdd=box=>(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;box.appendChild(e);return e};
function initMode(){
  const on=apiOn(),n=$('#modenote');
  document.querySelectorAll('input[name="mdl"]').forEach(r=>{if(r.value!=='linear')r.disabled=!on});
  if(on){document.querySelector('input[name="mdl"][value="both"]').checked=true;
    n.textContent='Mode DistilBERT dan Bandingkan mengirim teks ke server API di Hugging Face Spaces untuk diproses. Kode API tidak menyimpan atau mencatat teks. Server gratis bisa tertidur dan butuh sekitar satu menit untuk bangun. Akurasi uji: linear sekitar 78%, DistilBERT 84,9%.'}
  else{document.querySelector('input[name="mdl"][value="linear"]').checked=true;n.textContent='DistilBERT belum aktif: isi API.url di app.js dengan alamat Space Hugging Face Anda.'}
}
async function callApi(text){
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),API.timeoutMs);
  try{
    const r=await fetch(API.url+'/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text.slice(0,500)}),signal:ctl.signal});
    if(r.status===429)throw new Error('sibuk');
    if(!r.ok)throw new Error('http '+r.status);
    const d=await r.json();
    if(!d||typeof d.p_positif!=='number'||!(d.p_positif>=0&&d.p_positif<=1))throw new Error('respons tidak valid');
    return d;
  }finally{clearTimeout(t)}
}
function drawVerdict(add,p,pos,unsure){
  const v=add('div','verdict',unsure?'Ragu, cenderung '+(pos?'positif':'negatif'):(pos?'Positif':'Negatif'));v.style.color=unsure?'var(--ink)':(pos?'var(--pos)':'var(--neg)');
}
function drawMeter(add,p){
  const m=add('div','meter');m.appendChild(document.createElement('i')).style.left=(p*100)+'%';
  const e=add('div','ends');e.innerHTML='<span>Negatif</span><span>Positif</span>';
}
function renderLinear(text,add){
  const r=predict(text);
  if(!r.known){add('p','out','Tidak ada kata yang dikenali model linear. Coba kalimat bahasa Inggris yang lebih panjang.');return}
  const unsure=r.conf<0.6,pos=r.score>0;
  drawVerdict(add,r.p,pos,unsure);
  add('p','cap','Skor keyakinan '+pct(r.conf)+'. Ini skor margin SVM yang diubah ke persen, bukan probabilitas murni.');
  drawMeter(add,r.p);
  add('p','cap','Kata yang paling menentukan:');
  const ch=add('div','chips');r.top.forEach(([t,v])=>{const s=document.createElement('span');s.className='chip '+(v>0?'p':'n');s.textContent=t+' '+(v>0?'+':'−')+c1(Math.abs(v),2);ch.appendChild(s)});
  add('p','cap','Teks setelah dibersihkan: '+(r.cleaned||'(kosong)'));
  saveResult({model:'linear',label:unsure?'ragu':(pos?'positif':'negatif'),skor:clamp(r.score,-50,50),p_positif:clamp(r.p,0,1),keyakinan:clamp(r.conf,0,1)},add,text);
}
async function renderBert(text,add,fallback){
  const wait=add('p','cap','Menghubungi server DistilBERT… Jika server sedang tidur, butuh sekitar satu menit untuk bangun.');
  let d;
  try{d=await callApi(text)}catch(e){
    wait.remove();
    const why=e&&e.name==='AbortError'?'melewati batas waktu':(e&&e.message==='sibuk'?'server menolak karena terlalu banyak permintaan':'server tidak dapat dihubungi');
    add('p','err','DistilBERT tidak tersedia ('+why+'). Coba lagi sebentar.');
    if(fallback){add('p','cap','Sebagai cadangan, ditampilkan hasil model linear.');renderLinear(text,add)}
    return false;
  }
  wait.remove();
  const p=d.p_positif,conf=Math.max(p,1-p),unsure=conf<0.6,pos=p>=0.5;
  drawVerdict(add,p,pos,unsure);
  add('p','cap','Probabilitas positif '+pct(p)+' (softmax dari DistilBERT hasil fine-tuning). Akurasi uji 84,9% pada 302.793 tweet.');
  drawMeter(add,p);
  if(typeof d.ms==='number')add('p','cap','Waktu proses di server: '+id(d.ms)+' ms, belum termasuk waktu jaringan.');
  saveResult({model:'distilbert',label:unsure?'ragu':(pos?'positif':'negatif'),skor:null,p_positif:clamp(p,0,1),keyakinan:clamp(conf,0,1)},add,text);
  return true;
}
async function show(text){
  const box=$('#res'),m=mdl(),lin=m!=='bert',brt=m!=='linear';box.replaceChildren();
  $('#coba').classList.toggle('wide',lin&&brt);
  const top=mkAdd(box);
  if(looksIndo(text))top('p','warn','Kalimat ini tampak berbahasa Indonesia. Kedua model hanya dilatih pada tweet berbahasa Inggris, jadi hasil di bawah tidak bisa diandalkan.');
  const wrap=top('div',lin&&brt?'cmp':'');
  const sect=title=>{const s=document.createElement('div');s.className='mres';wrap.appendChild(s);const a=mkAdd(s);if(title)a('h3','mh',title);return a};
  if(lin)renderLinear(text,sect(brt?'Model linear (di peramban)':null));
  if(brt)await renderBert(text,sect('DistilBERT (lewat API)'),!lin);
}
const EX=['I love this so much, best day ever!!!','This is the worst service, I hate it',"I don't hate it, it's actually pretty nice",'not good at all','going to the office today'];
EX.forEach(t=>{const b=document.createElement('button');b.className='ex';b.textContent=t.length>26?t.slice(0,24)+'…':t;b.onclick=()=>{$('#txt').value=t;if(model)show(t)};$('#ex').appendChild(b)});
const run=()=>{const t=$('#txt').value.trim();if(t&&model)show(t)};
$('#go').onclick=run;$('#txt').addEventListener('keydown',e=>{if(e.ctrlKey&&e.key==='Enter')run()});
fetch('model.json').then(r=>r.json()).then(m=>{model=m;stop=new Set(m.preprocessing.stopwords);$('#go').disabled=false;$('#go').textContent='Analisis'})
  .catch(()=>{$('#go').textContent='Model gagal dimuat';$('#res').innerHTML='<p class="err">Berkas model.json tidak bisa dimuat. Jalankan lewat server (bukan file://) dan pastikan model.json ada.</p>'});

/* ---------- Cloud (Supabase REST): hasil prediksi, dan teks bila pengunjung mengizinkan ---------- */
/* Kunci di bawah adalah publishable key: memang dirancang publik. Keamanan data dijaga oleh Row Level Security
   di database (pengunjung hanya boleh INSERT, tidak bisa membaca teks siapa pun; statistik lewat fungsi agregat). Jangan taruh secret key di sini. */
const CLOUD={url:'https://ulowawqybjqpyyiqfoce.supabase.co',key:'sb_publishable_W2raxe45hm9fy2OSi5wmIg_h-CkUs-x'};
const cloudFetch=(path,opt={})=>fetch(CLOUD.url+'/rest/v1/'+path,{...opt,headers:{apikey:CLOUD.key,'Content-Type':'application/json',...(opt.headers||{})}});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?n:(n&3|8)).toString(16)});

function saveResult(rec,add,text){
  const pid=uuid(),simpan=$('#simpan').checked;
  const saved=cloudFetch('prediksi',{method:'POST',headers:{Prefer:'return=minimal'},
    body:JSON.stringify({id:pid,model:rec.model,label:rec.label,skor:rec.skor,p_positif:rec.p_positif,keyakinan:rec.keyakinan,teks:simpan?text.slice(0,500):null})})
    .then(x=>{if(!x.ok)throw new Error(x.status);loadStats();return true}).catch(()=>false);
  const row=add('div','row'),q=document.createElement('span');q.className='cap';q.textContent='Apakah prediksi ini benar?';row.appendChild(q);
  const note=add('p','cap',simpan?'Disimpan di cloud: teks Anda, label, skor, dan penilaian Anda.':'Disimpan di cloud: label, skor, dan penilaian Anda, tanpa teks.');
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
const NM={linear:'Linear',distilbert:'DistilBERT'};
function perModel(pm){
  const el=$('#permodel');if(!pm){el.textContent='';return}
  el.textContent='Penilaian pengunjung per model. '+Object.keys(NM).map(k=>{const m=pm[k],n=m?m.benar+m.salah:0;return NM[k]+': '+(n?id(m.benar)+' dari '+id(n)+' dinilai benar ('+pct(m.benar/n)+')':'belum ada penilaian')}).join('. ')+'.';
}
function renderStats(s){
  perModel(s.per_model);
  const nilai=s.benar+s.salah;
  $('#cloudkpis').innerHTML=[[id(s.total),'Prediksi tersimpan','Dari semua pengunjung'],[id(s.positif)+' / '+id(s.negatif),'Positif / negatif','Hasil prediksi model'],[id(s.ragu),'Prediksi ragu','Keyakinan di bawah 60%'],[nilai?id(s.benar)+' dari '+id(nilai):'Belum ada','Dinilai benar','Penilaian pengunjung, bukan data uji']]
    .map(k=>`<div class="panel kpi"><b>${k[0]}</b><span>${k[1]}</span><small>${k[2]}</small></div>`).join('');
}
function loadStats(){
  cloudFetch('rpc/ringkasan_prediksi',{method:'POST',body:'{}'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(renderStats)
    .catch(()=>{$('#cloudkpis').innerHTML='<p class="err">Statistik cloud belum bisa dimuat. Prediksi tetap berjalan.</p>'});
}
loadStats();

/* ---------- Unggah CSV: analisis banyak teks, sepenuhnya di peramban ---------- */
const CSV_MAX_BYTES=25*1024*1024,CSV_MAX_ROWS=200000;
const TEXT_NAMES=['text','teks','tweet','review','ulasan','komentar','comment','content','kalimat','sentence','message','pesan','body','caption','description','deskripsi'];
const HEAD_HINTS=TEXT_NAMES.concat(['id','label','sentiment','sentimen','target','user','username','date','tanggal','polarity','flag','title','judul']);
const DELIM_NAME={',':'koma',';':'titik koma','\t':'tab','|':'garis tegak'};
let CSV=null,csvChart=null;

function parseCSV(txt,d,limit=CSV_MAX_ROWS+1){
  const rows=[];let row=[],f='',q=false,i=0,truncated=false;const n=txt.length;
  while(i<n){
    const c=txt[i];
    if(q){if(c==='"'){if(txt[i+1]==='"'){f+='"';i+=2;continue}q=false;i++;continue}f+=c;i++;continue}
    if(c==='"'&&f===''){q=true;i++;continue}
    if(c===d){row.push(f);f='';i++;continue}
    if(c==='\r'||c==='\n'){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f='';i++;if(rows.length>limit){truncated=true;break}continue}
    f+=c;i++;
  }
  if(!truncated&&(f!==''||row.length)){row.push(f);rows.push(row)}
  const clean=rows.filter(r=>!(r.length===1&&r[0]===''));
  if(clean.length>limit){clean.length=limit;truncated=true}
  return{rows:clean,truncated};
}
function detectDelim(txt){
  const sample=txt.slice(0,20000);let best=',',score=-1;
  for(const d of[',',';','\t','|']){
    let rows=parseCSV(sample,d,40).rows;if(rows.length>1)rows=rows.slice(0,-1);rows=rows.slice(0,20);
    if(!rows.length)continue;
    const w=rows[0].length,same=rows.filter(r=>r.length===w).length,s=w>1?same*1000+w:0;
    if(s>score){score=s;best=d}
  }
  return best;
}
const hasHeader=rows=>(rows[0]||[]).some(c=>HEAD_HINTS.includes(c.trim().toLowerCase()));
function pickCol(rows,head,w){
  if(head){const k=rows[0].findIndex(c=>TEXT_NAMES.includes(c.trim().toLowerCase()));if(k>=0)return k}
  const s=head?1:0,body=rows.slice(s,s+100);let best=0,bl=-1;
  for(let k=0;k<w;k++){
    const L=body.map(r=>r[k]||'').filter(v=>v&&!/^[\d\s.:\-+/]*$/.test(v)).reduce((a,v)=>a+v.length,0)/Math.max(1,body.length);
    if(L>bl){bl=L;best=k}
  }
  return best;
}
const csvMsg=t=>{const p=document.createElement('p');p.className='err';p.textContent=t;$('#csvres').replaceChildren(p)};

async function csvLoad(file){
  CSV=null;$('#csvctl').hidden=true;$('#csvres').replaceChildren();
  if(file.size>CSV_MAX_BYTES){csvMsg('Berkas terlalu besar (maksimal 25 MB). Ambil sampel atau potong dulu.');return}
  const buf=await file.arrayBuffer();let txt,latin=false;
  try{txt=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{txt=new TextDecoder('windows-1252').decode(buf);latin=true}
  txt=txt.replace(/^\uFEFF/,'');
  const d=detectDelim(txt),P=parseCSV(txt,d);
  if(!P.rows.length){csvMsg('Berkas kosong atau tidak bisa dibaca sebagai CSV.');return}
  CSV={name:file.name,delim:d,rows:P.rows,truncated:P.truncated,latin};
  $('#csvhead').checked=hasHeader(P.rows);$('#csvctl').hidden=false;csvFill();
}
function csvFill(){
  if(!CSV)return;
  const head=$('#csvhead').checked,rows=CSV.rows,w=Math.max(...rows.slice(0,50).map(r=>r.length)),sel=$('#csvcol');
  sel.replaceChildren();
  for(let k=0;k<w;k++){
    const o=document.createElement('option'),name=head?(rows[0][k]||'').trim():'',smp=((rows[head?1:0]||[])[k]||'').slice(0,28);
    o.value=k;o.textContent=name?`${k+1}. ${name}`:`Kolom ${k+1}`+(smp?` (mis. “${smp}”)`:'');sel.appendChild(o);
  }
  sel.value=pickCol(rows,head,w);
  $('#csvinfo').textContent=`${CSV.name}: ${id(rows.length-(head?1:0))} baris, ${w} kolom, pemisah ${DELIM_NAME[CSV.delim]}.`
    +(CSV.truncated?` Hanya ${id(CSV_MAX_ROWS)} baris pertama yang dibaca.`:'')+(CSV.latin?' Berkas bukan UTF-8, dibaca sebagai Windows-1252.':'');
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function csvRun(){
  if(!CSV)return;
  if(!model){csvMsg('Model belum selesai dimuat. Coba lagi sebentar.');return}
  const head=$('#csvhead').checked,col=+$('#csvcol').value,start=head?1:0,rows=CSV.rows,total=rows.length-start;
  if(total<1){csvMsg('Tidak ada baris data untuk dianalisis.');return}
  const out=new Array(total),cnt={positif:0,negatif:0,ragu:0,tak:0,kosong:0,indo:0},go=$('#csvgo'),pg=$('#csvprog');
  go.disabled=true;pg.hidden=false;pg.value=0;
  for(let s=0;s<total;s+=1500){
    for(let k=s;k<Math.min(total,s+1500);k++){
      const t=(rows[start+k][col]||'').trim();
      if(!t){out[k]={lab:'kosong'};cnt.kosong++;continue}
      const r=predict(t);
      if(!r.known){out[k]={lab:'tak_dikenali'};cnt.tak++;continue}
      const lab=r.conf<0.6?'ragu':(r.score>0?'positif':'negatif'),indo=looksIndo(t);
      out[k]={lab,score:r.score,conf:r.conf,indo};cnt[lab]++;if(indo)cnt.indo++;
    }
    pg.value=Math.round(s/total*100);await tick();
  }
  pg.hidden=true;go.disabled=false;
  csvRender(out,start,col,cnt,head);
}
function csvRender(out,start,col,cnt,head){
  const ok=cnt.positif+cnt.negatif+cnt.ragu,P=n=>ok?pct(n/ok)+' dari baris terbaca':'-',box=$('#csvres'),rows=CSV.rows;
  box.replaceChildren();
  if(!ok){csvMsg('Tidak ada baris yang mengandung kata yang dikenal model. Pastikan kolom teks dan bahasanya (Inggris) sudah benar.');return}
  const kp=document.createElement('section');kp.className='kpis';
  kp.innerHTML=[[id(cnt.positif),'Positif',P(cnt.positif)],[id(cnt.negatif),'Negatif',P(cnt.negatif)],[id(cnt.ragu),'Ragu','Keyakinan di bawah 60%'],[id(cnt.tak+cnt.kosong),'Dilewati',id(cnt.kosong)+' kosong, '+id(cnt.tak)+' tanpa kata dikenal']]
    .map(k=>`<div class="panel kpi"><b>${k[0]}</b><span>${k[1]}</span><small>${k[2]}</small></div>`).join('');
  box.appendChild(kp);
  if(cnt.indo>ok*0.2){const w=document.createElement('p');w.className='warn';w.style.marginTop='12px';
    w.textContent=`${id(cnt.indo)} baris (${pct(cnt.indo/ok)}) tampak berbahasa Indonesia. Model hanya dilatih pada bahasa Inggris, jadi hasil baris tersebut tidak bisa diandalkan.`;box.appendChild(w)}
  const g=document.createElement('div');g.className='grid2';g.style.marginTop='12px';
  g.innerHTML='<div class="panel"><h3>Komposisi hasil</h3><div class="chart h220"><canvas id="c-csv"></canvas></div></div><div class="panel"><h3>Contoh hasil (15 baris pertama)</h3><div class="scrollx"><table class="pv" id="csvtab"></table></div></div>';
  box.appendChild(g);
  if(csvChart&&csvChart.destroy)csvChart.destroy();
  csvChart=chart('#c-csv','doughnut',{labels:['Negatif','Positif','Ragu'],datasets:[{data:[cnt.negatif,cnt.positif,cnt.ragu],backgroundColor:[NEG,POS,MUTE],borderWidth:0}]},{cutout:'62%',plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>' '+id(c.raw)+' baris'}}}});
  const tb=$('#csvtab'),hr=tb.insertRow();['No','Teks','Hasil','Keyakinan'].forEach((t,i)=>{const th=document.createElement('th');th.textContent=t;if(i===3)th.className='r';hr.appendChild(th)});
  out.slice(0,15).forEach((o,k)=>{
    const tr=tb.insertRow(),t=(rows[start+k][col]||'').trim(),cells=[k+1,t.length>120?t.slice(0,118)+'…':t,{positif:'Positif',negatif:'Negatif',ragu:'Ragu',kosong:'Kosong',tak_dikenali:'Tidak dikenali'}[o.lab],o.conf==null?'–':pct(o.conf)];
    cells.forEach((v,i)=>{const td=tr.insertCell();td.textContent=v;if(i===3)td.className='r';if(i===2&&(o.lab==='positif'||o.lab==='negatif'))td.style.color=o.lab==='positif'?'var(--pos)':'var(--neg)'});
  });
  const row=document.createElement('div');row.className='row';
  const b=document.createElement('button');b.className='go';b.textContent='Unduh hasil lengkap (.csv)';b.onclick=()=>csvDownload(out,start,head);row.appendChild(b);
  const cp=document.createElement('span');cp.className='cap';cp.textContent='Kolom asli ditambah label_sentimen, skor, keyakinan, dan catatan.';row.appendChild(cp);box.appendChild(row);
}
const NUMONLY=/^[-+]?\d+([.,]\d+)?$/;
function csvCell(v,d){
  let s=String(v);
  if(s&&!NUMONLY.test(s)&&/^[=+\-@\t\r]/.test(s))s="'"+s;   /* cegah formula Excel dari isi berkas */
  return /["\r\n]/.test(s)||s.includes(d)?'"'+s.replace(/"/g,'""')+'"':s;
}
function csvDownload(out,start,head){
  const d=CSV.delim,dec=d===';'?',':'.',rows=CSV.rows,w=Math.max(...rows.slice(0,50).map(r=>r.length));
  const hdr=(head?rows[0].slice(0,w):[]);while(hdr.length<w)hdr.push('kolom_'+(hdr.length+1));
  const lines=[hdr.concat(['label_sentimen','skor','keyakinan','catatan']).map(c=>csvCell(c,d)).join(d)];
  const num=x=>x==null?'':String(Math.round(x*10000)/10000).replace('.',dec);
  out.forEach((o,k)=>{
    const r=rows[start+k],cells=[];for(let j=0;j<w;j++)cells.push(csvCell(r[j]==null?'':r[j],d));
    const note=o.lab==='kosong'?'teks kosong':o.lab==='tak_dikenali'?'tidak ada kata yang dikenal model':o.indo?'tampak berbahasa Indonesia':'';
    lines.push(cells.concat([o.lab,num(o.score),num(o.conf),note]).join(d));
  });
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a'),u=URL.createObjectURL(blob);
  a.href=u;a.download='hasil_'+CSV.name.replace(/\.[^.]*$/,'').replace(/[^\w.-]+/g,'_')+'.csv';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
$('#csvfile').addEventListener('change',e=>{const f=e.target.files[0];if(f)csvLoad(f).catch(()=>csvMsg('Berkas tidak bisa dibaca. Coba simpan ulang sebagai CSV (UTF-8).'))});
$('#csvhead').addEventListener('change',csvFill);
$('#csvgo').onclick=csvRun;

initMode();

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
