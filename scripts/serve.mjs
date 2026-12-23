import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const allowed=new Set(['/', '/index.html','/style.css','/app.mjs','/src/solver.mjs','/src/solver-worker.mjs']);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 let p;try{p=new URL(req.url,'http://127.0.0.1').pathname}catch{res.writeHead(400).end();return}
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
 if(!allowed.has(p)){res.writeHead(404).end();return}
 try{
  const f=path.join(root,p==='/'?'index.html':p.slice(1)),data=await fs.readFile(f);
  res.writeHead(200,{'Content-Type':mime[path.extname(f)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
  res.end(req.method==='HEAD'?undefined:data)
 }catch{res.writeHead(500).end()}
});
server.listen(Number(process.env.PORT??4178),'127.0.0.1',()=>console.log('TimeWeave http://127.0.0.1:'+server.address().port));
