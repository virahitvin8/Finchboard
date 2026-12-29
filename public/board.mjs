const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const opt=(value,label)=>{const n=el('option',label);n.value=value;return n;};
const number=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
const format=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,notation:Math.abs(n)>=100000?'compact':'standard'}).format(n);
const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const label=s=>String(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/\bcr\b/gi,'Cr').replace(/^./,c=>c.toUpperCase());
const palette=['#7661d5','#24a991','#ef8b63','#5194d9','#dc6b9b','#d0a13a','#5f75c6'];
let state={doc:'',table:0,period:'*',category:'*',measure:null,page:0,query:'',investor:''}, trend;

let archivePromise;
export function archiveDocument(){
  if(!archivePromise) archivePromise=fetch('./data/shark-tank-s1-s5.json').then(r=>{
    if(!r.ok)throw Error('Archive unavailable');return r.json();
  }).then(({headers,rows})=>{
    const metrics=headers.flatMap((label,column)=>{
      const nums=rows.map(r=>r[column]).filter(v=>typeof v==='number'&&Number.isFinite(v));
      return nums.length?[{label,column,count:nums.length,sum:nums.reduce((a,b)=>a+b,0),min:Math.min(...nums),max:Math.max(...nums)}]:[];
    });
    return {id:'shark-archive-s1-s5',name:'Shark Tank India · Seasons 1–5',source:'Archive snapshot',updatedAt:'2026-12-29T00:00:00Z',tables:[{name:'Pitch archive',headers,rows,metrics}],sections:[],warnings:['Independent archive snapshot. Figures are reported at pitch time and have not been audited. Current profit and valuation are not available.']};
  }).catch(e=>{console.warn(e);return null;});
  return archivePromise;
}

export function demoDocument(){
  const companies=[
    ['Sora Harvest','Food',31,5,2.1],['Lumen Grid','Climate',26,4,3.2],
    ['Kite Ledger','Finance',38,8,4.1],['Mori Health','Health',22,3,2.7],
    ['Orbit Forge','Technology',34,6,3.5],['Cedar Pantry','Food',19,2,1.6],
    ['Nova Clinic','Health',28,5,2.9],['Pixel Harbor','Technology',24,-2,3.1],
    ['Terra Loop','Climate',18,-1,2.2],['Mint Circuit','Finance',21,3,2.4]
  ];
  const headers=['season','company','category','revenueCr','profitCr','fundingCr','valuationCr','investor'];
  const rows=[];
  for(let p=1;p<=5;p++)for(let i=0;i<companies.length;i++){
    const [name,category,base,profit,fund]=companies[i],factor=1+(p-1)*(.09+(i%4)*.025);
    const round=n=>Math.round(n*100)/100;
    rows.push([p,name,category,round(base*factor),round(profit*factor+(p-1)*.35),round(fund*(.8+p*.08)),round(base*factor*(3+i*.2)),['Cedar Capital','Atlas Ventures','Horizon Fund'][i%3]]);
  }
  const metrics=headers.flatMap((h,i)=>{
    const vals=rows.map(r=>number(r[i])).filter(v=>v!=null);
    return vals.length?[{column:i,label:h,count:vals.length,sum:vals.reduce((a,b)=>a+b,0),min:Math.min(...vals),max:Math.max(...vals)}]:[];
  });
  return {id:'finch-demo-v2',name:'Venture signals · illustrative demo',source:'Illustrative demo',updatedAt:'2000-01-01T00:00:00.000Z',tables:[{name:'Venture signals',headers,rows,metrics}],sections:[],warnings:[]};
}
function column(headers,patterns){return headers.findIndex(h=>patterns.includes(normalize(h)));}
function shape(t){
  const h=t.headers;
  const period=column(h,['season','period','year','quarter','date']);
  const category=column(h,['category','industry','sector','segment','type']);
  const name=column(h,['company','name','companyname','startup','business','product']);
  const preferred=['revenuecr','yearlyrevenuecr','revenue','sales','salescr','profitcr','profit','netprofit','fundingcr','funding','dealamountcr','valuationcr','askvaluationcr'];
  const metrics=t.metrics.filter(m=>m.column!==period&&!/^(id|episode|foundedyear|year|season|period|.*pct|.*percent)$/.test(normalize(h[m.column])));
  metrics.sort((a,b)=>{
    const rank=m=>{const i=preferred.indexOf(normalize(h[m.column]));return i<0?999:i;};
    return rank(a)-rank(b);
  });
  return {period,category,name,metrics,status:column(h,['dealstatus'])};
}
function cell(t,s,row,i){
  if(i<0)return null;
  if(s.status>=0 && /^deal(amount|equity|valuation)/i.test(t.headers[i]) && row[s.status]!=='Deal')return null;
  return row[i]??null;
}
function value(t,s,r,i){return number(cell(t,s,r,i));}
function display(t,i,n){
  if(n==null)return '—';
  const h=normalize(t.headers[i]||'');
  return (h.endsWith('cr')?'₹':'')+format(n)+(h.endsWith('cr')?' Cr':'');
}
function sum(t,s,rows,i){
  if(i==null||i<0)return null;
  const nums=rows.map(r=>value(t,s,r,i)).filter(n=>n!=null);
  return nums.length?nums.reduce((a,b)=>a+b,0):null;
}
function unique(t,s,rows,i){
  if(i<0)return [];
  return [...new Set(rows.map(r=>String(cell(t,s,r,i)??'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}
function matching(t,s,rows,key,v){return v==='*'||key<0?rows:rows.filter(r=>String(cell(t,s,r,key)??'')===v);}
function options(node,entries,selected){
  node.replaceChildren(...entries.map(([v,l])=>opt(v,l)));
  node.value=String(selected);
}
function investorBadge(i){
  const colors=[['#a99af1','#6153ae'],['#75cabc','#277f82'],['#f3a28c','#ba5c70'],['#91b8f1','#456caf'],['#eac477','#a57937']];
  const [light,dark]=colors[i%colors.length],badge=el('span',null,'investor-badge');
  const accessory=[`<path d="M15 17q12-9 25 0l-3 5H17z" fill="#f7c96e"/>`,`<path d="M17 28h8m3 0h8m-11 0h3" stroke="#493b72" stroke-width="2"/>`,`<path d="m20 36 7 4 7-4-2 8h-10z" fill="#fff0cd"/>`][i%3];
  badge.innerHTML=`<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="27" fill="${light}"/><path d="M7 39q12-4 20 0t22 0v9H7z" fill="${dark}" opacity=".35"/><path d="M13 32q-4-9 4-15 12-9 23 2 6 6 4 15-4 10-17 10-10 0-14-12z" fill="${dark}"/><path d="M20 38q10 4 22-4-3 10-15 10z" fill="${light}"/><path d="m14 31-8-5 3 8-3 6 9-4m10-18 3-9 7 9" fill="${dark}"/><circle cx="36" cy="27" r="3" fill="#fff"/><circle cx="37" cy="27" r="1.6" fill="#342553"/><path d="M33 35q4 2 7-1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>${accessory}</svg>`;
  return badge;
}
function investorNames(r,index){return String(r[index]||'').split(';').map(n=>n.trim()).filter(Boolean);}
function showDetail(t,s,r){
  const dialog=el('dialog'),close=el('button','Close','secondary');
  close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
  dialog.append(el('h2',String(cell(t,s,r,s.name)??'Record details')),close);
  const dl=el('dl');
  t.headers.forEach((h,i)=>{
    const v=String(cell(t,s,r,i)??'Not recorded'),dd=el('dd');
    if(/^https:\/\//i.test(v)){const a=el('a','Open source ↗');a.href=v;a.target='_blank';a.rel='noopener noreferrer';dd.append(a);}else dd.textContent=v;
    dl.append(el('dt',label(h)),dd);
  });
  dialog.append(dl);
  if(t.name==='Pitch archive')addTracker(dialog,String(cell(t,s,r,s.name)),String(r[0]));
  document.body.append(dialog);dialog.showModal();
}
function addTracker(dialog,name,season){
  const key='finch-followup:'+encodeURIComponent(name+':'+season),section=el('section',null,'followup');
  let entries=[];try{entries=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
  const list=el('div'),form=el('form'),toggle=el('button','Add dated update','secondary');toggle.type='button';
  section.append(el('h3','Post-show tracker'),el('p','Research notes stay in this browser. Add a dated source for each update.'),list,toggle,form);
  const draw=()=>{list.replaceChildren();if(!entries.length)list.append(el('small','No follow-up evidence recorded.'));
    for(const e of entries){const row=el('article',null,'followup-entry'),a=el('a','Evidence ↗');a.href=e.url;a.target='_blank';a.rel='noopener noreferrer';
      row.append(el('strong',e.date+' · '+e.status),el('p',`Revenue ${e.revenue||'—'} · Profit ${e.profit||'—'} · Valuation ${e.valuation||'—'} (₹ Cr)`),a);if(e.notes)row.append(el('p',e.notes));list.append(row);}};
  const field=(title,type,required=false)=>{const label=el('label',title),input=el('input');input.type=type;input.required=required;if(type==='number')input.step='any';label.append(input);form.append(label);return input;};
  const date=field('Evidence date','date',true),url=field('Source URL','url',true),revenue=field('Revenue ₹ Cr','number'),profit=field('Profit ₹ Cr','number'),valuation=field('Valuation ₹ Cr','number');
  const statusLabel=el('label','Status'),status=el('select');for(const v of ['Operating','Expansion','Funding','Acquired','Shutdown','Unknown'])status.append(opt(v,v));statusLabel.append(status);form.append(statusLabel);
  const notes=field('Notes','text'),save=el('button','Save update');save.type='submit';form.append(save);form.hidden=true;
  toggle.onclick=()=>{form.hidden=!form.hidden;};
  form.onsubmit=e=>{e.preventDefault();if(!/^https?:\/\//i.test(url.value))return;
    entries.unshift({date:date.value,url:url.value,revenue:revenue.value,profit:profit.value,valuation:valuation.value,status:status.value,notes:notes.value});
    localStorage.setItem(key,JSON.stringify(entries));form.reset();form.hidden=true;draw();};
  draw();dialog.append(section);
}
export function renderBoard(docs,selected,onSelect){
  const doc=docs.find(d=>d.id===selected);
  const sources=docs.filter(d=>d.tables?.length);
  options($('boardSource'),sources.map(d=>[d.id,d.name]),selected);
  $('boardSource').onchange=()=>onSelect($('boardSource').value);
  if(state.doc!==selected){state={doc:selected,table:0,period:'*',category:'*',measure:null,page:0,query:'',investor:''};$('boardSearch').value='';}
  $('boardSheetLabel').hidden=(doc?.tables?.length||0)<2;
  options($('boardSheet'),(doc?.tables||[]).map((t,i)=>[i,t.name]),state.table);
  $('boardSheet').onchange=()=>{
    state.table=Number($('boardSheet').value);state.period='*';state.category='*';state.measure=null;state.page=0;state.investor='';
    renderBoard(docs,selected,onSelect);
  };
  const t=doc?.tables?.[state.table];
  if(!t){
    $('boardNotice').textContent='Select a spreadsheet or load the illustrative demo to explore a board.';
    $('boardKpis').replaceChildren();$('categoryBars').replaceChildren();$('boardTable').replaceChildren();$('boardPager').replaceChildren();
    if(trend){trend.destroy();trend=null;}return;
  }
  const archive=doc.source==='Archive snapshot';
  const s=shape(t), periods=unique(t,s,t.rows,s.period), cats=unique(t,s,t.rows,s.category);
  if(!periods.includes(state.period))state.period='*';
  if(!cats.includes(state.category))state.category='*';
  if(!(archive&&state.measure===-1)&&!s.metrics.some(m=>m.column===state.measure))state.measure=archive?-1:s.metrics[0]?.column??null;
  options($('boardPeriod'),[['*','All periods'],...periods.map(p=>[p,s.period>=0&&normalize(t.headers[s.period])==='season'?'Season '+p:p])],state.period);
  options($('boardCategory'),[['*','All categories'],...cats.map(c=>[c,c])],state.category);
  options($('boardMeasure'),[...(archive?[[-1,'Pitch count']]:[]),...s.metrics.map(m=>[m.column,label(m.label)])],state.measure);
  $('boardPeriod').disabled=s.period<0;$('boardCategory').disabled=s.category<0;$('boardMeasure').disabled=!s.metrics.length;
  $('boardPeriod').onchange=()=>{state.period=$('boardPeriod').value;state.page=0;renderBoard(docs,selected,onSelect);};
  $('boardCategory').onchange=()=>{state.category=$('boardCategory').value;state.page=0;renderBoard(docs,selected,onSelect);};
  $('boardMeasure').onchange=()=>{state.measure=Number($('boardMeasure').value);state.page=0;renderBoard(docs,selected,onSelect);};
  $('boardReset').onclick=()=>{state.period='*';state.category='*';state.investor='';state.page=0;state.query='';$('boardSearch').value='';renderBoard(docs,selected,onSelect);};
  const investorCol=column(t.headers,['investors']);
  const base=matching(t,s,matching(t,s,t.rows,s.period,state.period),s.category,state.category);
  const investorCounts=new Map();
  if(archive)for(const r of base)if(r[s.status]==='Deal')for(const n of new Set(investorNames(r,investorCol)))investorCounts.set(n,(investorCounts.get(n)||0)+1);
  if(!investorCounts.has(state.investor))state.investor='';
  const rows=state.investor?base.filter(r=>r[s.status]==='Deal'&&investorNames(r,investorCol).includes(state.investor)):base;
  $('investorPanel').hidden=!archive;
  const strip=$('investorStrip');strip.replaceChildren();
  $('clearInvestor').hidden=!state.investor;
  $('clearInvestor').onclick=()=>{state.investor='';state.page=0;renderBoard(docs,selected,onSelect);};
  [...investorCounts].sort((a,b)=>b[1]-a[1]).forEach(([name,count],i)=>{
    const b=el('button',null,'investor-item');b.type='button';b.setAttribute('aria-pressed',String(state.investor===name));
    b.append(investorBadge(i),el('strong',name),el('small',count+' listed deals'));b.onclick=()=>{state.investor=state.investor===name?'':name;state.page=0;renderBoard(docs,selected,onSelect);};strip.append(b);
  });
  const notice=archive?'Independent archive · Pitch-time figures, unaudited. Current valuation and profit are not recorded. Open a record for its source.':doc.source==='Illustrative demo'?'Illustrative demo · Fictional companies and figures. Add a file to analyze your own data.':
    'Source · '+doc.name+' / '+t.name+' · Totals use recorded values only.';
  $('boardNotice').textContent=notice;
  if(archive){const a=el('a','View archive ↗');a.href='https://sharktankindia.com/';a.target='_blank';a.rel='noopener noreferrer';$('boardNotice').append(' · ',a);}
  const kpis=$('boardKpis');kpis.replaceChildren();
  const icons=['▦','↗','◉','◇'], measures=s.metrics.slice(0,3);
  const deals=archive?rows.filter(r=>r[s.status]==='Deal'):[];
  const dealAmount=column(t.headers,['dealamountcr']);
  const items=archive?[['Pitches',format(rows.length),'Matching archive records'],['On-show deals',format(deals.length),'Reported offers accepted'],['Deal rate',rows.length?format(100*deals.length/rows.length)+'%':'—','Deals / pitches'],['Reported deal amount',display(t,dealAmount,sum(t,s,deals,dealAmount)),'On-show amounts only']]:[['Records',format(rows.length),'Matching rows'],...measures.map(m=>{
    const n=sum(t,s,rows,m.column), count=rows.filter(r=>value(t,s,r,m.column)!=null).length;
    return [label(m.label),display(t,m.column,n),count+' recorded values'];
  })];
  items.forEach(([title,v,sub],i)=>{
    const card=el('article',null,'kpi-card kpi-'+i),icon=el('span',icons[i],'kpi-icon');
    card.append(icon,el('span',title,'kpi-title'),el('strong',v,'kpi-value'),el('small',sub,'kpi-sub'));kpis.append(card);
  });
  const bars=$('categoryBars');bars.replaceChildren();
  const investorMatch=r=>!state.investor||(r[s.status]==='Deal'&&investorNames(r,investorCol).includes(state.investor));
  const basis=matching(t,s,t.rows,s.period,state.period).filter(investorMatch);
  const ranking=cats.map(c=>{
    const rs=matching(t,s,basis,s.category,c);
    return [c,state.measure==null||state.measure===-1?rs.length:sum(t,s,rs,state.measure),rs.length];
  }).filter(x=>x[1]!=null).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  const max=Math.max(1,...ranking.map(x=>Math.abs(x[1])));
  if(!ranking.length)bars.append(el('p','No category values available.','empty-note'));
  for(const [i,[c,n]] of ranking.entries()){
    const b=el('button',null,'bar-item'+(state.category===c?' chosen':''));
    b.type='button';b.setAttribute('aria-pressed',String(state.category===c));
    const top=el('span',null,'bar-label');top.append(el('span',c),el('strong',state.measure==null||state.measure===-1?format(n):display(t,state.measure,n)));
    const track=el('span',null,'bar-track'),fill=el('span',null,'bar-fill');fill.style.width=(Math.abs(n)/max*100)+'%';fill.style.background=palette[i%palette.length];track.append(fill);
    b.append(top,track);b.onclick=()=>{state.category=state.category===c?'*':c;state.page=0;renderBoard(docs,selected,onSelect);};bars.append(b);
  }
  if(trend){trend.destroy();trend=null;}
  const trendRows=matching(t,s,t.rows,s.category,state.category).filter(investorMatch);
  $('trendCaption').textContent=s.period<0?'No period column found in this table.':(state.measure==null||state.measure===-1?'Record count':label(t.headers[state.measure]))+' across periods · '+(state.category==='*'?'All categories':state.category);
  const vals=periods.map(p=>{const rs=matching(t,s,trendRows,s.period,p);return state.measure==null||state.measure===-1?rs.length:sum(t,s,rs,state.measure);});
  const canvas=$('boardTrend');canvas.hidden=!periods.length;
  if(periods.length && typeof Chart!=='undefined'){
    const ctx=canvas.getContext('2d'),gradient=ctx.createLinearGradient(0,0,0,240);gradient.addColorStop(0,'#7764d84d');gradient.addColorStop(1,'#7764d802');
    trend=new Chart(canvas,{type:'line',data:{labels:periods.map(p=>normalize(t.headers[s.period])==='season'?'S'+p:p),datasets:[{data:vals,label:state.measure==null||state.measure===-1?'Records':label(t.headers[state.measure]),fill:true,backgroundColor:gradient,borderColor:'#7661d5',borderWidth:3,tension:.35,pointRadius:periods.map(p=>p===state.period?6:3),pointBackgroundColor:'#7661d5',pointBorderColor:'#fff',pointBorderWidth:2}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:{color:'#62677e'}},y:{beginAtZero:true,grid:{color:'#e8e8f3'},ticks:{color:'#62677e',maxTicksLimit:5}}},
      onClick:(_e,points)=>{if(points.length){state.period=periods[points[0].index];state.page=0;renderBoard(docs,selected,onSelect);}}}});
  }
  function drawTable(){
    const table=$('boardTable'),pager=$('boardPager');table.replaceChildren();pager.replaceChildren();
    const cols=archive?[s.name,s.category,s.period,s.status,column(t.headers,['askamountcr']),dealAmount]:[...new Set([s.name,s.category,s.period,state.measure].filter(i=>i!=null&&i>=0))];
    const filtered=rows.filter(r=>!state.query||r.some(v=>String(v??'').toLowerCase().includes(state.query.toLowerCase())));
    if(state.measure!=null&&state.measure>=0)filtered.sort((a,b)=>(value(t,s,b,state.measure)??-Infinity)-(value(t,s,a,state.measure)??-Infinity));
    const head=el('thead'),hr=el('tr');for(const i of cols)hr.append(el('th',label(t.headers[i])));hr.append(el('th',''));head.append(hr);table.append(head);
    const body=el('tbody'),pages=Math.max(1,Math.ceil(filtered.length/8));state.page=Math.min(state.page,pages-1);
    for(const r of filtered.slice(state.page*8,(state.page+1)*8)){
      const tr=el('tr');for(const i of cols)tr.append(el('td',i===state.measure?display(t,i,value(t,s,r,i)):String(cell(t,s,r,i)??'—')));
      const td=el('td'),b=el('button','Details','table-action');b.onclick=()=>showDetail(t,s,r);td.append(b);tr.append(td);body.append(tr);table.append(body);
    }
    if(!filtered.length){const tr=el('tr'),td=el('td','No matching records.');td.colSpan=cols.length+1;tr.append(td);body.append(tr);table.append(body);}
    const prev=el('button','Previous','secondary'),next=el('button','Next','secondary');prev.disabled=state.page===0;next.disabled=state.page>=pages-1;
    prev.onclick=()=>{state.page--;drawTable();};next.onclick=()=>{state.page++;drawTable();};
    pager.append(prev,el('span',`Page ${state.page+1} of ${pages} · ${format(filtered.length)} records`),next);
  }
  $('boardSearch').oninput=()=>{state.query=$('boardSearch').value;state.page=0;drawTable();};
  drawTable();
}
