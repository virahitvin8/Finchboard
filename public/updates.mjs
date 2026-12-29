export function setupUpdates(){
  const button=document.getElementById('updateApp'),version=document.getElementById('appVersion');
  if(!('serviceWorker' in navigator)||!window.isSecureContext)return;
  let requested=false,registration;
  const show=()=>{button.hidden=false;};
  button.onclick=()=>{
    if(document.querySelector('dialog[open]')&&!confirm('Reload the app and discard unsaved dialog changes?'))return;
    requested=true;button.disabled=true;
    if(registration?.waiting)registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});else location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(requested)location.reload();else if(navigator.serviceWorker.controller&&hadController)show();});
  const hadController=Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register(new URL('./sw.js',document.baseURI),{scope:'./',updateViaCache:'none'}).then(reg=>{
    registration=reg;if(reg.waiting)show();
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)show();});});
    const check=()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});};
    document.addEventListener('visibilitychange',check);setInterval(check,60*60*1000);
  }).catch(e=>console.warn('Update registration unavailable',e));
  fetch('./version.json').then(r=>r.ok?r.json():null).then(v=>{if(v?.version)version.textContent=' · Release '+v.version;}).catch(()=>{});
  describeStorage();
}
export async function describeStorage(){
  const note=document.getElementById('privacyNote');if(!navigator.storage?.persisted)return;
  try{const persistent=await navigator.storage.persisted();note.textContent=persistent?'Workspace storage is persistent on this device. Keep exports for backup.':'Workspace storage is on this device. Browser settings may clear it. Keep exports for backup.';}catch{}
}
