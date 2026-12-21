import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.mjs';

async function fixture(t) {
 const legacyDir=mkdtempSync(join(tmpdir(),'sf-pages-'));
 writeFileSync(join(legacyDir,'index.html'),'<title>Legacy demo</title>');
 const server=createServer().listen(0,'127.0.0.1');
 await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const instance=createApp({origin,legacyDir,dbPath:':memory:'});
 server.on('request',instance.app);
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve));
  instance.close();
  rmSync(legacyDir,{recursive:true,force:true});
 });
 return (path)=>fetch(new URL(path,origin),{redirect:'manual'});
}

test('public bookmarks open the storefront, while the owner demo and policies remain separate',async t=>{
 const get=await fixture(t);
 const pages={
  '/index.html':'home','/home':'home','/website':'home','/website/':'home',
  '/website/index.html':'home','/website/home':'home','/website/about':'about',
  '/website/contact':'contact','/website/services':'services','/website/shop':'shop',
  '/website/membership':'membership','/website/freelancers':'services','/website/salons':'services',
  '/website/register':'register','/website/login':'signin'
 };
 for(const [path,hash] of Object.entries(pages)){
  const r=await get(path);
  assert.equal(r.status,302,path);
  assert.equal(r.headers.get('location'),'/#'+hash,path);
 }
 const referral=await get('/website?utm_source=campaign');
 assert.equal(referral.headers.get('location'),'/?utm_source=campaign#home');
 for(const path of ['/demo','/website/privacy']){
  assert.equal(await (await get(path)).text(),'<title>Legacy demo</title>');
 }
});

test('storefront and staff entry pages always request the matching script and stylesheet versions',async t=>{
 const get=await fixture(t);
 for(const path of ['/','/admin']){
  const r=await get(path);
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),path==='/'?/no-cache/:/no-store/);
  const html=await r.text();
  const assets=[...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)];
  assert.ok(assets.length>=4);
  for(const [,url] of assets){
   const resource=await get(url);
   assert.equal(resource.status,200,url);
   const v=createHash('sha256').update(await resource.bytes()).digest('hex').slice(0,16);
   assert.ok(url.endsWith('?v='+v),url);
  }
 }
});
