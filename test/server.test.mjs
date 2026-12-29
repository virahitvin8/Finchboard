import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('local API imports, lists and removes a document', async () => {
  const store = await fs.mkdtemp(path.join(os.tmpdir(),'finchboard-test-'));
  const child = spawn(process.execPath,['server.mjs'],{
    cwd: new URL('..',import.meta.url),
    env: {...process.env,PORT:'0',FINCHBOARD_STORE:store,FINCHBOARD_FOLDER:''},
    stdio:['ignore','pipe','pipe']
  });
  try {
    const url = await new Promise((resolve,reject)=>{
      let output='';
      child.stdout.on('data',chunk=>{
        output+=chunk; const m=output.match(/http:\/\/127\.0\.0\.1:\d+/); if(m) resolve(m[0]);
      });
      child.once('error',reject);
      child.once('exit',code=>reject(Error('Server exited '+code)));
    });
    const form=new FormData();
    form.append('file',new Blob(['season,company,sales\n1,A,12']), 'sample.csv');
    const response=await fetch(url+'/api/documents',{method:'POST',body:form});
    assert.equal(response.status,201);
    const record=await response.json();
    assert.equal(record.tables[0].metrics.find(m=>m.label==='sales').sum,12);
    assert.equal((await (await fetch(url+'/api/documents')).json()).length,1);
    assert.equal((await fetch(url+'/api/documents/'+record.id,{method:'DELETE'})).status,204);
    assert.equal((await (await fetch(url+'/api/documents')).json()).length,0);
    assert.equal((await fetch(url+'/api/documents',{method:'POST',headers:{Origin:'https://example.com'}})).status,403);
  } finally {
    const exited=once(child,'exit'); child.kill(); await exited;
    await fs.rm(store,{recursive:true,force:true});
  }
});
