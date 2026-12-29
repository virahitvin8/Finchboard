import {jsPDF} from 'jspdf';
import * as XLSX from 'xlsx';
import {Document, Packer, Paragraph, HeadingLevel} from 'docx';
import PptxGenJS from 'pptxgenjs';

const filename=s=>String(s||'Finchboard').replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'-').replace(/^-|-$/g,'')||'Finchboard';
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
export function downloadOriginal(doc){if(!doc.originalFile)throw Error('Original file is unavailable for this older import.');download(doc.originalFile,doc.name);}
function documentParts(doc){
  const parts=(doc.sections||[]).map(s=>({title:s.title,text:String(s.text||'')}));
  for(const t of doc.tables||[])parts.push({title:t.name,text:[t.headers,...t.rows].map(r=>r.map(v=>String(v??'')).join('  |  ')).join('\n')});
  return parts;
}
export async function downloadDocument(doc){
  const parts=documentParts(doc),name=filename(doc.name)+'-updated';
  if(doc.ext==='.docx'){
    const children=[];for(const p of parts){children.push(new Paragraph({text:p.title||'Section',heading:HeadingLevel.HEADING_2}));for(const line of p.text.split('\n'))children.push(new Paragraph(line));}
    const blob=await Packer.toBlob(new Document({sections:[{children}]}));download(blob,name+'.docx');return;
  }
  if(doc.ext==='.pptx'){
    const deck=new PptxGenJS();deck.layout='LAYOUT_WIDE';
    for(const p of parts){const chunks=p.text.match(/[\s\S]{1,1000}/g)||[''];for(const [i,chunk] of chunks.entries()){
      const slide=deck.addSlide();slide.addText((p.title||'Section')+(i?' (continued)':''),{x:.6,y:.4,w:12,h:.5,fontSize:24,bold:true,color:'302450'});
      slide.addText(chunk,{x:.6,y:1.2,w:12,h:5.7,fontSize:16,breakLine:false,fit:'shrink',color:'242343'});
    }}
    const blob=await deck.write({outputType:'blob'});download(blob,name+'.pptx');return;
  }
  if(doc.ext==='.pdf'){
    const pdf=new jsPDF({unit:'mm',format:'a4'});let y=18;
    const write=(value,size)=>{pdf.setFontSize(size);const plain=String(value||'').replace(/₹/g,'INR ').replace(/[^\x20-\x7E\n]/g,' ');
      for(const line of pdf.splitTextToSize(plain,180)){if(y>277){pdf.addPage();y=18;}pdf.text(line,15,y);y+=size*.43+2;}};
    for(const p of parts){write(p.title,15);write(p.text,10);y+=3;}pdf.save(name+'.pdf');return;
  }
  throw Error('This document format cannot be exported.');
}
export function downloadWorkbook(doc){
  const book=XLSX.utils.book_new(),used=new Set();
  for(const [i,t] of (doc.tables||[]).entries()){
    const base=String(t.name||'Sheet '+(i+1)).replace(/[\\/?*\[\]:]/g,'_').slice(0,27)||'Sheet';let name=base,n=1;
    while(used.has(name)){name=base.slice(0,26)+'_'+n++;}used.add(name);
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([t.headers,...t.rows]),name);
  }
  if(!book.SheetNames.length)throw Error('This document has no tables to export.');
  const bytes=XLSX.write(book,{type:'array',bookType:'xlsx'});
  download(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),filename(doc.name)+'-updated.xlsx');
}
export function downloadDashboard(root,title){
  const pdf=new jsPDF({unit:'mm',format:'a4'}),plain=s=>String(s??'').replace(/₹/g,'INR ').replace(/[–—]/g,'-').replace(/[^\x20-\x7E]/g,' ').replace(/\s+/g,' ').trim();
  let y=20;const margin=15,width=180;
  function page(){pdf.addPage();y=20;}
  function need(h){if(y+h>278)page();}
  function text(value,size=10,color='#34304b',bold=false){pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);const lines=pdf.splitTextToSize(plain(value),width);for(const line of lines){need(size*.43+2);pdf.text(line,margin,y);y+=size*.43+2;}}
  pdf.setFillColor('#302450');pdf.rect(0,0,210,11,'F');
  text('FINCHBOARD  /  DASHBOARD REPORT',9,'#6551b7',true);text(title,20,'#242343',true);text('Generated '+new Date().toLocaleString(),9,'#666681');y+=4;
  const notice=root.querySelector('.board-notice,.board-notice')?.textContent;if(notice){text(notice,10);y+=3;}
  const controls=[...root.querySelectorAll('select')].filter(s=>s.offsetParent!==null&&s.value!=='*').map(s=>s.selectedOptions[0]?.textContent).filter(Boolean);
  if(controls.length){text('View settings: '+controls.join(' | '),9,'#666681');y+=3;}
  const cards=[...root.querySelectorAll('.kpi-card')];
  for(const c of cards){need(12);pdf.setFillColor('#f0edff');pdf.roundedRect(margin,y-4,width,11,2,2,'F');pdf.setFontSize(10);pdf.setTextColor('#302450');pdf.text(plain(c.innerText),margin+3,y+2);y+=14;}
  y+=3;
  for(const canvas of root.querySelectorAll('canvas')){
    if(!canvas.width||!canvas.height)continue;
    const panel=canvas.closest('article'),heading=panel?.querySelector('h2')?.textContent||'Chart';
    const h=Math.min(75,width*canvas.height/canvas.width),w=Math.min(width,h*canvas.width/canvas.height);need(h+14);text(heading,12,'#302450',true);
    try{pdf.addImage(canvas.toDataURL('image/png'),'PNG',margin,y,w,h);}catch{ text('Chart image unavailable.',9); }
    y+=h+7;
  }
  const findings=root.querySelector('.findings');if(findings){need(15);text('Data notes',13,'#302450',true);for(const li of findings.querySelectorAll('li'))text('- '+li.textContent,10);y+=3;}
  const table=root.querySelector('table');if(table){need(15);text('Visible records',13,'#302450',true);
    for(const row of [...table.rows].slice(0,26)){const cells=[...row.cells].filter(c=>!c.querySelector('button')).map(c=>c.textContent);if(cells.length)text(cells.join('  |  '),8);}}
  const count=pdf.getNumberOfPages();for(let i=1;i<=count;i++){pdf.setPage(i);pdf.setFontSize(8);pdf.setTextColor('#77778b');pdf.text(`Finchboard  |  ${i} / ${count}`,margin,289);}
  pdf.save(filename(title)+'-dashboard.pdf');
}
