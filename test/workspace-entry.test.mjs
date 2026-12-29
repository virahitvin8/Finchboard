import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';

test('public entry starts without seeded datasets or component map',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(html,/id="emptyWorkspace"/);
  assert.doesNotMatch(html,/Component map|Load sample file|Companion Studio/i);
  assert.doesNotMatch(app,/exampleDatasets|demoDocument|sample\.csv/);
  await assert.rejects(access(new URL('../public/sample.csv',import.meta.url)));
  await assert.rejects(access(new URL('../public/components.html',import.meta.url)));
});
