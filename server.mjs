import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { createHash } from 'node:crypto';
import { extract } from './src/extract.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const store = process.env.FINCHBOARD_STORE ? path.resolve(process.env.FINCHBOARD_STORE) : path.join(root, 'workspace');
await fs.mkdir(store, { recursive: true });
const app = express();
app.use((req, res, next) => {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)) return res.sendStatus(403);
  next();
});
const maxUploadMB=Number(process.env.FINCHBOARD_MAX_UPLOAD_MB||512);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxUploadMB * 1024 * 1024, files: 1 } });
const clients = new Set();
function notify() { for (const client of clients) client.write('event: update\ndata: changed\n\n'); }
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders(); clients.add(res); req.on('close', () => clients.delete(res));
});
app.use(express.json({ limit: `${maxUploadMB}mb` }));
// This service is local by default. Reject cross-origin writes to the local workspace.
app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') && req.get('origin') !== `http://${req.get('host')}`) return res.sendStatus(403);
  next();
});
async function records() {
  const names = await fs.readdir(store);
  return Promise.all(names.filter(n => n.endsWith('.json')).map(async n => JSON.parse(await fs.readFile(path.join(store, n), 'utf8'))));
}
async function save(record) {
  const file = path.join(store, record.id + '.json');
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(record));
  await fs.rename(tmp, file);
}
app.get('/api/documents', async (_req, res) => res.json(await records()));
app.get('/api/documents/:id',async(req,res)=>{
  if(!/^[a-f0-9-]{36}$/.test(req.params.id))return res.sendStatus(400);
  try{res.json(JSON.parse(await fs.readFile(path.join(store,req.params.id+'.json'),'utf8')));}catch{res.sendStatus(404);}
});
app.put('/api/documents/:id',async(req,res)=>{
  if(!/^[a-f0-9-]{36}$/.test(req.params.id))return res.sendStatus(400);
  try{const old=JSON.parse(await fs.readFile(path.join(store,req.params.id+'.json'),'utf8'));
    if(old.source==='Watched folder')return res.status(409).json({error:'Copy the watched file before editing.'});
    const record={...old,tables:req.body.tables??old.tables,sections:req.body.sections??old.sections,analysisConfig:req.body.analysisConfig??old.analysisConfig,updatedAt:new Date().toISOString()};
    await save(record);notify();res.json(record);
  }catch{res.sendStatus(404);}
});
app.post('/api/documents', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Select a file.' });
  const ext = path.extname(req.file.originalname).toLowerCase();
  try {
    const content = await extract(req.file.buffer, ext);
    const record = { id: randomUUID(), name: path.basename(req.file.originalname), ext, updatedAt: new Date().toISOString(), ...content };
    await save(record);
    notify();
    res.status(201).json(record);
  } catch (err) { res.status(422).json({ error: err.message }); }
});
app.delete('/api/documents/:id', async (req, res) => {
  if (!/^[a-f0-9-]{36}$/.test(req.params.id)) return res.sendStatus(400);
  await fs.rm(path.join(store, req.params.id + '.json'), { force: true });
  notify();
  res.sendStatus(204);
});
app.get('/vendor/chart.js', (_req, res) => res.sendFile(path.join(root, 'node_modules/chart.js/dist/chart.umd.js')));
app.use('/ai-runtime',express.static(path.join(root,'dist/ai-runtime')));
app.get(['/ai-worker.js','/table-worker.js','/export.js'],(req,res)=>res.sendFile(path.join(root,'dist',path.basename(req.path))));
app.use(express.static(path.join(root, 'public')));
app.use((err, _req, res, _next) => res.status(400).json({ error: err.message }));
const port = Number(process.env.PORT || 4173);
// Optional explicitly configured folder. Only direct children are indexed.
const watchDir = process.env.FINCHBOARD_FOLDER;
if (watchDir) {
  const folder = path.resolve(watchDir);
  const hashes = new Map(), timers = new Map();
  async function indexFile(name) {
    const ext = path.extname(name).toLowerCase();
    if (!['.xlsx','.csv','.docx','.pdf','.pptx'].includes(ext)) return;
    const sourceKey = createHash('sha256').update(path.join(folder, name)).digest('hex');
    try {
      const file = path.join(folder, name), stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > maxUploadMB * 1024 * 1024) return;
      const bytes = await fs.readFile(file);
      const hash = createHash('sha256').update(bytes).digest('hex');
      if (hashes.get(name) === hash) return;
      const content = await extract(bytes, ext);
      await save({ id: sourceKey, name, ext, source: 'Watched folder', updatedAt: stat.mtime.toISOString(), ...content });
      hashes.set(name, hash); notify();
    } catch (err) {
      if (err.code === 'ENOENT') { await fs.rm(path.join(store, sourceKey + '.json'), { force: true }); hashes.delete(name); notify(); }
      else console.error('Index failed:', name, err.message);
    }
  }
  for (const name of await fs.readdir(folder)) await indexFile(name);
  watch(folder, (_event, name) => {
    if (!name || path.basename(name) !== name) return;
    clearTimeout(timers.get(name)); timers.set(name, setTimeout(() => indexFile(name), 800));
  });
  console.log('Watching configured folder:', folder);
}
const server = app.listen(port, '127.0.0.1', () => console.log(`Finchboard running at http://127.0.0.1:${server.address().port}`));
