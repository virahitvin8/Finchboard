import {archiveDocument,renderBoard} from './board.mjs';
import {renderUniversal,clearUniversalCharts} from './universal.mjs';
import {csvText} from './data-engine.mjs';
import {exportAction} from './downloads.mjs';
import {setupUpdates,describeStorage} from './updates.mjs';
const $ = id => document.getElementById(id);
const apiFetch = (url,options={}) => window.FINCH_API ? window.FINCH_API.fetch(url,options) : fetch(url,options.method==='PUT'?{...options,headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)}:options);
let docs = [], selected = '', widgets = [], charts = [], archive = null, legacySamples = [];
try { widgets = JSON.parse(localStorage.getItem('finch-widgets') || '[]'); } catch {}
let initialized = new Set();
let filters = new Map();
let studySeason = '*', studyCategory = '*', studyPage = 0, studySort = 'name';
try { initialized = new Set(JSON.parse(localStorage.getItem('finch-initialized') || '[]')); } catch {}
const fmt = n => new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(n);
function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
function toast(msg) { $('toast').textContent = msg; $('toast').style.display = 'block'; clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').style.display = 'none', 4000); }
function option(value, label) { const o = el('option', label); o.value = value; return o; }
function save() { localStorage.setItem('finch-widgets', JSON.stringify(widgets)); }
function initializeWidgets() {
  for (const d of docs) {
    if (initialized.has(d.id)) continue;
    initialized.add(d.id);
  }
  save(); localStorage.setItem('finch-initialized',JSON.stringify([...initialized]));
}
async function refresh() {
  const res = await apiFetch('/api/documents'); if (!res.ok) throw Error('Could not load library');
  const entries=await res.json();legacySamples=entries.filter(d=>d.legacyDemo);
  docs = [...entries.filter(d=>!d.legacyDemo).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)),...(archive?[archive]:[])];
  initializeWidgets();
  if (!docs.some(d => d.id === selected)) selected = docs[0]?.id||'';
  await hydrate(selected);
  render();
}
function current() { return docs.find(d => d.id === selected); }
async function hydrate(id){
  const d=docs.find(x=>x.id===id);if(!d?.catalogOnly)return;
  const res=await apiFetch('/api/documents/'+id);if(!res.ok)throw Error('Could not open dataset.');
  const full=await res.json();docs=docs.map(x=>x.id===id?full:x);
}
async function selectWorkspace(id){try{await hydrate(id);selected=id;render();}catch(e){toast(e.message);}}
function render() {
  const d=current(),archive=d?.source==='Archive snapshot';
  $('universal').hidden=archive; $('overview').hidden=!archive;
  document.querySelector('.workspace-toolbar').hidden=!d||archive;
  $('emptyWorkspace').hidden=Boolean(d);$('workspaceDrop').hidden=!d;
  $('widgetArea').hidden=!d;
  $('summary').hidden=!d;
  $('exportPdf').hidden=!d;
  if(!d){clearUniversalCharts();$('universalBody').replaceChildren();}
  const select=selectWorkspace;
  if(archive){clearUniversalCharts();renderBoard(docs,selected,select);}
  else if(d)renderUniversal(d,docs,select,saveWorkspace,render,copyWorkspace);
  $('summary').replaceChildren();
  const tables = docs.flatMap(d => d.tables || []);
  const stats = [['Documents',docs.length],['Data tables',tables.length],['Data rows',tables.reduce((a,t) => a+(t.rowCount??t.rows.length),0)],['Text sections',docs.reduce((a,d) => a+(d.sectionCount??d.sections?.length??0),0)]];
  for (const [label,value] of stats) { const card = el('div',null,'tile'); card.append(el('small',label),el('strong',fmt(value))); $('summary').append(card); }
  $('document').replaceChildren(...(docs.length?docs.map(d => option(d.id,d.name)):[option('','No files imported')])); $('document').value = selected;
  $('documentInfo').replaceChildren();
  const legacy=$('legacySamples');legacy.replaceChildren();legacy.hidden=!legacySamples.length;
  if(legacySamples.length){legacy.append(el('summary',`Archived sample copies (${legacySamples.length})`),el('p','These exact copies of the former sample are excluded from dashboard totals. They remain stored until you remove them.'));
    for(const sample of legacySamples){const remove=el('button','Remove '+sample.name,'secondary');remove.onclick=async()=>{
      if(!confirm('Permanently remove this saved sample copy?'))return;
      try{const result=await apiFetch('/api/documents/'+sample.id,{method:'DELETE'});if(!result.ok)throw Error('Removal failed.');await refresh();}catch(e){toast(e.message);}
    };legacy.append(remove);}}
  if (!d) $('documentInfo').append(el('span','Add a document to inspect its contents.'));
  else {
    $('documentInfo').append(el('strong',d.name),el('p',d.source==='Archive snapshot'?'Independent archive snapshot · Pitch-time figures':'Updated '+new Date(d.updatedAt).toLocaleString()+' · '+(d.source || 'Uploaded')));
    for (const w of d.warnings || []) $('documentInfo').append(el('p',w));
    if (d.source!=='Archive snapshot') {
      const remove = el('button','Remove from library','secondary');
      remove.onclick = async () => { if (!confirm('Remove this indexed document from the library?')) return; await apiFetch('/api/documents/'+d.id,{method:'DELETE'}); await refresh(); };
      $('documentInfo').append(remove);
    }
  }
  setupFilters(d); renderStudy(d); renderPreview(d); renderWidgets();
  const isStudy = Boolean(studyTable(d));
  $('filters').hidden = isStudy || !d?.tables?.length;
  $('preview').hidden = isStudy;
}
async function saveWorkspace(record){
  if(['Archive snapshot','Watched folder'].includes(record.source)){
    docs=docs.map(d=>d.id===record.id?record:d);return;
  }
  const response=await apiFetch('/api/documents/'+record.id,{method:'PUT',body:record});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Save failed.');
  docs=docs.map(d=>d.id===record.id?result:d);
}
async function copyWorkspace(doc,sheet=0){
  const t=doc.tables?.[sheet];if(!t)return;
  const file=new File([csvText(t)],t.name+' editable.csv',{type:'text/csv'});
  await upload([file]);
}
function studyTable(d) {
  if(d?.source==='Archive snapshot') return null;
  const t = d?.tables?.[0];
  return t && ['season','name','industry','dealStatus'].every(h=>t.headers.includes(h)) ? t : null;
}
function studyRows(t) {
  const col = h=>t.headers.indexOf(h);
  return t.rows.filter(r=>(studySeason==='*' || String(r[col('season')])===studySeason) &&
    (studyCategory==='*' || String(r[col('industry')])===studyCategory));
}
function studyValue(t,r,h) {
  if (['dealAmountCr','dealEquityPct','dealValuationCr'].includes(h) && r[t.headers.indexOf('dealStatus')] !== 'Deal') return '';
  return r[t.headers.indexOf(h)] ?? '';
}
function renderStudy(d) {
  const panel = $('study'), t = studyTable(d);
  panel.hidden = !t; panel.replaceChildren();
  if (!t) return;
  const col = h=>t.headers.indexOf(h), value = (r,h)=>col(h)<0 ? '' : studyValue(t,r,h);
  const seasons = [...new Set(t.rows.map(r=>String(value(r,'season'))))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const cats = [...new Set(t.rows.filter(r=>studySeason==='*' || String(value(r,'season'))===studySeason).map(r=>String(value(r,'industry'))))].sort();
  if (studyCategory!=='*' && !cats.includes(studyCategory)) studyCategory='*';
  const title = el('div',null,'study-title');
  title.append(el('p','SHARK TANK INDIA / RESEARCH VIEW','eyebrow'),el('h2','Deal floor'),el('p','Season and category analysis from the imported archive.'));
  panel.append(title);
  const bar = el('div',null,'study-filters');
  function selector(label, options, val, change) {
    const wrap = el('label',label), select = el('select');
    select.append(...options.map(([v,l])=>option(v,l))); select.value=val;
    select.onchange=()=>{change(select.value); studyPage=0; render();}; wrap.append(select); bar.append(wrap);
  }
  selector('Season',[['*','All seasons'],...seasons.map(s=>[s,'Season '+s])],studySeason,v=>{studySeason=v;studyCategory='*';});
  selector('Category',[['*','All categories'],...cats.map(c=>[c,c])],studyCategory,v=>studyCategory=v);
  selector('Sort companies',[['name','Company name'],['yearlyRevenueCr','Reported revenue'],['dealAmountCr','On-show deal amount'],['askValuationCr','Ask valuation']],studySort,v=>studySort=v);
  panel.append(bar);
  const rows = studyRows(t), deals = rows.filter(r=>String(value(r,'dealStatus'))==='Deal');
  const sum = (list,h)=>list.reduce((a,r)=>a+(Number(value(r,h))||0),0);
  const cards = el('div',null,'summary study-summary');
  for (const [label,v] of [['Pitches on file',fmt(rows.length)],['On-show deals',fmt(deals.length)],['Deal rate',rows.length ? fmt(100*deals.length/rows.length)+'%' : '—'],['Reported deal amount', '₹'+fmt(sum(deals,'dealAmountCr'))+' Cr']]) {
    const tile=el('div',null,'tile');tile.append(el('small',label),el('strong',v));cards.append(tile);
  }
  panel.append(cards,el('p','On-show offers may differ from completed investments. Non-deal amounts are excluded. The archive contains inconsistent values, so verify figures against the source before publishing.','study-note'));
  const investors = new Map();
  for (const r of deals) {
    const names = new Set(String(value(r,'investors')).split(';').map(s=>s.trim()).filter(Boolean));
    for (const n of names) investors.set(n,(investors.get(n)||0)+1);
  }
  if (investors.size) {
    const sharks=el('div',null,'study-chart'), grid=el('div',null,'shark-grid');
    sharks.append(el('h3','Investors listed on deals'));
    for (const [index,[name,n]] of [...investors].sort((a,b)=>b[1]-a[1]).slice(0,8).entries()) {
      const card=el('div',null,'shark-card'), img=el('img');
      img.src='./art/'+['shark','fox','panda','finch'][index%4]+'.png';img.alt='';img.width=52;img.height=52;
      card.append(img,el('strong',name),el('small',fmt(n)+' deals'));grid.append(card);
    }
    sharks.append(grid,el('small','Names follow the archive. These counts show listed deal participation, not all guest appearances.'));
    panel.append(sharks);
  }
  const counts = new Map();
  for (const r of rows) {const k=String(value(r,'industry'));counts.set(k,(counts.get(k)||0)+1);}
  const ranking = [...counts].sort((a,b)=>b[1]-a[1]), chart=el('div',null,'study-chart');
  chart.append(el('h3','Pitches by category'));
  for (const [name,n] of ranking.slice(0,12)) {
    const row=el('div',null,'category-row'), track=el('div',null,'track'), fill=el('div',null,'fill');
    fill.style.width=(100*n/(ranking[0]?.[1]||1))+'%';track.append(fill);
    row.append(el('span',name),track,el('strong',fmt(n)));chart.append(row);
  }
  panel.append(chart);
  const list=el('div',null,'study-chart'); list.append(el('h3','Company comparison'));
  const sorted=[...rows].sort((a,b)=>studySort==='name' ? String(value(a,'name')).localeCompare(String(value(b,'name'))) : (Number(value(b,studySort))||0)-(Number(value(a,studySort))||0));
  const wrap=el('div',null,'table-wrap'), table=el('table'), head=el('tr');
  for (const h of ['Company','Season','Category','Outcome','Ask ₹ Cr','Deal ₹ Cr','Revenue ₹ Cr','Investors']) head.append(el('th',h));
  table.append(head);
  const pageCount=Math.max(1,Math.ceil(sorted.length/25));studyPage=Math.min(studyPage,pageCount-1);
  for (const r of sorted.slice(studyPage*25,(studyPage+1)*25)) {
    const tr=el('tr'), name=el('td'), url=String(value(r,'url'));
    if (/^https:\/\//i.test(url)) {const a=el('a',String(value(r,'name')));a.href=url;a.target='_blank';a.rel='noopener noreferrer';name.append(a);}
    else name.textContent=String(value(r,'name'));
    const detail = el('button','Details','remove');
    detail.onclick=()=>{
      const dialog=el('dialog'), close=el('button','Close','secondary');
      close.onclick=()=>dialog.close(); dialog.onclose=()=>dialog.remove();
      dialog.append(el('h2',String(value(r,'name'))),close);
      const dl=el('dl');
      for (const h of t.headers) {dl.append(el('dt',h),el('dd',String(value(r,h) === '' ? 'Not recorded' : value(r,h))));}
      dialog.append(dl);document.body.append(dialog);dialog.showModal();
    };
    name.append(el('br'),detail);tr.append(name);
    for (const h of ['season','industry','dealStatus','askAmountCr','dealAmountCr','yearlyRevenueCr','investors']) tr.append(el('td',String(value(r,h) === '' ? '—' : value(r,h))));
    table.append(tr);
  }
  wrap.append(table);list.append(wrap);
  const pager=el('div',null,'pager'), prev=el('button','Previous','secondary'), next=el('button','Next','secondary');
  prev.disabled=studyPage===0; next.disabled=studyPage>=pageCount-1;
  prev.onclick=()=>{studyPage--;renderStudy(d);}; next.onclick=()=>{studyPage++;renderStudy(d);};
  pager.append(prev,el('span',`Page ${studyPage+1} of ${pageCount}`),next);list.append(pager);panel.append(list);
}
function setupFilters(d) {
  $('filters').hidden = !d?.tables?.length;
  if (!d?.tables?.length) return;
  const old = $('filterTable').value;
  $('filterTable').replaceChildren(...d.tables.map((t,i)=>option(i,t.name)));
  if (d.tables[Number(old)]) $('filterTable').value = old;
  setupFilterColumns();
}
function setupFilterColumns() {
  const i = Number($('filterTable').value), t = current()?.tables?.[i]; if (!t) return;
  const f = filters.get(`${selected}:${i}`);
  const preferred = t.headers.findIndex(h=>/^(season|category|industry|year)$/i.test(h));
  $('filterColumn').replaceChildren(...t.headers.map((h,j)=>option(j,h)));
  $('filterColumn').value = String(f?.column ?? Math.max(0,preferred));
  setupFilterValues(f?.value);
}
function setupFilterValues(value) {
  const t = current()?.tables?.[Number($('filterTable').value)]; if (!t) return;
  const col = Number($('filterColumn').value);
  const values = [...new Set(t.rows.map(r=>String(r[col] ?? ''))) ].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  $('filterValue').replaceChildren(option('*','All values'),...values.slice(0,500).map(v=>option('v:'+v,v || '(blank)')));
  $('filterValue').value = value == null ? '*' : 'v:'+value;
}
$('filterTable').onchange = setupFilterColumns;
$('filterColumn').onchange = () => { filters.delete(`${selected}:${$('filterTable').value}`); setupFilterValues(); renderWidgets(); };
$('filterValue').onchange = () => {
  const key = `${selected}:${$('filterTable').value}`, value = $('filterValue').value;
  if (value === '*') filters.delete(key); else filters.set(key,{column:Number($('filterColumn').value),value:value.slice(2)});
  renderWidgets();
};
$('clearFilter').onclick = () => { filters.delete(`${selected}:${$('filterTable').value}`); setupFilterValues(); renderWidgets(); };
function showTable(t, parent) {
  const wrap = el('div',null,'table-wrap'), table = el('table'), head = el('thead'), hr = el('tr'), body = el('tbody');
  t.headers.forEach(h => hr.append(el('th',h))); head.append(hr);
  for (const row of t.rows.slice(0,200)) { const tr = el('tr'); t.headers.forEach((_,i) => tr.append(el('td',String(row[i] ?? '')))); body.append(tr); }
  table.append(head,body); wrap.append(table); parent.append(wrap);
  if (t.rows.length > 200) parent.append(el('small','Preview shows the first 200 rows.'));
}
function renderPreview(d) {
  const p = $('preview'); p.replaceChildren(); if (!d) return;
  for (const t of d.tables || []) {
    const card = el('details',null,'preview-card'); card.append(el('summary',`${t.name} · ${t.rows.length} rows`));
    card.addEventListener('toggle',()=>{if(card.open && card.children.length===1) showTable(t,card);}); p.append(card);
  }
  for (const s of d.sections || []) { const card = el('details',null,'preview-card'); card.append(el('summary',s.title),el('pre',s.text || 'No text extracted.')); p.append(card); }
}
function renderWidgets() {
  charts.forEach(c => c.destroy()); charts = []; $('widgets').replaceChildren();
  const doc = current();
  if (doc?.sections?.length && !doc.tables?.length) {
    const card=el('article',null,'widget'), sections=doc.sections;
    const words=s=>String(s.text || '').trim().split(/\s+/).filter(Boolean).length;
    card.append(el('h3','Document overview'),el('div',fmt(sections.reduce((a,s)=>a+words(s),0)),'big'),el('small','Extracted words'));
    const chart=el('article',null,'widget');chart.append(el('h3','Text by section'));
    const max=Math.max(1,...sections.map(words));
    for (const s of sections.slice(0,40)) {
      const row=el('div',null,'category-row'),track=el('div',null,'track'),fill=el('div',null,'fill');
      fill.style.width=(100*words(s)/max)+'%';track.append(fill);row.append(el('span',s.title),track,el('strong',fmt(words(s))));chart.append(row);
    }
    $('widgets').append(card,chart);
  }
  for (const [index,w] of widgets.entries()) {
    if (w.doc !== selected) continue;
    const d = docs.find(x => x.id === w.doc), source = d?.tables?.[w.table];
    if (studyTable(d) && !w.manual) continue;
    const filter = filters.get(`${w.doc}:${w.table}`);
    let t = source && filter ? {...source, rows:source.rows.filter(r=>String(r[filter.column] ?? '') === filter.value)} : source;
    if (t && studyTable(d) && w.table===0) t={...t,rows:studyRows(t).map(r=>r.map((v,i)=>studyValue(t,r,t.headers[i])))};
    const card = el('article',null,'widget'), head = el('div',null,'widget-head');
    head.append(el('h3',w.label || 'Widget'));
    const remove = el('button','Remove','remove'); remove.onclick = () => { widgets.splice(index,1); save(); renderWidgets(); }; head.append(remove); card.append(head);
    $('widgets').append(card);
    if (!t) { card.append(el('p','Source document is unavailable.')); continue; }
    if (w.type === 'table') { showTable(t,card); continue; }
    const metric = t.metrics.find(m => m.column === w.measure);
    if (!metric) { card.append(el('p','Measure is unavailable.')); continue; }
    if (w.type === 'metric') {
      const values = t.rows.map(r=>r[w.measure]).filter(v=>v != null && v !== '' && Number.isFinite(Number(v))).map(Number);
      card.append(el('div',fmt(values.reduce((a,b)=>a+b,0)),'big'),el('small',`Sum of ${values.length} numeric values`)); continue;
    }
    const grouped = new Map();
    for (const row of t.rows) {
      const value = row[w.measure]; if (value == null || value === '' || !Number.isFinite(Number(value))) continue;
      const key = w.group < 0 ? String(grouped.size + 1) : String(row[w.group] ?? 'Unspecified');
      grouped.set(key,(grouped.get(key) || 0)+Number(value));
    }
    const entries = [...grouped].slice(0,50), box = el('div',null,'chart-box'), canvas = el('canvas');
    canvas.setAttribute('aria-label',w.label); canvas.setAttribute('role','img'); box.append(canvas); card.append(box);
    card.append(el('small','Grouped sums · first 50 groups'));
    charts.push(new Chart(canvas,{type:w.type,data:{labels:entries.map(x=>x[0]),datasets:[{label:metric.label,data:entries.map(x=>x[1]),backgroundColor:'#6177e6aa',borderColor:'#385cdb',borderWidth:2,borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}}));
  }
}
let availableTables = [];
function setupControls() {
  const d = current(); availableTables = (d?.tables || []).map((t,i)=>({t,i,doc:d.id}));
  if (!availableTables.length) { toast('Select a spreadsheet or CSV with data first.'); return; }
  $('table').replaceChildren(...availableTables.map(x=>option(x.i,x.t.name))); updateMeasures(); $('controls').hidden = false;
}
function updateMeasures() {
  const t = availableTables[Number($('table').value)]?.t; if (!t) return;
  $('measure').replaceChildren(...t.metrics.map(m=>option(m.column,m.label)));
  $('group').replaceChildren(option(-1,'Row number'),...t.headers.map((h,i)=>option(i,h)));
}
$('table').onchange = updateMeasures;
$('addWidget').onclick = setupControls;
$('cancel').onclick = () => $('controls').hidden = true;
$('confirm').onclick = () => {
  const type = $('type').value, t = availableTables[Number($('table').value)];
  if (!t || (type !== 'table' && !$('measure').value && $('measure').value !== '0')) return toast('Choose a numeric measure.');
  const measure = Number($('measure').value), label = type === 'table' ? t.t.name : t.t.metrics.find(m=>m.column===measure)?.label;
  widgets.push({doc:t.doc,table:t.i,measure,group:Number($('group').value),type,label,manual:true}); save(); $('controls').hidden = true; renderWidgets();
};
$('document').onchange = () => selectWorkspace($('document').value);
async function upload(files) {
  const batch=Array.from(files);let completed=0;
  for (const file of batch) {
    $('live').textContent=`Importing ${completed+1}/${batch.length}`;
    const form = new FormData(); form.append('file',file);
    try {
      const res = await apiFetch('/api/documents',{method:'POST',body:form}); const data = await res.json();
      if (!res.ok) throw Error(data.error || 'Upload failed');
      selected = data.id;
    } catch (err) { toast(file.name + ' · ' + err.message); }
    completed++;
  }
  await refresh();if(window.FINCH_API)describeStorage();$('live').textContent=window.FINCH_API?'Private workspace':'Live connection';
}
window.addEventListener('finch-import-progress',e=>{$('live').textContent=`Importing · ${e.detail}%`;});
$('files').onchange = async e => {const files=Array.from(e.target.files);e.target.value='';await upload(files);};
document.querySelector('label[for="files"]').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('files').click();}};
for (const event of ['dragenter','dragover']) $('drop').addEventListener(event,e=>{e.preventDefault();$('drop').classList.add('over');});
for (const event of ['dragleave','drop']) $('drop').addEventListener(event,e=>{e.preventDefault();$('drop').classList.remove('over');});
$('drop').ondrop = e => upload(e.dataTransfer.files);
let dragDepth=0;
window.addEventListener('dragenter',e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();dragDepth++;document.body.classList.add('file-drag');});
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
window.addEventListener('dragleave',e=>{if(!e.dataTransfer?.types.includes('Files'))return;if(--dragDepth<=0){dragDepth=0;document.body.classList.remove('file-drag');}});
window.addEventListener('drop',e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();dragDepth=0;document.body.classList.remove('file-drag');if(e.target!==$('drop')&&!$('drop').contains(e.target))upload(e.dataTransfer.files);});
$('emptyUpload').onclick=()=>$('files').click();
$('exportPdf').onclick=()=>{const d=current();if(d)exportAction('downloadDashboard',$(d.source==='Archive snapshot'?'overview':'universal'),d.name).catch(e=>toast(e.message||'PDF export failed.'));};
for (const link of document.querySelectorAll('.nav-link')) link.onclick = async e => {
  if(link.hash==='#dealFloor'){
    e.preventDefault();if(!archive){archive=await archiveDocument();if(archive)docs.push(archive);}
    if(!archive){toast('Archive unavailable.');return;}await selectWorkspace(archive.id);$('overview').scrollIntoView();
  }
  if(link.hash==='#overview'){
    e.preventDefault();if(current()?.source==='Archive snapshot'){const latest=docs.find(d=>d.source!=='Archive snapshot');if(latest)await selectWorkspace(latest.id);else{selected='';render();}}$('universal').scrollIntoView();
  }
  if(link.hash==='#widgetArea'&&!current()){e.preventDefault();toast('Import a dataset to create widgets.');$('universal').scrollIntoView();return;}
  if (link.hash === '#study' && $('study').hidden) { e.preventDefault(); toast('Select a Shark Tank study file to open the deal floor.'); $('library').scrollIntoView(); return; }
  document.querySelectorAll('.nav-link').forEach(a=>a.classList.toggle('active',a===link));
};
if (window.FINCH_API) {
  setupUpdates();
  $('live').textContent = 'Private workspace';
  $('privacyNote').textContent = 'Browser workspace · Documents are processed and stored on this device. Browser storage can be cleared by your browser.';
  window.FINCH_API.events.addEventListener('update',()=>refresh().catch(e=>toast(e.message)));
  if (window.FINCH_API.watchFolder) {
    const button=$('watchFolder'); button.hidden=false;
    button.onclick=async()=>{
      try {
        const active=await window.FINCH_API.watchFolder();
        button.textContent=active ? 'Stop watching' : 'Watch folder';
        toast(active ? 'Folder watching is active while this tab stays open.' : 'Folder watching stopped.');
      } catch(e) { if(e.name!=='AbortError') toast(e.message); }
    };
  }
} else {
  const events = new EventSource('/api/events');
  events.onopen = () => $('live').textContent = 'Live connection';
  events.onerror = () => $('live').textContent = 'Reconnecting';
  events.addEventListener('update',()=>refresh().catch(e=>toast(e.message)));
}
refresh().catch(e=>toast(e.message));
