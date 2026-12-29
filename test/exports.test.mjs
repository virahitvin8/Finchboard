import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {downloadDocument,downloadWorkbook,downloadOriginal} from '../web/export.mjs';

test('updated document and workbook exports contain edited content',async()=>{
  const previousDocument=globalThis.document,create=URL.createObjectURL,revoke=URL.revokeObjectURL;
  let blob,name;
  globalThis.document={createElement:()=>({set download(v){name=v;},click(){}})};
  URL.createObjectURL=value=>{blob=value;return 'blob:test';};URL.revokeObjectURL=()=>{};
  try{
    const base={name:'report',sections:[{title:'Results',text:'Edited result 42'}],tables:[{name:'Sales',headers:['Revenue'],rows:[[42]]}]};
    for(const ext of ['.docx','.pptx']){
      await downloadDocument({...base,ext});assert.equal(name,'report-updated'+ext);
      const zip=await JSZip.loadAsync(await blob.arrayBuffer());
      const path=ext==='.docx'?'word/document.xml':'ppt/slides/slide1.xml';
      assert.match(await zip.file(path).async('string'),/Edited result 42/);
    }
    downloadWorkbook(base);const book=XLSX.read(await blob.arrayBuffer());
    assert.equal(XLSX.utils.sheet_to_json(book.Sheets.Sales,{header:1})[1][0],42);
    const original=new Blob(['original']);downloadOriginal({...base,originalFile:original});assert.equal(blob,original);
  }finally{globalThis.document=previousDocument;URL.createObjectURL=create;URL.revokeObjectURL=revoke;}
});
