import ExcelJS from 'exceljs/dist/exceljs.min.js';
import mammoth from 'mammoth/mammoth.browser.js';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
const events = new EventTarget();
const database = new Promise((resolve,reject)=>{
  const request=indexedDB.open('finchboard-studio',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('documents',{keyPath:'id'});
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
async function transaction(mode, action) {
  const db=await database;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('documents',mode), req=action(tx.objectStore('documents'));
    let result;req.onsuccess=()=>{result=req.result;};
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
const all=()=>transaction('readonly',s=>s.getAll());
const put=record=>transaction('readwrite',s=>s.put(record));
const remove=id=>transaction('readwrite',s=>s.delete(id));
const notify=()=>events.dispatchEvent(new Event('update'));
function scalar(v) {
  if(v==null)return null;
  if(v instanceof Date)return v.toISOString().slice(0,10);
  if(typeof v==='object')return v.result ?? v.text ?? v.richText?.map(x=>x.text).join('') ?? null;
  return v;
}
function table(name,rows) {
  rows=rows.slice(0,2001).map(r=>r.slice(0,50).map(scalar));
  const headers=(rows.shift()||[]).map((v,i)=>String(v??'').trim()||'Column '+(i+1));
  const body=rows.filter(r=>r.some(v=>v!=null&&v!==''));
  const metrics=headers.flatMap((label,column)=>{
    const values=body.map(r=>r[column]).filter(v=>typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v.trim())).map(Number);
    if(!values.length||values.length<body.length*.6)return [];
    return [{label,column,count:values.length,sum:values.reduce((a,b)=>a+b,0),min:Math.min(...values),max:Math.max(...values)}];
  });
  return {name,headers,rows:body,metrics};
}
function csv(text) {
  const rows=[];let row=[],cell='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(cell);cell='';}
    else if((c==='\n'||c==='\r')&&!quoted){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(cell);rows.push(row);row=[];cell='';if(rows.length>=2001)break;
    }else cell+=c;
  }
  if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
function slideTexts(node) {
  if(Array.isArray(node))return node.flatMap(slideTexts);
  if(!node||typeof node!=='object')return [];
  if(node['a:t'])return node['a:t'].flatMap(x=>x['#text']==null?[]:[String(x['#text'])]);
  return Object.values(node).flatMap(slideTexts);
}
async function extract(file,ext) {
  const data=await file.arrayBuffer();
  if(ext==='.csv')return {tables:[table('CSV',csv(new TextDecoder().decode(data)))],sections:[],warnings:[]};
  if(ext==='.xlsx'){
    const wb=new ExcelJS.Workbook();await wb.xlsx.load(data);const tables=[];
    wb.eachSheet(ws=>{const rows=[];ws.eachRow({includeEmpty:false},row=>{if(rows.length<2001)rows.push(row.values.slice(1,51));});if(rows.length)tables.push(table(ws.name,rows));});
    return {tables,sections:[],warnings:['First nonempty row supplies headers. Formula cells use saved results. Tables are limited to 2,000 rows and 50 columns.']};
  }
  if(ext==='.docx'){
    const result=await mammoth.extractRawText({arrayBuffer:data}), paras=result.value.slice(0,100000).split(/\n\s*\n/).filter(x=>x.trim()), sections=[];
    for(let i=0;i<paras.length;i+=8)sections.push({title:'Text section '+(sections.length+1),text:paras.slice(i,i+8).join('\n\n')});
    return {tables:[],sections,warnings:['Text extraction omits layout and images.']};
  }
  if(ext==='.pdf'){
    const pdf=await pdfjs.getDocument({data:new Uint8Array(data)}).promise, sections=[];
    try{for(let i=1;i<=Math.min(pdf.numPages,500);i++){
      const page=await pdf.getPage(i), content=await page.getTextContent();
      sections.push({title:'Page '+i,text:content.items.map(x=>x.str||'').join(' ').slice(0,100000)});
    }}finally{await pdf.destroy();}
    return {tables:[],sections,warnings:['Scans require OCR. Text order may differ from the page layout. PDF previews are limited to 500 pages.']};
  }
  if(ext==='.pptx'){
    const zip=await JSZip.loadAsync(data), parser=new XMLParser({preserveOrder:true,ignoreAttributes:true}), sections=[];
    const files=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/(\d+)\.xml/)[1])-Number(b.match(/(\d+)\.xml/)[1]));
    for(const f of files)sections.push({title:'Slide '+f.match(/(\d+)\.xml/)[1],text:slideTexts(parser.parse(await zip.file(f).async('string'))).join('\n')});
    return {tables:[],sections,warnings:['Slide text is shown in file-number order. Visual layouts are not rendered.']};
  }
  throw Error('Supported formats are XLSX, CSV, DOCX, PDF and PPTX.');
}
async function importFile(file,extra={}) {
  if(file.size>25*1024*1024)throw Error('File exceeds 25 MB.');
  const ext='.'+file.name.split('.').pop().toLowerCase(), content=await extract(file,ext);
  const record={id:crypto.randomUUID(),name:file.name,ext,updatedAt:new Date().toISOString(),...content,...extra};
  await put(record);notify();return record;
}
let timer=null;
const seen=new Map();
async function watchFolder() {
  if(timer){clearInterval(timer);timer=null;seen.clear();return false;}
  if(!window.showDirectoryPicker)throw Error('Folder watching requires a browser with the File System Access API.');
  const handle=await window.showDirectoryPicker({mode:'read'});let busy=false;
  async function scan(){
    if(busy)return;busy=true;
    try{
      const present=new Set();
      for await(const [name,entry] of handle.entries()){
        if(entry.kind!=='file'||! /\.(xlsx|csv|docx|pdf|pptx)$/i.test(name))continue;
        present.add(name);const file=await entry.getFile(), stamp=file.lastModified+':'+file.size, old=seen.get(name);
        if(old?.stamp===stamp)continue;
        try{
          const record=await importFile(file,{...(old?{id:old.id}:{}),source:'Watched folder',updatedAt:new Date(file.lastModified).toISOString()});
          seen.set(name,{stamp,id:record.id});
        }catch(e){console.warn('Folder import failed',name,e.message);}
      }
      for(const [name,old] of seen)if(!present.has(name)){await remove(old.id);seen.delete(name);notify();}
    }finally{busy=false;}
  }
  await scan();timer=setInterval(()=>scan().catch(console.warn),5000);return true;
}
async function apiFetch(url,options={}) {
  try{
    if(url==='/api/documents'&&!options.method)return Response.json(await all());
    if(url==='/api/documents'&&options.method==='POST')return Response.json(await importFile(options.body.get('file')),{status:201});
    if(url.startsWith('/api/documents/')&&options.method==='DELETE'){await remove(url.split('/').pop());notify();return new Response(null,{status:204});}
    return Response.json({error:'Unknown operation'},{status:404});
  }catch(e){return Response.json({error:e.message},{status:422});}
}
window.FINCH_API={fetch:apiFetch,events,watchFolder};
