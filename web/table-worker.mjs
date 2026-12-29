import {makeTable} from '../public/data-engine.mjs';
import {readSheets} from '../src/sheet-reader.mjs';

const MAX_CELLS=5_000_000,MAX_COLUMNS=256;
function check(rows,width){if(rows>1_048_576||width>MAX_COLUMNS||rows*Math.max(1,width)>MAX_CELLS)throw Error('Dataset exceeds the browser workspace limit of 1,048,576 rows, 5 million cells or 256 columns. Split it into smaller tables.');}
function table(name,raw){
  while(raw.length&&raw[0].every(v=>v==null||v===''))raw.shift();
  const headers=(raw.shift()||[]).map((v,i)=>String(v??'').trim()||'Column '+(i+1));
  return makeTable(name,headers,raw.filter(r=>r.some(v=>v!=null&&v!=='')));
}
async function csv(file){
  const reader=file.stream().getReader(),decoder=new TextDecoder(),rows=[];
  const first=await file.slice(0,8192).text();let inQuotes=false;const separators={',':0,';':0,'\t':0};
  for(const c of first){if(c==='"')inQuotes=!inQuotes;else if(!inQuotes&&(c==='\n'||c==='\r'))break;else if(!inQuotes&&c in separators)separators[c]++;}
  const delimiter=Object.entries(separators).sort((a,b)=>b[1]-a[1])[0][0];
  let row=[],cell='',quoted=false,afterQuote=false,skipLF=false,width=0;
  function consume(chunk){
    for(const c of chunk){
      if(skipLF){skipLF=false;if(c==='\n')continue;}
      if(afterQuote){afterQuote=false;if(c==='"'){cell+='"';continue;}quoted=false;}
      if(quoted){if(c==='"')afterQuote=true;else cell+=c;continue;}
      if(c==='"'&&!cell){quoted=true;continue;}
      if(c===delimiter){row.push(cell);cell='';check(rows.length+1,row.length);}
      else if(c==='\n'||c==='\r'){row.push(cell);cell='';width=Math.max(width,row.length);rows.push(row);row=[];check(rows.length,width);skipLF=c==='\r';}
      else cell+=c;
    }
  }
  let loaded=0,last=-1;
  while(true){const {value,done}=await reader.read();if(done)break;consume(decoder.decode(value,{stream:true}));loaded+=value.byteLength;
    const pct=Math.floor(100*loaded/Math.max(1,file.size));if(pct>=last+10){last=pct;self.postMessage({progress:pct});}}
  consume(decoder.decode());if(quoted&&!afterQuote)throw Error('CSV has an unclosed quoted field.');
  if(cell||row.length){row.push(cell);width=Math.max(width,row.length);rows.push(row);check(rows.length,width);}
  return [table('CSV',rows)];
}
async function xlsx(file){
  return readSheets(await file.arrayBuffer());
}
self.onmessage=async({data:{file}})=>{
  try{const ext=file.name.split('.').pop().toLowerCase();
    const tables=ext==='csv'?await csv(file):ext==='xlsx'?await xlsx(file):null;
    if(!tables)throw Error('Unsupported table format.');
    self.postMessage({tables,warnings:['First nonempty row supplies column names. Spreadsheet formulas use saved results.']});
  }catch(e){self.postMessage({error:e.message||'Import failed.'});}
};
