import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {buildServiceWorker} from './build-sw.mjs';
const root=process.cwd(), dist=path.join(root,'dist');
await fs.rm(dist,{recursive:true,force:true});
await fs.cp(path.join(root,'public'),dist,{recursive:true});
await fs.mkdir(path.join(dist,'vendor'),{recursive:true});
await fs.copyFile('node_modules/chart.js/dist/chart.umd.js',path.join(dist,'vendor/chart.js'));
await fs.copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs',path.join(dist,'pdf.worker.min.mjs'));
await fs.mkdir(path.join(dist,'ai-runtime'),{recursive:true});
for(const name of ['ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.asyncify.mjs','ort-wasm-simd-threaded.asyncify.wasm']){
  await fs.copyFile(path.join('node_modules/onnxruntime-web/dist',name),path.join(dist,'ai-runtime',name));
}
await build({entryPoints:['web/table-worker.mjs'],outfile:'dist/table-worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
await build({entryPoints:['web/ai-worker.mjs'],outfile:'dist/ai-worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
await build({entryPoints:['web/export.mjs'],outfile:'dist/export.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
await build({entryPoints:['web/entry.mjs'],outfile:'dist/entry.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,logLevel:'info'});
const index=path.join(dist,'index.html');
await fs.writeFile(index,(await fs.readFile(index,'utf8')).replace('./app.js','./entry.js'));
console.log('Finchboard release '+await buildServiceWorker(dist));
