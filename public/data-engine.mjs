const clean=s=>String(s??'').trim();
export const pretty=s=>clean(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').replace(/^./,c=>c.toUpperCase());
export function numeric(v){
  if(typeof v==='number')return Number.isFinite(v)?v:null;
  const s=clean(v).replace(/^[₹$€£]\s*/,'').replace(/\s*%$/,'');
  if(!/^[+-]?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;
  const n=Number(s.replaceAll(',',''));return Number.isFinite(n)?n:null;
}
const timeName=/^(date|month|week|quarter|year|period|time|season|day|timestamp)(?:\s*(?:number|no|start|end))?$/i;
const rateName=/rate|ratio|percent|pct|margin|share|score|index|average|mean|retention|roi|rainfall|temperature|concentration|density|humidity|per hectare|\/ha\b/i;
const amountName=/revenue|sales|profit|cost|expense|cash|spend|count|customers|leads|conversions|units|volume|yield|amount|quantity|hectares|orders|investment/i;
export function profile(table,overrides={}){
  const rows=table.rows||[], headers=table.headers||[];
  return headers.map((name,i)=>{
    let count=0,numbers=0,dates=0,min=Infinity,max=-Infinity,total=0;
    const distinct=new Set();
    for(const row of rows){const v=row[i],s=clean(v);if(!s)continue;count++;if(distinct.size<5000)distinct.add(s);
      if(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(s)&&!Number.isNaN(Date.parse(s)))dates++;
      const n=numeric(v);if(n!=null){numbers++;total+=n;min=Math.min(min,n);max=Math.max(max,n);}
    }
    let role='text';
    if(count && (dates/count>.8 || (timeName.test(pretty(name))&&distinct.size<=Math.max(100,count*.95))))role='time';
    else if(/(?:^|[ _-])(id|code|zip|pin|postal)(?:$|[ _-])/i.test(name)||/Id$/.test(name))role='identifier';
    else if(count&&numbers/count>=.85)role='measure';
    else if(count&&distinct.size<=Math.max(30,Math.sqrt(count)*2))role='category';
    const override=overrides[i]||{};role=override.role||role;
    const aggregation=override.aggregation||(rateName.test(name)?'mean':amountName.test(name)?'sum':'mean');
    return {index:i,name,role,aggregation,count,missing:rows.length-count,distinct:distinct.size,numericCount:numbers,min:numbers?min:null,max:numbers?max:null,mean:numbers?total/numbers:null};
  });
}
export function aggregate(rows,index,method='sum'){
  if(index<0)return rows.length;
  let count=0,sum=0,min=Infinity,max=-Infinity;
  for(const r of rows){const n=numeric(r[index]);if(n==null)continue;count++;sum+=n;min=Math.min(min,n);max=Math.max(max,n);}
  if(!count)return null;
  return method==='mean'?sum/count:method==='min'?min:method==='max'?max:method==='count'?count:sum;
}
export function grouped(rows,group,measure,method){
  const groups=new Map();for(const r of rows){const key=clean(r[group])||'(blank)';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  return [...groups].map(([key,rs])=>({key,value:aggregate(rs,measure,method),count:rs.length}));
}
export function histogram(rows,index,bins=8){
  const values=rows.map(r=>numeric(r[index])).filter(v=>v!=null);if(!values.length)return [];
  let min=Infinity,max=-Infinity;for(const v of values){min=Math.min(min,v);max=Math.max(max,v);}
  if(min===max)return [{key:String(min),value:values.length}];
  const width=(max-min)/bins,out=Array.from({length:bins},(_,i)=>({key:`${+(min+i*width).toPrecision(4)} – ${+(min+(i+1)*width).toPrecision(4)}`,value:0}));
  for(const v of values)out[Math.min(bins-1,Math.floor((v-min)/width))].value++;
  return out;
}
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
function monthIndex(s){const v=clean(s).toLowerCase().replace(/\.$/,'');return v.length>=3?months.findIndex(m=>m===v||m.slice(0,3)===v):-1;}
export function periodCompare(a,b){
  const x=monthIndex(a),y=monthIndex(b);if(x>=0&&y>=0)return x-y;
  return String(a).localeCompare(String(b),undefined,{numeric:true});
}
export function derivedRatios(table,rows){
  const names=table.headers.map(h=>pretty(h).toLowerCase().replace(/[^a-z0-9]/g,''));
  const recipes=[['Retained / customers',['retainedcustomers','retained'],['customers','totalcustomers']],
    ['Conversions / leads',['conversions','convertedleads'],['leads','totalleads']],
    ['Profit margin',['profit','netprofit'],['revenue','sales']],
    ['Profit / cost',['profit','netprofit'],['cost','totalcost','expenses']]];
  return recipes.flatMap(([label,a,b])=>{
    const i=names.findIndex(n=>a.includes(n)),j=names.findIndex(n=>b.includes(n));if(i<0||j<0)return [];
    let top=0,bottom=0,count=0;for(const r of rows){const x=numeric(r[i]),y=numeric(r[j]);if(x==null||y==null)continue;top+=x;bottom+=y;count++;}
    return count&&bottom!==0?[{label,value:100*top/bottom,count}]:[];
  });
}
export function makeTable(name,headers,rows){
  const p=profile({headers,rows});
  const metrics=p.filter(x=>x.numericCount>0&&x.numericCount>=x.count*.85).map(x=>({column:x.index,label:x.name,count:x.numericCount,sum:aggregate(rows,x.index),min:x.min,max:x.max}));
  return {name,headers,rows,metrics};
}
export function csvText(table){
  const escape=v=>{let s=String(v??'');if(/^[=+@\t\r]/.test(s)&&typeof v!=='number')s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
  return [table.headers,...table.rows].map(r=>r.map(escape).join(',')).join('\r\n');
}
