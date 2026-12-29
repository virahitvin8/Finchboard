import * as XLSX from 'xlsx';
import {makeTable} from '../public/data-engine.mjs';

export function readSheets(data){
  const book=XLSX.read(data,{type:'array',cellDates:true});
  return book.SheetNames.flatMap(name=>{
    const sheet=book.Sheets[name];if(!sheet['!ref'])return [];
    const range=XLSX.utils.decode_range(sheet['!ref']),height=range.e.r-range.s.r+1,width=range.e.c-range.s.c+1;
    if(height>1_048_576||width>256||height*width>5_000_000)throw Error('Dataset exceeds 1,048,576 rows, 5 million cells or 256 columns. Split the sheet into smaller tables.');
    const rows=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null,blankrows:false}).map(r=>r.map(v=>v instanceof Date?v.toISOString().slice(0,10):v));
    if(!rows.length)return [];
    const headers=rows.shift().map((v,i)=>String(v??'').trim()||'Column '+(i+1));
    return [makeTable(name,headers,rows)];
  });
}
