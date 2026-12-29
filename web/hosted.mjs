import mammoth from 'mammoth/mammoth.browser.js';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import {htmlTables,slideTables,pdfTable} from '../public/document-tables.mjs';
import {isLegacySample} from '../public/legacy-demo.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
const events = new EventTarget();
const localResponse=(value,status=200)=>({ok:status>=200&&status<300,status,json:async()=>value});
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('finchboard-updates'):null;
if(channel)channel.onmessage=()=>events.dispatchEvent(new Event('update'));
const database = new Promise((resolve,reject)=>{
  const request=indexedDB.open('finchboard-studio',2);
  request.onupgradeneeded=()=>{
    const db=request.result,tx=request.transaction;
    if(!db.objectStoreNames.contains('documents'))db.createObjectStore('documents',{keyPath:'id'});
    if(!db.objectStoreNames.contains('catalog')){
      const catalog=db.createObjectStore('catalog',{keyPath:'id'}),cursor=tx.objectStore('documents').openCursor();
      cursor.onsuccess=()=>{const c=cursor.result;if(c){catalog.put(summary(c.value));c.continue();}};
    }
  };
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
function summary(d){const {originalFile,...meta}=d;return {...meta,sections:[],sectionCount:d.sections?.length||0,tables:(d.tables||[]).map(t=>({name:t.name,headers:t.headers,metrics:t.metrics,rows:[],rowCount:t.rows.length})),catalogOnly:true};}
async function catalog(action){const db=await database;return new Promise((resolve,reject)=>{const tx=db.transaction(['documents','catalog'],'readwrite');let result;action(tx.objectStore('documents'),tx.objectStore('catalog'),v=>result=v);tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
const all=async()=>{const db=await database;const entries=await new Promise((resolve,reject)=>{const tx=db.transaction('catalog'),r=tx.objectStore('catalog').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  return Promise.all(entries.map(async d=>d.name==='Finchboard sample.csv'&&isLegacySample(await get(d.id))?{...d,legacyDemo:true}:d));};
const get=id=>transaction('readonly',s=>s.get(id));
const put=record=>catalog((d,c)=>{d.put(record);c.put(summary(record));});
const remove=id=>catalog((d,c)=>{d.delete(id);c.delete(id);});
const notify=()=>{events.dispatchEvent(new Event('update'));channel?.postMessage('update');};
function slideTexts(node) {
  if(Array.isArray(node))return node.flatMap(slideTexts);
  if(!node||typeof node!=='object')return [];
  if(node['a:t'])return node['a:t'].flatMap(x=>x['#text']==null?[]:[String(x['#text'])]);
  return Object.values(node).flatMap(slideTexts);
}
async function extract(file,ext) {
  if(ext==='.csv'||ext==='.xlsx')return await new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./table-worker.js',document.baseURI),{type:'module'});
    worker.onmessage=({data})=>{if(data.progress!=null){window.dispatchEvent(new CustomEvent('finch-import-progress',{detail:data.progress}));return;}worker.terminate();data.error?reject(Error(data.error)):resolve({...data,sections:[]});};
    worker.onerror=e=>{worker.terminate();reject(Error(e.message||'Import worker failed.'));};
    worker.postMessage({file});
  });
  const data=await file.arrayBuffer();
  if(ext==='.docx'){
    const [result,html]=await Promise.all([mammoth.extractRawText({arrayBuffer:data}),mammoth.convertToHtml({arrayBuffer:data})]);
    const paras=result.value.slice(0,100000).split(/\n\s*\n/).filter(x=>x.trim()), sections=[];
    for(let i=0;i<paras.length;i+=8)sections.push({title:'Text section '+(sections.length+1),text:paras.slice(i,i+8).join('\n\n')});
    return {tables:htmlTables(html.value),sections,warnings:['Text and tables are extracted. Layout and images are not preserved.']};
  }
  if(ext==='.pdf'){
    const pdf=await pdfjs.getDocument({data:new Uint8Array(data)}).promise, sections=[],tables=[];
    try{for(let i=1;i<=Math.min(pdf.numPages,500);i++){
      const page=await pdf.getPage(i), content=await page.getTextContent();
      sections.push({title:'Page '+i,text:content.items.map(x=>x.str||'').join(' ').slice(0,100000)});
      const table=pdfTable(content.items,i);if(table)tables.push(table);
    }}finally{await pdf.destroy();}
    return {tables,sections,warnings:['Detected PDF tables are approximate. Review columns against the source. Scans require OCR. PDF previews are limited to 500 pages.']};
  }
  if(ext==='.pptx'){
    const zip=await JSZip.loadAsync(data), parser=new XMLParser({preserveOrder:true,ignoreAttributes:true}), sections=[],tables=[];
    const files=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/(\d+)\.xml/)[1])-Number(b.match(/(\d+)\.xml/)[1]));
    for(const f of files){const slide=f.match(/(\d+)\.xml/)[1],xml=await zip.file(f).async('string');sections.push({title:'Slide '+slide,text:slideTexts(parser.parse(xml)).join('\n')});tables.push(...slideTables(xml,slide));}
    return {tables,sections,warnings:['Slide text and tables are shown in file-number order. Visual layouts are not rendered.']};
  }
  throw Error('Supported formats are XLSX, CSV, DOCX, PDF and PPTX.');
}
async function importFile(file,extra={}) {
  if(navigator.storage?.persist)await navigator.storage.persist().catch(()=>false);
  const quota=await navigator.storage?.estimate?.().catch(()=>null);
  if(quota?.quota&&file.size>quota.quota-(quota.usage||0))throw Error('File exceeds available browser storage. Free space and retry.');
  const ext='.'+file.name.split('.').pop().toLowerCase(), content=await extract(file,ext);
  const record={id:crypto.randomUUID(),name:file.name,ext,originalFile:file,updatedAt:new Date().toISOString(),...content,...extra};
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
      // Keep the indexed copy when the source disappears.
      for(const [name] of seen)if(!present.has(name))seen.delete(name);
    }finally{busy=false;}
  }
  await scan();timer=setInterval(()=>scan().catch(console.warn),5000);return true;
}
async function apiFetch(url,options={}) {
  try{
    if(url==='/api/documents'&&!options.method)return localResponse(await all());
    if(url.startsWith('/api/documents/')&&!options.method){const d=await get(url.split('/').pop());return d?localResponse(d):localResponse({error:'Not found'},404);}
    if(url==='/api/documents'&&options.method==='POST')return localResponse(await importFile(options.body.get('file')),201);
    if(url.startsWith('/api/documents/')&&options.method==='PUT'){
      const id=url.split('/').pop(),old=await transaction('readonly',s=>s.get(id));
      if(!old)return Response.json({error:'Workspace document not found.'},{status:404});
      if(old.source==='Watched folder')return Response.json({error:'Make an uploaded copy to edit a watched file.'},{status:409});
      const record={...old,tables:options.body.tables??old.tables,sections:options.body.sections??old.sections,analysisConfig:options.body.analysisConfig??old.analysisConfig,updatedAt:new Date().toISOString()};
      await put(record);channel?.postMessage('update');return localResponse(record);
    }
    if(url.startsWith('/api/documents/')&&options.method==='DELETE'){await remove(url.split('/').pop());notify();return new Response(null,{status:204});}
    return Response.json({error:'Unknown operation'},{status:404});
  }catch(e){return Response.json({error:e.message},{status:422});}
}
window.FINCH_API={fetch:apiFetch,events,watchFolder};
