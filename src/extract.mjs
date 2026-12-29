import ExcelJS from 'exceljs';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { PDFParse } from 'pdf-parse';

const MAX_ROWS = 2000, MAX_COLS = 50;
function scalar(v) {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') return v.result ?? v.text ?? v.richText?.map(x => x.text).join('') ?? null;
  return v;
}
function csvRows(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (c === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
      if (rows.length >= MAX_ROWS + 1) break;
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function numeric(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return null;
}
export function table(name, rows) {
  rows = rows.slice(0, MAX_ROWS + 1).map(r => r.slice(0, MAX_COLS).map(scalar));
  const headers = (rows.shift() || []).map((v, i) => String(v ?? '').trim() || `Column ${i + 1}`);
  const body = rows.filter(r => r.some(v => v != null && v !== ''));
  const metrics = headers.flatMap((label, i) => {
    const values = body.map(r => numeric(r[i])).filter(v => v != null);
    if (!values.length || values.length < body.length * 0.6) return [];
    return [{ column: i, label, count: values.length, sum: values.reduce((a, b) => a + b, 0), min: Math.min(...values), max: Math.max(...values) }];
  });
  return { name, headers, rows: body, metrics };
}
export async function extract(buffer, ext) {
  if (ext === '.csv') return { tables: [table('CSV', csvRows(buffer.toString('utf8')))], sections: [], warnings: [] };
  if (ext === '.xlsx') {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer);
    const tables = [];
    wb.eachSheet(ws => {
      const rows = [];
      ws.eachRow({ includeEmpty: false }, row => { if (rows.length < MAX_ROWS + 1) rows.push(row.values.slice(1, MAX_COLS + 1).map(scalar)); });
      if (rows.length) tables.push(table(ws.name, rows));
    });
    return { tables, sections: [], warnings: ['First nonempty row is treated as headers. Formula cells use saved results. Tables are limited to 2,000 data rows and 50 columns.'] };
  }
  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    const paragraphs = result.value.slice(0, 100000).split(/\n\s*\n/).filter(x=>x.trim());
    const sections = [];
    for (let i=0;i<paragraphs.length;i+=8) sections.push({title:'Text section '+(sections.length+1),text:paragraphs.slice(i,i+8).join('\n\n')});
    return { tables: [], sections, warnings: ['Text extraction omits page layout and images.'] };
  }
  if (ext === '.pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      const sections = result.pages?.map(p=>({title:'Page '+p.num,text:p.text.slice(0,100000)})) || [{title:'PDF text',text:result.text.slice(0,100000)}];
      return { tables: [], sections, warnings: ['Scanned PDFs require OCR. Text order may differ from the page layout.'] };
    } finally { await parser.destroy(); }
  }
  if (ext === '.pptx') {
    const zip = await JSZip.loadAsync(buffer);
    const files = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b) => Number(a.match(/(\d+)\.xml/)[1]) - Number(b.match(/(\d+)\.xml/)[1]));
    const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: true });
    function texts(node) {
      if (Array.isArray(node)) return node.flatMap(texts);
      if (!node || typeof node !== 'object') return [];
      if (node['a:t']) return node['a:t'].flatMap(x => x['#text'] == null ? [] : [String(x['#text'])]);
      return Object.values(node).flatMap(texts);
    }
    const sections = [];
    for (const f of files) sections.push({ title: `Slide ${f.match(/(\d+)\.xml/)[1]}`, text: texts(parser.parse(await zip.file(f).async('string'))).join('\n') });
    return { tables: [], sections, warnings: ['Slides are shown in file-number order. Visual layouts and embedded objects are not rendered.'] };
  }
  throw new Error('Supported formats are XLSX, CSV, DOCX, PDF and PPTX.');
}
