import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { extract, table } from '../src/extract.mjs';

test('CSV handles quoted commas, newlines and numeric measures', async () => {
  const result = await extract(Buffer.from('season,name,sales\r\n1,"A, B",10\r\n2,"C\nD",20'), '.csv');
  assert.deepEqual(result.tables[0].rows[0], ['1','A, B','10']);
  assert.equal(result.tables[0].metrics.find(m=>m.label==='sales').sum, 30);
});
test('XLSX imports multiple sheets and saved formula results', async () => {
  const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['Name','Sales'],['A',12],['B',18]]);
  sheet.B3={t:'n',v:18,f:'6*3'};XLSX.utils.book_append_sheet(book,sheet,'Sales');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Name','Value'],['C',5]]),'Other');
  const result = await extract(XLSX.write(book,{type:'buffer',bookType:'xlsx'}), '.xlsx');
  assert.equal(result.tables.length, 2);
  assert.equal(result.tables[0].metrics.find(m=>m.label==='Sales').sum, 30);
});
test('PPTX extracts slide text in numeric order', async () => {
  const zip = new JSZip();
  zip.file('ppt/slides/slide10.xml','<p:sld><a:t>Ten</a:t></p:sld>');
  zip.file('ppt/slides/slide2.xml','<p:sld><a:t>Two</a:t></p:sld>');
  const result = await extract(await zip.generateAsync({type:'nodebuffer'}), '.pptx');
  assert.equal(result.sections[0].text, 'Two');
  assert.equal(result.sections[1].text, 'Ten');
});
test('empty and nonnumeric columns do not become measures', () => {
  assert.equal(table('T',[['Name','Value'],['A',''],['B','']]).metrics.length, 0);
});
test('unsupported formats fail explicitly', async () => {
  await assert.rejects(extract(Buffer.from('x'), '.doc'), /Supported formats/);
});
