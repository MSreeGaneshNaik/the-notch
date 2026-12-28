// Shared by the page tests: serves web/ to a browser and holds the pretend Mac (mock.js and mock/*.js)
import {createRequire} from 'module';import {execSync} from 'child_process';import fs from 'fs';import path from 'path';import http from 'http';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(import.meta.url)(execSync('npm root -g').toString().trim()+'/playwright')}
const root=path.resolve(import.meta.dirname,'..'),types={html:'text/html',js:'text/javascript',css:'text/css'};
const srv=http.createServer((q,r)=>{const f=path.join(root,'web',decodeURIComponent(new URL(q.url,'http://x').pathname));if(!f.startsWith(root+'/web/')||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[f.split('.').pop()]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(0);
export const base=`http://127.0.0.1:${srv.address().port}/index.html`,b=await pw.chromium.launch();
export const mocks=['mock.js',...fs.readdirSync(root+'/test/mock').filter(f=>f.endsWith('.js')).map(f=>'mock/'+f)].map(f=>fs.readFileSync(`${root}/test/${f}`,'utf8')).join('\n');
export const end=async bad=>{await b.close();srv.close();process.exit(bad)};
