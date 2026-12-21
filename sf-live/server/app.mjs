import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdirSync,existsSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import helmet from 'helmet';
import {initAccounts,fail} from './accounts.mjs';
import {newSQL,writeSQL,readSQL,validateChange,decode} from './workspace.mjs';
const root=fileURLToPath(new URL('../public/studio/',import.meta.url));
// Browsers may keep the previous release's JS/CSS for hours. Compute the URLs
// once per process so a fresh HTML request always loads the matching files.
function pageHTML(file){
 return readFileSync(resolve(root,file),'utf8').replace(
  /\b(src|href)="(\/?[\w./-]+\.(?:js|css))"/g,(_,attr,url)=>{
   const asset=readFileSync(resolve(root,url.replace(/^\//,'')));
   const version=createHash('sha256').update(asset).digest('hex').slice(0,16);
   return attr+'="'+url+'?v='+version+'"';
  }
 );
}
const storefront=pageHTML('studio.html'),staff=pageHTML('admin/index.html');
const cleanError=(res,status,error)=>res.status(status).json({error});
export function createApp(options) {
 const {dbPath,origin,legacyDir,aliases=[]}=options;
 const site=new URL(origin);
 if(site.origin!==origin||!(site.protocol==='https:'||['127.0.0.1','localhost'].includes(site.hostname)))throw Error('Provide an HTTPS site origin');
 if(dbPath!==':memory:')mkdirSync(dirname(dbPath),{recursive:true,mode:0o700});
 const db=new DatabaseSync(dbPath);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS studios(owner TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,revision INTEGER NOT NULL,snapshot TEXT NOT NULL,modified INTEGER NOT NULL)');
 const app=express();
 app.disable('x-powered-by');
 app.set('trust proxy',1);
 app.get('/healthz',(_req,res)=>res.json({ok:db.prepare('SELECT 1 AS n').get().n===1}));
 const g='https://accounts.google.com';
 app.use(helmet({
  crossOriginOpenerPolicy:{policy:'same-origin-allow-popups'},
  referrerPolicy:{policy:'strict-origin-when-cross-origin'},
  contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'",g],styleSrc:["'self'","'unsafe-inline'",g,'https://fonts.googleapis.com'],imgSrc:["'self'",'data:','blob:','https:'],fontSrc:["'self'","https://fonts.gstatic.com",'data:'],frameSrc:[g],frameAncestors:["'none'"],connectSrc:["'self'",g],formAction:["'self'"],upgradeInsecureRequests:site.protocol==='https:'?[]:null}},
  strictTransportSecurity:site.protocol==='https:'?{maxAge:15552000,includeSubDomains:false}:false
 }));
 app.use((req,res,next)=>{
  const host=req.headers.host?.toLowerCase();
  if(host!==site.host){
   if(aliases.includes(host)&&req.method==='GET')return res.redirect(302,origin+req.originalUrl);
   return cleanError(res,400,'Use the main site address.');
  }
  next();
 });
 app.use('/api',(req,res,next)=>{
  res.setHeader('Cache-Control','no-store, private');res.vary('Cookie');
  const source=req.get('Sec-Fetch-Site');
  if(source&&source!=='same-origin'&&source!=='none')return cleanError(res,403,'Invalid request origin.');
  if(req.method!=='GET'){
   if(req.get('Origin')!==origin||req.get('X-Studio')!=='private-v2')return cleanError(res,403,'Invalid request origin.');
   if(!req.is('application/json'))return cleanError(res,415,'Use JSON.');
  }
  next();
 });
 app.use('/api/auth',express.json({limit:24000}));
 initAccounts(app,db,options);
 app.use('/api/studio',(req,res,next)=>{
  if(!req.uid)return cleanError(res,401,'Sign in to continue.');
  next();
 },express.json({limit:900000}));
 const [getState,createState,saveState]=[readSQL,newSQL,writeSQL].map(sql=>db.prepare(sql.replace('studios','profile_studios')));
 const read=id=>decode(getState.get(id));
 app.get('/api/studio',(req,res)=>res.json(read(req.pid)));
 const guard=db.prepare("SELECT 1 FROM sessions s JOIN profiles p ON p.id=coalesce(s.profileId,s.userId) AND p.accountId=s.userId WHERE s.sid=? AND s.expires>? AND p.id=? AND p.status NOT IN ('suspended','rejected')");
 app.put('/api/studio',(req,res)=>{
  if(!guard.get(req.login.sid,Date.now(),req.pid))fail(403,'Profile no longer available.');
  const input=req.body;
  const current=read(req.pid);
  let reason;
  try{reason=validateChange(input,current)}catch{fail(400,'Invalid studio data.')}
  if(reason)fail(...reason);
  const s=input.state;
  if(s.member||s.profiles?.length||Object.hasOwn(s,'__proto__')||Object.hasOwn(s,'constructor'))fail(422,'Profile data must be updated from your account.');
  const body=JSON.stringify(s);
  const saved=current.revision===0?createState.run(req.pid,body,Date.now()):saveState.run(body,Date.now(),req.pid,current.revision);
  if(!saved.changes)fail(409,'Another tab saved changes first. Reload and try again.');
  res.json({revision:current.revision+1});
 });
 app.use('/api',(_req,res)=>cleanError(res,404,'Unknown endpoint.'));
 const redirects={login:'signin',signin:'signin',register:'register',signup:'register',account:'account',profile:'account',services:'services',appointments:'activity',calendar:'activity',membership:'membership',shop:'shop',network:'network',instructors:'instructors',chairs:'chairs','user/account':'account','user/home':'home','user/booking':'services','user/appointments':'activity','user/cart':'shop','user/services':'services','website/login':'signin','website/register':'register',studio:'home',dashboard:'account'};
 for(const [path,page] of Object.entries(redirects))app.get('/'+path,(_req,res)=>res.redirect('/#'+page));
 // Resolve public bookmarks before the legacy owner's static fallback.
 const publicPages={
  home:'home','index.html':'home',website:'home','website/index.html':'home',
  'website/home':'home','website/services':'services','website/salons':'services',
  'website/freelancers':'services','website/about':'about','website/contact':'contact',
  'website/membership':'membership','website/shop':'shop'
 };
 for(const [path,page] of Object.entries(publicPages)){
  app.get('/'+path,(req,res)=>{
   const query=new URL(req.originalUrl,origin).search;
   res.set('Cache-Control','no-store').redirect('/'+query+'#'+page);
  });
 }
 const staffPage=(_req,res)=>res.set({'Cache-Control':'no-store, private','X-Robots-Tag':'noindex, nofollow'}).type('html').send(staff);
 app.get(['/admin','/admin/index.html'],staffPage);
 app.get('/admin/:area([a-zA-Z-]+)',(req,res)=>res.redirect('/admin#'+req.params.area.toLowerCase()));
 app.get('/admin/*/*',(_req,res)=>res.redirect('/admin'));
 app.get(['/', '/studio.html'],(_req,res)=>res.set('Cache-Control','no-cache').type('html').send(storefront));
 app.use(express.static(root,{index:false,maxAge:0,dotfiles:'ignore'}));
 if(legacyDir&&existsSync(resolve(legacyDir,'index.html'))){
  app.use(express.static(legacyDir,{index:false,maxAge:0,dotfiles:'ignore'}));
  app.get(['/website/*','/demo'],(_req,res)=>res.sendFile(resolve(legacyDir,'index.html')));
 }
 app.get('*',(req,res)=>req.path.includes('.')?res.sendStatus(404):res.redirect('/#account'));
 app.use((err,_req,res,_next)=>{
  if(res.headersSent)return res.end();
  if(err.httpStatus)return cleanError(res,err.httpStatus,err.message);
  if(err.status===400||err.status===413)return cleanError(res,err.status,'Invalid request body.');
  console.error('request_error',err.code||err.name);
  cleanError(res,500,'An unexpected error occurred. Try again later.');
 });
 return {app,close:()=>db.close()};
}
