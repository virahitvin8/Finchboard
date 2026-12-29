import test from 'node:test';
import assert from 'node:assert/strict';
import {numeric,profile,aggregate,grouped,histogram,derivedRatios,periodCompare,csvText} from '../public/data-engine.mjs';
import {pdfTable} from '../public/document-tables.mjs';

const table={headers:['Month','Channel','Customers','Retained customers','Revenue','Profit','ROI %','Customer ID'],rows:[
  ['Jan','Search',100,60,1000,200,20,'001'],['Feb','Social',50,40,500,-50,-10,'002'],['Feb','Search',50,30,500,100,20,'003']
]};
test('detect roles and avoid summing rates',()=>{
  const p=profile(table);
  assert.equal(p[0].role,'time');assert.equal(p[1].role,'category');assert.equal(p[6].aggregation,'mean');assert.equal(p[7].role,'identifier');
  assert.equal(aggregate(table.rows,6,'mean'),10);
  assert.equal(profile({headers:['Rainfall mm','Conversions'],rows:[[10,2],[20,3]]})[0].aggregation,'mean');
  assert.equal(profile({headers:['Rainfall mm','Conversions'],rows:[[10,2],[20,3]]})[1].aggregation,'sum');
  assert.equal(numeric('₹1,200.50'),1200.5);assert.equal(numeric('unknown'),null);
});
test('groups, distributions and paired ratios use the selected rows',()=>{
  assert.deepEqual(grouped(table.rows,1,4,'sum').map(x=>[x.key,x.value]),[['Search',1500],['Social',500]]);
  assert.equal(histogram(table.rows,4).reduce((n,b)=>n+b.value,0),3);
  assert.equal(derivedRatios(table,table.rows)[0].value,65);
  assert.ok(periodCompare('January','February')<0);
  assert.match(csvText({headers:['Name'],rows:[['=1+1']]}),/'=1\+1/);
});
test('detect aligned PDF numeric tables conservatively',()=>{
  const item=(str,x,y)=>({str,transform:[1,0,0,1,x,y]});
  const t=pdfTable([item('Month',10,90),item('Rain',100,90),item('Jan',10,70),item('12',100,70),item('Feb',10,50),item('15',100,50)],1);
  assert.deepEqual(t.headers,['Month','Rain']);assert.equal(t.rows.length,2);
  assert.equal(pdfTable([item('A',10,20)],1),null);
});
