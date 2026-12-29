import {makeTable,numeric} from './data-engine.mjs';

export function htmlTables(html){
  const dom=new DOMParser().parseFromString(html,'text/html');
  return [...dom.querySelectorAll('table')].flatMap((table,i)=>{
    const rows=[...table.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()));
    return rows.length>1?[makeTable('Document table '+(i+1),rows.shift(),rows)]:[];
  });
}
export function slideTables(xml,slide){
  const dom=new DOMParser().parseFromString(xml,'application/xml');
  return [...dom.getElementsByTagNameNS('*','tbl')].flatMap((table,i)=>{
    const rows=[...table.getElementsByTagNameNS('*','tr')].map(r=>[...r.getElementsByTagNameNS('*','tc')].map(c=>[...c.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(' ').trim()));
    return rows.length>1?[makeTable(`Slide ${slide} table ${i+1}`,rows.shift(),rows)]:[];
  });
}
// Conservative detection of aligned PDF rows containing numeric values.
export function pdfTable(items,page){
  const lines=[];
  for(const item of items){if(!item.str?.trim()||!item.transform)continue;
    const [, , , ,x,y]=item.transform;
    let line=lines.find(l=>Math.abs(l.y-y)<3);if(!line){line={y,cells:[]};lines.push(line);}line.cells.push({x,text:item.str.trim()});
  }
  lines.sort((a,b)=>b.y-a.y);for(const l of lines)l.cells.sort((a,b)=>a.x-b.x);
  for(let start=0;start<lines.length-2;start++){
    const anchor=lines[start].cells;if(anchor.length<2||anchor.length>20)continue;
    const matches=l=>l.cells.length===anchor.length&&l.cells.every((c,i)=>Math.abs(c.x-anchor[i].x)<10);
    const run=[lines[start]];for(let j=start+1;j<lines.length&&matches(lines[j]);j++)run.push(lines[j]);
    if(run.length<3||run.slice(1).filter(l=>l.cells.some(c=>numeric(c.text)!=null)).length<2)continue;
    return makeTable('Page '+page+' · detected table',anchor.map(c=>c.text),run.slice(1).map(l=>l.cells.map(c=>c.text)));
  }
  return null;
}
