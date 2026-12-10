import http from 'node:http';
import os from 'node:os';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {api,seed,authorizeMedia} from './src/core.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const data=resolve(process.env.DATA_DIR||resolve(os.tmpdir(),'weiai-data'));await mkdir(resolve(data,'media'),{recursive:true});
const stateFile=resolve(data,'state.json');let state;
try{state=JSON.parse(await readFile(stateFile,'utf8'))}catch{state=await seed(process.env.WEIAI_DEMO_PASSWORD||'WeiaiPlaza2026!');await writeFile(stateFile,JSON.stringify(state))}
let queue=Promise.resolve();
const store={read:async()=>state,update(fn){const task=queue.then(async()=>{const result=await fn(state);await writeFile(stateFile,JSON.stringify(state));return result});queue=task.catch(()=>{});return task}};
const media={put:async(id,bytes)=>writeFile(resolve(data,'media',id),bytes)};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4'};
const server=http.createServer(async(req,res)=>{
 try{
  const proto=(req.headers['x-forwarded-proto']||'http').split(',')[0].trim(),origin=proto+'://'+req.headers.host,url=new URL(req.url,origin);let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>7*1024*1024){res.writeHead(413);res.end();return}chunks.push(chunk)}
  const request=new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
  let response=await api(request,store,media);
  if(!response){let path=decodeURIComponent(url.pathname);let file;
   if(path.startsWith('/media/')){const id=path.slice(7);if(!/^[\w.-]+$/.test(id)||!await authorizeMedia(request,store,id)){response=new Response('Forbidden',{status:403})}else file=resolve(data,'media',id)}
   else file=resolve(root,'public',path==='/'?'index.html':'.'+path);
   if(!response){if(!file.startsWith(resolve(root,'public')+'/')&&!file.startsWith(resolve(root,'public')+'\\')&&!path.startsWith('/media/')){response=new Response('Forbidden',{status:403})}else try{response=new Response(await readFile(file),{headers:{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':path.startsWith('/media/')?'private, no-store':'no-cache'}})}catch{response=new Response('Not found',{status:404})}}
  }
  res.writeHead(response.status,Object.assign(Object.fromEntries(response.headers),{'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'"}));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(e){console.error(e);res.writeHead(500);res.end('Server error')}
});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Listening on http://0.0.0.0:'+(process.env.PORT||3000)));
