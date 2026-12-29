import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const archive=JSON.parse(await readFile(new URL('../public/data/shark-tank-s1-s5.json',import.meta.url),'utf8'));
test('bundled archive covers five seasons with source links',()=>{
  const {headers,rows}=archive;
  assert.equal(rows.length,789);
  assert.deepEqual([...new Set(rows.map(r=>r[headers.indexOf('season')]))].sort(),[1,2,3,4,5]);
  assert.ok(rows.every(r=>String(r[headers.indexOf('url')]).startsWith('https://sharktankindia.com/')));
});
test('non-deals do not expose deal amounts or valuations',()=>{
  const {headers,rows}=archive;
  const status=headers.indexOf('dealStatus'),cols=['dealAmountCr','dealEquityPct','dealValuationCr'].map(h=>headers.indexOf(h));
  assert.ok(rows.filter(r=>r[status]!=='Deal').every(r=>cols.every(i=>r[i]==null)));
});
