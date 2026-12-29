import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

export async function buildServiceWorker(dist){
  const hash=createHash('sha256');
  async function visit(dir){for(const item of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const file=path.join(dir,item.name);if(item.isDirectory())await visit(file);else{hash.update(path.relative(dist,file).replaceAll('\\','/'));hash.update(await fs.readFile(file));}
  }}
  await visit(dist);const template=await fs.readFile('web/service-worker.js','utf8');hash.update(template);
  const version=hash.digest('hex').slice(0,12);
  await fs.writeFile(path.join(dist,'version.json'),JSON.stringify({version}));
  await fs.writeFile(path.join(dist,'sw.js'),template.replace('__BUILD_VERSION__',version));
  return version;
}
