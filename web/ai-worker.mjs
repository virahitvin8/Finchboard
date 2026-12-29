import {pipeline,env} from '@huggingface/transformers';

env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths=new URL('./ai-runtime/',self.location.href).href;
const examples={
  time:['date month year week quarter time period'],
  category:['group category region product channel department type'],
  identifier:['unique identifier customer id reference code postal number'],
  rate:['percentage rate ratio margin retention conversion return on investment'],
  amount:['total revenue sales cost profit number of customers quantity rainfall volume']
};
let extractor;
const cosine=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
self.onmessage=async({data})=>{
  try{
    if(!extractor){self.postMessage({status:'Loading open model…'});
      extractor=await pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{dtype:'q8',device:'wasm'});}
    const names=Object.keys(examples),headers=data.headers.slice(0,64);
    const tensor=await extractor([...Object.values(examples).flat(),...headers.map(h=>'Data column: '+h)],{pooling:'mean',normalize:true});
    const vectors=tensor.tolist(),refs=vectors.slice(0,names.length);
    const suggestions=headers.map((name,i)=>{
      const scores=refs.map((v,j)=>({kind:names[j],score:cosine(v,vectors[names.length+i])})).sort((a,b)=>b.score-a.score);
      return {name,...scores[0]};
    });
    self.postMessage({suggestions});
  }catch(e){self.postMessage({error:e.message||'Local model failed to load.'});}
};
