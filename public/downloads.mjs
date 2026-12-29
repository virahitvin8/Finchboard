let modulePromise;
export async function exportAction(action,...args){
  if(!modulePromise){const url=new URL('./export.js',document.baseURI).href;modulePromise=import(url).catch(e=>{modulePromise=null;throw e;});}
  const exports=await modulePromise;return exports[action](...args);
}
