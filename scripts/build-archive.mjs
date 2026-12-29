import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source=process.argv[2] || path.join(root,'..','data','sharktank_s1_s5.json');
const rows=JSON.parse(await fs.readFile(source,'utf8'));
const fields=['season','episode','name','industry','location','foundedYear','askAmountCr','askEquityPct','askValuationCr','dealStatus','dealAmountCr','dealEquityPct','dealValuationCr','yearlyRevenueCr','monthlySalesCr','grossMarginPct','investors','url'];
const aliases={Vineeta:'Vineeta Singh',Aman:'Aman Gupta',Anupam:'Anupam Mittal',Namita:'Namita Thapar',Peyush:'Peyush Bansal',Amit:'Amit Jain',Ritesh:'Ritesh Agarwal'};
const records=rows.filter(r=>r.season>=1&&r.season<=5).map(r=>fields.map(k=>{
  if(['dealAmountCr','dealEquityPct','dealValuationCr'].includes(k)&&r.dealStatus!=='Deal')return null;
  if(k==='investors'){
    const names=Array.isArray(r[k])?r[k]:String(r[k]||'').split(';');
    return [...new Set(names.map(n=>String(n).replace(/^.*?\bL debt\s+/,'').trim()).filter(Boolean).map(n=>aliases[n]||n))].join('; ')||null;
  }
  return r[k]??null;
}));
const dir=path.join(root,'public','data');
await fs.mkdir(dir,{recursive:true});
await fs.writeFile(path.join(dir,'shark-tank-s1-s5.json'),JSON.stringify({headers:fields,rows:records}));
console.log(`Wrote ${records.length} archive records.`);
