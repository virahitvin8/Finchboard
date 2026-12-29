import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

const messages=[];
globalThis.self={postMessage:m=>messages.push(m)};
await import('../web/table-worker.mjs');
async function read(file){messages.length=0;await self.onmessage({data:{file}});return messages.at(-1);}

test('CSV worker reads beyond the former 2,000-row limit',async()=>{
  const lines=['Month;Revenue;Channel',...Array.from({length:3001},(_,i)=>`2025-01;${i};"A; B"`)];
  const result=await read(new File([lines.join('\n')],'large.csv'));
  assert.equal(result.tables[0].rows.length,3001);
  assert.deepEqual(result.tables[0].rows[0],['2025-01','0','A; B']);
});
test('spreadsheet worker reads all sheets and preserves cached formula values',async()=>{
  const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['Week','Rainfall'],[1,12],[2,24]]);
  sheet.B3={t:'n',v:24,f:'12*2'};XLSX.utils.book_append_sheet(book,sheet,'Fields');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Tool','Count'],['Pump',3]]),'Tools');
  const result=await read(new File([XLSX.write(book,{type:'buffer',bookType:'xlsx'})],'farm.xlsx'));
  assert.equal(result.tables.length,2);assert.equal(result.tables[0].rows[1][1],24);
});
