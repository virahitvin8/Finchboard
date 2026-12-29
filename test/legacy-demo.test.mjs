import test from 'node:test';
import assert from 'node:assert/strict';
import {isLegacySample} from '../public/legacy-demo.mjs';

test('only the unchanged former sample is excluded from dashboard totals',()=>{
  const doc={name:'Finchboard sample.csv',tables:[{headers:['season','category','company','revenue','profit'],rows:[
    [1,'Food','Example A',120,14],[1,'Software','Example B',85,-8],[2,'Food','Example C',160,22],
    [2,'Software','Example D',130,19],[3,'Health','Example E',95,7],[4,'Food','Example F',180,27],[5,'Health','Example G',145,18]
  ]}]};
  assert.equal(isLegacySample(doc),true);doc.tables[0].rows[0][3]=121;assert.equal(isLegacySample(doc),false);
  assert.equal(isLegacySample({name:'Finchboard sample.csv'}),false);
});
