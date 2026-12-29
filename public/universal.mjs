import {profile,aggregate,grouped,histogram,makeTable,numeric,pretty,csvText,periodCompare,derivedRatios} from './data-engine.mjs';
import {exportAction} from './downloads.mjs';

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const fmt=n=>n==null?'—':new Intl.NumberFormat(undefined,{maximumFractionDigits:2,notation:Math.abs(n)>=1000000?'compact':'standard'}).format(n);
const opt=(v,l)=>{const n=el('option',l);n.value=String(v);return n;};
const select=(id,entries,value,change)=>{const s=el('select');s.id=id;s.append(...entries.map(([v,l])=>opt(v,l)));s.value=String(value);s.onchange=()=>change(s.value);return s;};
const field=(title,control)=>{const l=el('label',title);l.append(control);return l;};
const button=(text,action,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b;};
const states=new Map(),profiles=new WeakMap(),autoSeen=new Set();let charts=[],aiWorker,aiQueue=Promise.resolve();
const getProfile=(t,config)=>{let c=profiles.get(t);if(!c){c=profile(t);profiles.set(t,c);}return c.map(p=>({...p,...(config?.[p.index]||{})}));};
function destroyCharts(){for(const c of charts)c.destroy();charts=[];}
export {destroyCharts as clearUniversalCharts};
function chart(parent,labels,values,type,onPick){
  const wrap=el('div',null,'universal-chart'),canvas=el('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',type+' chart');wrap.append(canvas);parent.append(wrap);
  if(typeof Chart==='undefined')return;
  charts.push(new Chart(canvas,{type,data:{labels,datasets:[{data:values,label:'Value',backgroundColor:type==='line'?'#7661d52b':'#8875deaa',borderColor:'#7058ca',borderWidth:type==='line'?3:1,borderRadius:5,fill:type==='line',tension:.25}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true},x:{ticks:{maxRotation:30,autoSkip:true}}},onClick:(_e,points)=>{if(onPick&&points.length)onPick(labels[points[0].index]);}}}));
}
function panel(title,sub){const p=el('article',null,'panel');p.append(el('p',sub,'eyebrow'),el('h2',title));return p;}
function modal(title){const d=el('dialog'),head=el('div',null,'dialog-head');head.append(el('h2',title),button('Close',()=>d.close()));d.append(head);d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;}
function exportTable(t){const url=URL.createObjectURL(new Blob([csvText(t)],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download=t.name.replace(/[^\w -]/g,'_')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function aiSuggest(headers){
  const run=()=>new Promise((resolve,reject)=>{
  if(!aiWorker)aiWorker=new Worker(new URL('./ai-worker.js',document.baseURI),{type:'module'});
    const onMessage=({data})=>{if(data.status)return;cleanup();data.error?reject(Error(data.error)):resolve(data.suggestions);};
    const onError=e=>{cleanup();aiWorker.terminate();aiWorker=null;reject(Error(e.message||'Local AI failed.'));};
    function cleanup(){aiWorker.removeEventListener('message',onMessage);aiWorker.removeEventListener('error',onError);}
    aiWorker.addEventListener('message',onMessage);aiWorker.addEventListener('error',onError);aiWorker.postMessage({headers});
  });
  const result=aiQueue.then(run);aiQueue=result.catch(()=>{});return result;
}
function inspect(doc,tableIndex,p,save,redraw){
  const d=modal('Column settings'),form=el('form',null,'schema-form'),controls=[];
  d.append(el('p','Review detected roles and choose how each numeric column is aggregated.'),form);
  for(const col of p){const row=el('div',null,'schema-row');
    const role=select('', ['time','category','measure','identifier','text'].map(x=>[x,pretty(x)]),col.role,()=>{});
    const agg=select('', ['sum','mean','min','max','count'].map(x=>[x,pretty(x)]),col.aggregation,()=>{});
    row.append(el('strong',col.name),field('Role',role),field('Aggregation',agg));form.append(row);controls.push({role,agg});
  }
  const submit=el('button','Apply column settings');submit.type='submit';form.append(submit);
  form.onsubmit=async e=>{e.preventDefault();const config=controls.map(c=>({role:c.role.value,aggregation:c.agg.value}));
    try{await save({...doc,analysisConfig:{...doc.analysisConfig,[tableIndex]:config}});d.close();redraw();}catch(err){alert(err.message);}};
}
async function aiInspect(doc,tableIndex,p,save,redraw){
  const d=modal('On-device AI suggestions');const status=el('p','Downloading or loading the open model. Only column names are analyzed.');d.append(status);
  try{
    const suggestions=await aiSuggest(p.map(c=>c.name));status.textContent='Review semantic suggestions before applying them.';
    const form=el('form',null,'schema-form');d.append(form);const changes=p.map(c=>({role:c.role,aggregation:c.aggregation}));
    suggestions.forEach((s,i)=>{const c=p[i];if(s.score<.35)return;
      let role=s.kind==='rate'||s.kind==='amount'?(c.numericCount?'measure':c.role):s.kind;
      if(role==='category'&&c.distinct>Math.max(100,Math.sqrt(doc.tables[tableIndex].rows.length)*2))role=c.role;
      if(role==='time'&&c.numericCount&&c.distinct>100)role=c.role;
      const agg=s.kind==='rate'?'mean':s.kind==='amount'?'sum':c.aggregation;
      const row=el('label',null,'suggestion-row'),check=el('input');check.type='checkbox';check.checked=role!==c.role||agg!==c.aggregation;
      row.append(check,el('span',`${c.name} · ${pretty(role)}${role==='measure'?' / '+agg:''} · ${Math.round(s.score*100)}% similarity`));form.append(row);
      if(check.checked)changes[i]={role,aggregation:agg};check.onchange=()=>{changes[i]=check.checked?{role,aggregation:agg}:{role:c.role,aggregation:c.aggregation};};
    });
    const auto=el('input');auto.type='checkbox';auto.checked=localStorage.getItem('finch-ai-enabled')==='yes';
    const autoLabel=el('label',null,'suggestion-row');autoLabel.append(auto,el('span','Automatically analyze new datasets with this local model'));form.append(autoLabel);
    const apply=el('button','Apply selected suggestions');apply.type='submit';form.append(apply);
    form.onsubmit=async e=>{e.preventDefault();try{await save({...doc,analysisConfig:{...doc.analysisConfig,[tableIndex]:changes}});localStorage.setItem('finch-ai-enabled',auto.checked?'yes':'no');d.close();redraw();}catch(err){status.textContent=err.message;}};
  }catch(e){status.textContent='Local AI unavailable · '+e.message+' . Statistical analysis remains available.';}
}
function editRow(doc,ti,index,p,save,redraw){
  const t=doc.tables[ti],old=t.rows[index]||[],d=modal(index<0?'Add row':'Edit row'),form=el('form',null,'schema-form'),inputs=[];d.append(form);
  for(const c of p){const input=el('input');input.value=old[c.index]??'';form.append(field(c.name,input));inputs.push(input);}
  const actions=el('div',null,'dialog-actions'),submit=el('button','Save row');submit.type='submit';actions.append(submit);
  async function commit(rows){const tables=[...doc.tables];tables[ti]=makeTable(t.name,t.headers,rows);await save({...doc,tables});d.close();redraw();}
  if(index>=0)actions.append(button('Delete row',async()=>{if(!confirm('Delete this row from the workspace?'))return;const rows=t.rows.slice();rows.splice(index,1);try{await commit(rows);}catch(e){alert(e.message);}}));
  form.append(actions);form.onsubmit=async e=>{e.preventDefault();const row=inputs.map((input,i)=>{const s=input.value;if(!s)return null;return p[i].role==='measure'?(numeric(s)??s):s;});
    const rows=t.rows.slice();if(index<0)rows.push(row);else rows[index]=row;try{await commit(rows);}catch(err){alert(err.message);}};
}
function documentSections(doc,body,save,redraw){
  const sections=doc.sections||[];if(!sections.length)return;
  const p=panel('Document text','EDITABLE EXTRACT');
  const actions=el('div',null,'dialog-actions');
  const run=action=>exportAction(action,doc).catch(e=>alert(e.message||'Export failed.'));
  actions.append(button('Download updated document',()=>run('downloadDocument')));
  if(doc.originalFile)actions.append(button('Download original',()=>run('downloadOriginal')));
  p.append(actions,el('p','Updated document exports rebuild extracted text and tables. Original layouts and embedded media are not preserved.','panel-sub'));
  const list=el('div'),pager=el('div',null,'pager');let page=0;p.append(list,pager);body.append(p);
  function edit(index){
    const d=modal('Edit '+sections[index].title),form=el('form',null,'schema-form'),input=el('textarea');
    input.rows=12;input.value=sections[index].text||'';form.append(field('Section text',input));
    const submit=el('button','Save text');submit.type='submit';form.append(submit);d.append(form);
    form.onsubmit=async e=>{e.preventDefault();const next=sections.map((s,i)=>i===index?{...s,text:input.value}:s);
      try{await save({...doc,sections:next});d.close();redraw();}catch(err){alert(err.message);}};
  }
  function draw(){list.replaceChildren();for(let i=page*20;i<Math.min(sections.length,(page+1)*20);i++){
    const s=sections[i],detail=el('details',null,'preview-card');detail.append(el('summary',s.title),el('pre',s.text));
    if(doc.source!=='Watched folder'&&doc.source!=='Archive snapshot')detail.append(button('Edit text',()=>edit(i)));list.append(detail);
  }
  const prev=button('Previous',()=>{page--;draw();}),next=button('Next',()=>{page++;draw();});prev.disabled=page===0;next.disabled=(page+1)*20>=sections.length;
  pager.replaceChildren(prev,el('span',`Page ${page+1} of ${Math.ceil(sections.length/20)}`),next);}
  draw();
}
export function renderUniversal(doc,docs,onSelect,save,redraw,copy){
  destroyCharts();const body=$('universalBody');body.replaceChildren();
  const source=$('workspaceSource');source.replaceChildren(...docs.map(d=>opt(d.id,d.name)));source.value=doc.id;source.onchange=()=>onSelect(source.value);
  const copyButton=$('copyDataset'),builtin=['Archive snapshot','Watched folder'].includes(doc.source);
  copyButton.hidden=!builtin||!doc.tables?.length;copyButton.onclick=()=>copy(doc,st.sheet);
  const sheetLabel=$('universalSheetLabel'),sheet=$('universalSheet');sheetLabel.hidden=(doc.tables?.length||0)<2;
  let st=states.get(doc.id);if(!st){st={sheet:0,measure:null,group:null,time:null,filter:-1,filterValue:'*',mode:'compare',page:0,search:''};states.set(doc.id,st);}
  sheet.replaceChildren(...(doc.tables||[]).map((t,i)=>opt(i,t.name)));sheet.value=String(st.sheet);sheet.onchange=()=>{st.sheet=Number(sheet.value);st.measure=st.group=st.time=null;st.filter=-1;st.filterValue='*';st.page=0;redraw();};
  const t=doc.tables?.[st.sheet];
  if(!t){documentSections(doc,body,save,redraw);return;}
  const p=getProfile(t,doc.analysisConfig?.[st.sheet]),measures=p.filter(c=>c.role==='measure'),groups=p.filter(c=>c.role==='category'),times=p.filter(c=>c.role==='time');
  const autoKey=doc.id+':'+st.sheet;
  if(!builtin&&localStorage.getItem('finch-ai-enabled')==='yes'&&!doc.analysisConfig?.[st.sheet]&&!autoSeen.has(autoKey)){
    autoSeen.add(autoKey);aiSuggest(p.map(c=>c.name)).then(async suggestions=>{
      const config=p.map(c=>({role:c.role,aggregation:c.aggregation}));
      suggestions.forEach((s,i)=>{if(s.score>=.55&&p[i].role==='measure'&&(s.kind==='rate'||s.kind==='amount'))config[i].aggregation=s.kind==='rate'?'mean':'sum';});
      await save({...doc,analysisConfig:{...doc.analysisConfig,[st.sheet]:config}});redraw();
    }).catch(e=>console.warn('Automatic local analysis failed',e));
  }
  if(!measures.some(c=>c.index===st.measure))st.measure=(measures.find(c=>/revenue|profit|rainfall|sales|amount/i.test(c.name))||measures[0])?.index??-1;
  if(!groups.some(c=>c.index===st.group))st.group=groups[0]?.index??-1;
  if(!times.some(c=>c.index===st.time))st.time=times[0]?.index??-1;
  if(st.filter>=p.length)st.filter=-1;
  const distinct=st.filter<0?[]:[...new Set(t.rows.map(r=>String(r[st.filter]??'')))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).slice(0,500);
  if(st.filterValue!=='*'&&!distinct.includes(st.filterValue))st.filterValue='*';
  const rows=st.filter<0||st.filterValue==='*'?t.rows:t.rows.filter(r=>String(r[st.filter]??'')===st.filterValue);
  const measure=p[st.measure],method=measure?.aggregation||'count';
  const controls=el('div',null,'board-toolbar universal-controls');
  const change=(key,v)=>{st[key]=Number(v);st.page=0;redraw();};
  controls.append(field('Measure',select('univMeasure',[[-1,'Row count'],...measures.map(c=>[c.index,c.name])],st.measure,v=>change('measure',v))),
    field('Group by',select('univGroup',[[-1,'None'],...groups.map(c=>[c.index,c.name])],st.group,v=>change('group',v))),
    field('Time',select('univTime',[[-1,'None'],...times.map(c=>[c.index,c.name])],st.time,v=>change('time',v))),
    field('Filter column',select('univFilter',[[-1,'None'],...p.filter(c=>c.role==='category'||c.role==='time').map(c=>[c.index,c.name])],st.filter,v=>{st.filter=Number(v);st.filterValue='*';st.page=0;redraw();})));
  if(st.filter>=0)controls.append(field('Filter value',select('univFilterValue',[['*','All values'],...distinct.map(v=>[v,v||'(blank)'])],st.filterValue,v=>{st.filterValue=v;st.page=0;redraw();})));
  controls.append(button('Column settings',()=>inspect(doc,st.sheet,p,save,redraw)),button('Local AI',()=>aiInspect(doc,st.sheet,p,save,redraw)));body.append(controls);
  const notice=el('p',`${t.name} · ${fmt(rows.length)} of ${fmt(t.rows.length)} rows · ${p.length} columns · ${builtin?'Read-only example':'Workspace copy'}`,'board-notice');body.append(notice);
  const cards=el('div',null,'board-kpis');const missing=p.reduce((n,c)=>n+c.missing,0),cells=t.rows.length*p.length;
  const values=rows.map(r=>numeric(r[st.measure])).filter(v=>v!=null);let lo=Infinity,hi=-Infinity;for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  const kpis=[['Rows',fmt(rows.length),'Matching records'],[measure?pretty(method)+' · '+measure.name:'Row count',fmt(aggregate(rows,st.measure,method)),measure?'Selected measure':'Matching records'],['Range',values.length?fmt(lo)+' – '+fmt(hi):'—','Selected measure'],['Completeness',cells?fmt(100*(1-missing/cells))+'%':'—','Whole sheet']];
  kpis.forEach(([a,b,c],i)=>{const card=el('article',null,'kpi-card kpi-'+i);card.append(el('span',a,'kpi-title'),el('strong',b,'kpi-value'),el('small',c,'kpi-sub'));cards.append(card);});body.append(cards);
  const ratios=derivedRatios(t,rows);if(ratios.length){const r=panel('Calculated ratios','MATCHING RECORDS');r.classList.add('ratio-panel');
    const list=el('div',null,'ratio-list');for(const item of ratios){const card=el('div',null,'ratio-item');card.append(el('span',item.label),el('strong',fmt(item.value)+'%'),el('small',item.count+' paired rows'));list.append(card);}r.append(list);body.append(r);}
  const chartsRow=el('div',null,'board-charts');body.append(chartsRow);
  const comp=panel(st.group<0?'Measure distribution':'Group comparison','ANALYSIS');chartsRow.append(comp);
  const pick=column=>key=>{st.filter=column;st.filterValue=key==='(blank)'?'':key;st.page=0;redraw();};
  if(st.group>=0){const g=grouped(rows,st.group,st.measure,method).sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)).slice(0,12);comp.append(el('p','Top 12 groups · select a bar to filter · '+(measure?method+' of '+measure.name:'row count'),'panel-sub'));chart(comp,g.map(x=>x.key),g.map(x=>x.value),'bar',pick(st.group));}
  else{const h=st.measure>=0?histogram(rows,st.measure):[];comp.append(el('p',measure?'Numeric value bins':'Choose a measure to view a distribution.','panel-sub'));chart(comp,h.map(x=>x.key),h.map(x=>x.value),'bar');}
  const trend=panel(st.time>=0?'Time trend':'Distribution','ANALYSIS');chartsRow.append(trend);
  if(st.time>=0){const g=grouped(rows,st.time,st.measure,method).sort((a,b)=>periodCompare(a.key,b.key)).slice(0,200);trend.append(el('p','Ordered by '+p[st.time].name+' · select a point to filter','panel-sub'));chart(trend,g.map(x=>x.key),g.map(x=>x.value),'line',pick(st.time));}
  else{const h=st.measure>=0?histogram(rows,st.measure):[];trend.append(el('p','Value frequency','panel-sub'));chart(trend,h.map(x=>x.key),h.map(x=>x.value),'bar');}
  const findings=panel('What stands out','DATA NOTES');findings.classList.add('findings');
  const notes=[];
  if(st.group>=0){const g=grouped(rows,st.group,st.measure,method).filter(x=>x.value!=null).sort((a,b)=>b.value-a.value);
    if(g.length>1)notes.push(`${g[0].key} has the highest ${measure?method+' '+measure.name:'row count'} (${fmt(g[0].value)}). ${g.at(-1).key} has the lowest (${fmt(g.at(-1).value)}).`);}
  if(st.time>=0){const g=grouped(rows,st.time,st.measure,method).filter(x=>x.value!=null).sort((a,b)=>periodCompare(a.key,b.key));
    if(g.length>1){const a=g.at(-2),b=g.at(-1),delta=b.value-a.value;notes.push(`Latest period ${b.key} is ${fmt(Math.abs(delta))} ${delta>=0?'above':'below'} ${a.key} for the selected measure.`);}}
  if(missing)notes.push(`${fmt(missing)} empty cells exist across the full sheet. Review column settings and records before interpreting results.`);
  if(measure&&method==='mean')notes.push('Means are unweighted across recorded rows. Choose another aggregation in Column settings if needed.');
  if(!notes.length)notes.push('Choose a group or time column to compare records.');
  const ul=el('ul');notes.forEach(n=>ul.append(el('li',n)));findings.append(ul);body.append(findings);
  const grid=panel('Editable records','DATA TABLE');grid.classList.add('records-panel');const actions=el('div',null,'dialog-actions'),search=el('input');search.type='search';search.placeholder='Search records';search.value=st.search;
  const runExport=(action,...args)=>exportAction(action,...args).catch(e=>alert(e.message||'Export failed.'));
  actions.append(search,button('Export CSV',()=>exportTable(t)),button('Export workbook',()=>runExport('downloadWorkbook',doc)));
  if(doc.originalFile)actions.append(button('Download original',()=>runExport('downloadOriginal',doc)));
  if(!builtin)actions.append(button('Add row',()=>editRow(doc,st.sheet,-1,p,save,redraw)));
  else actions.append(button('Make editable copy',()=>copy(doc)));grid.append(actions);body.append(grid);
  const tableWrap=el('div',null,'table-wrap'),table=el('table'),pager=el('div',null,'pager');grid.append(tableWrap,pager);tableWrap.append(table);
  function draw(){const q=st.search.toLowerCase(),filtered=[];for(let i=0;i<t.rows.length;i++){const r=t.rows[i];if(st.filter>=0&&st.filterValue!=='*'&&String(r[st.filter]??'')!==st.filterValue)continue;if(q&&!r.some(v=>String(v??'').toLowerCase().includes(q)))continue;filtered.push(i);}
    const pages=Math.max(1,Math.ceil(filtered.length/25));st.page=Math.min(st.page,pages-1);table.replaceChildren();const head=el('thead'),hr=el('tr');p.forEach(c=>hr.append(el('th',c.name)));if(!builtin)hr.append(el('th','Edit'));head.append(hr);table.append(head);
    const tb=el('tbody');for(const i of filtered.slice(st.page*25,(st.page+1)*25)){const tr=el('tr');p.forEach(c=>tr.append(el('td',String(t.rows[i][c.index]??'—'))));if(!builtin){const td=el('td');td.append(button('Edit',()=>editRow(doc,st.sheet,i,p,save,redraw),'table-action'));tr.append(td);}tb.append(tr);}table.append(tb);
    const prev=button('Previous',()=>{st.page--;draw();}),next=button('Next',()=>{st.page++;draw();});prev.disabled=st.page===0;next.disabled=st.page>=pages-1;pager.replaceChildren(prev,el('span',`Page ${st.page+1} of ${pages} · ${fmt(filtered.length)} rows`),next);
  }
  search.oninput=()=>{st.search=search.value;st.page=0;draw();};draw();documentSections(doc,body,save,redraw);
}
