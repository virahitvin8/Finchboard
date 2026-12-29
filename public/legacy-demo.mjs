const headers=['season','category','company','revenue','profit'];
const rows=[['1','Food','Example A','120','14'],['1','Software','Example B','85','-8'],['2','Food','Example C','160','22'],['2','Software','Example D','130','19'],['3','Health','Example E','95','7'],['4','Food','Example F','180','27'],['5','Health','Example G','145','18']];
export function isLegacySample(doc){
  const t=doc?.tables?.[0];
  return doc?.name==='Finchboard sample.csv'&&doc.tables?.length===1&&t?.headers?.length===headers.length&&
    headers.every((v,i)=>String(t.headers[i])===v)&&t.rows?.length===rows.length&&
    rows.every((r,i)=>t.rows[i]?.length===r.length&&r.every((v,j)=>String(t.rows[i][j]??'')===v));
}
