import {randomBytes,randomUUID,createHash,timingSafeEqual,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {verifyGoogle as verify} from './google.mjs';
const derive=promisify(scrypt);
const roles=['Client','Professional','Salon','School','Instructor'];
const publicFields='id,name,email,role,status,specialty,area,bio,provider,code,createdAt';
const key=()=>randomBytes(32).toString('base64url');
const digest=x=>createHash('sha256').update(x).digest('hex');
export const fail=(status,message)=>{throw Object.assign(new Error(message),{httpStatus:status})};
const check=(ok,status=400,message='Check the information provided.')=>{if(!ok)fail(status,message)};
const wrap=f=>(req,res,next)=>Promise.resolve().then(()=>f(req,res)).catch(next);
function text(v,max,min=0) {
 if(v===undefined && !min)return '';
 check(typeof v==='string');
 v=v.trim().normalize('NFC');
 check(v.length<=max && v.length>=min && !/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v));
 return v;
}
function mailbox(val) {
 const v=text(val,254,3).toLowerCase();
 check(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v),400,'Enter a valid email address.');
 return v;
}
function details(b,role){
 check(roles.includes(role),400,'Choose an account type.');
 const name=text(b.name,80,2);
 const specialty=text(b.specialty,80,role==='Client'?0:2);
 const area=text(b.area,80);
 check(!/[\n\r\t]/.test(name+area+specialty));
 return [name,specialty,area,text(b.bio,500)];
}
let hashing=0;
async function stretch(pw,salt){
 check(typeof pw==='string'&&pw.length<=128&&pw.length>0,400,'Enter your password.');
 check(hashing<4,429,'Please try again in a moment.');
 hashing++;
 try{return await derive(pw,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})}
 finally{hashing--}
}
export function initAccounts(app,db,{origin,googleClientId='',verifyGoogle=verify,reviewers=[]}){
 const secure=origin.startsWith('https:');
 const cookie=secure?'__Host-sfactory':'sf_local';
 const opts={httpOnly:true,secure,sameSite:'lax',path:'/'};
 const ten=600000,week=604800000;
 const clientId=/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(googleClientId)?googleClientId:'';
 db.exec('CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE COLLATE NOCASE,name TEXT NOT NULL,role TEXT NOT NULL,status TEXT NOT NULL,specialty TEXT NOT NULL,area TEXT NOT NULL,bio TEXT NOT NULL,provider TEXT NOT NULL,code TEXT NOT NULL UNIQUE,createdAt INTEGER NOT NULL,googleSub TEXT UNIQUE,passwordHash BLOB,salt BLOB);'+
 'CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, userId TEXT REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL,nonce TEXT,issued INTEGER,googleInfo TEXT);'+
 'CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);'+
 'CREATE TABLE IF NOT EXISTS reviews_log (account TEXT, reviewer TEXT, outcome TEXT, reviewedAt INTEGER);');
 const run=(s,...p)=>db.prepare(s).run(...p);
 const one=(s,...p)=>db.prepare(s).get(...p);
 const read=id=>one('SELECT '+publicFields+' FROM accounts WHERE id=?',id);
 const byMail=email=>one('SELECT * FROM accounts WHERE email=?',email);
 const bySub=sub=>one('SELECT * FROM accounts WHERE googleSub=?',sub);
 const allowed=id=>reviewers.length>0&&reviewers.includes(one('SELECT googleSub FROM accounts WHERE id=?',id)?.googleSub);
 function user(id){return {...read(id),reviewer:allowed(id)}}
 function session(req,res,id=null){
  const token=key(),sid=digest(token),ms=id?week:3*ten;
  if(req.login)run('DELETE FROM sessions WHERE sid=?',req.login.sid);
  const s={sid,userId:id,expires:Date.now()+ms,nonce:key(),issued:Date.now()};
  run('INSERT INTO sessions(sid,userId,expires,nonce,issued) VALUES(?,?,?,?,?)',sid,id,s.expires,s.nonce,s.issued);
  res.cookie(cookie,token,{...opts,maxAge:ms});
  req.login=s;return s;
 }
 const limits=new Map();
 function limit(bucket,max,windowMs=ten){
  const k=digest(bucket);
  let rec=limits.get(k);
  if(!rec||rec.until<Date.now())limits.set(k,rec={count:0,until:Date.now()+windowMs});
  check(++rec.count<=max,429,'Too many attempts. Please wait before trying again.');
 }
 let sweep=0;
 app.use('/api',(req,res,next)=>{
  const now=Date.now();
  if(now>sweep){
   run('DELETE FROM sessions WHERE expires<=?',now);
   for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
   sweep=now+60000;
  }
  const raw=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1);
  if(raw&&/^[\w-]{43}$/.test(raw))req.login=one('SELECT * FROM sessions WHERE sid=? AND expires>?',digest(raw),now);
  req.uid=req.login?.userId||null;
  if(req.get('X-Account')&&req.get('X-Account')!==(req.uid||'guest'))return res.status(401).json({error:'The signed-in account changed. Reload this page.'});
  next();
 });
 app.get('/api/auth/session',(req,res)=>{
  if(!req.login)limit('session'+req.ip,150);
  const s=req.login||session(req,res);
  if(!s.nonce||s.issued<Date.now()-ten){
   s.nonce=key();run('UPDATE sessions SET nonce=?,issued=? WHERE sid=?',s.nonce,Date.now(),s.sid);
  }
  res.json({user:req.uid?user(req.uid):null,googleClientId:clientId,nonce:s.nonce});
 });
 app.post('/api/auth/logout',(req,res)=>{
  if(req.login)run('DELETE FROM sessions WHERE sid=?',req.login.sid);
  res.clearCookie(cookie,opts);res.json({user:null});
 });
 const denied='Sign in again to continue.';
 const conflict='This email is already registered. Sign in using the original method.';
 function validSession(req){check(req.login&&one('SELECT sid FROM sessions WHERE sid=? AND expires>?',req.login.sid,Date.now()),401,denied)}
 function start(req,res,id,code=200){
  validSession(req);session(req,res,id);res.status(code).json({user:user(id)});
 }
 function create(req,res,email,profile,auth){
  validSession(req);
  const [name,specialty,area,bio]=profile;
  const id=randomUUID(),role=req.body.role;
  const status=role==='Client'?'active':'pending';
  const code='SF'+randomBytes(6).toString('hex').toUpperCase();
  const created=run('INSERT OR IGNORE INTO accounts ('+publicFields+',googleSub,passwordHash,salt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,name,email,role,status,specialty,area,bio,auth.sub?'google':'email',code,Date.now(),auth.sub||null,auth.hash||null,auth.salt||null);
  check(created.changes,409,conflict);
  start(req,res,id,201);
 }
 app.use('/api/auth',(req,res,next)=>{
  if(req.method!=='POST')return res.status(405).json({error:'Invalid method.'});
  check(req.login,401,'Session expired. Reload this page to continue.');
  check(!req.uid||['/profile','/review'].includes(req.path),409,'Sign out before switching accounts.');
  if(!req.uid)limit('auth'+req.ip,55);
  next();
 });
 app.post('/api/auth/register',wrap(async(req,res)=>{
  const b=req.body,profile=details(b,b.role),email=mailbox(b.email);
  check(typeof b.password==='string'&&b.password.length>=12&&b.password.length<=128&&b.password.trim().length>0,400,'Choose a password with 12 to 128 characters.');
  limit('register'+req.ip,18,3600000);
  check(!byMail(email),409,conflict);
  const salt=randomBytes(16),hash=await stretch(b.password,salt);
  create(req,res,email,profile,{salt,hash});
 }));
 app.post('/api/auth/login',wrap(async(req,res)=>{
  const email=mailbox(req.body.email);
  limit('login'+email,12);
  const a=byMail(email);
  const hashed=await stretch(req.body.password,a?.salt||randomBytes(16));
  check(a?.passwordHash&&timingSafeEqual(hashed,a.passwordHash),401,'Check your email and password or use your original sign-in method.');
  start(req,res,a.id);
 }));
 app.post('/api/auth/google',wrap(async(req,res)=>{
  check(clientId,503,'Google sign-in is currently unavailable.');
  const s=req.login;
  check(s.nonce&&s.issued>=Date.now()-ten,401,'Please reopen sign-in to refresh Google.');
  check(run('UPDATE sessions SET nonce=NULL,googleInfo=NULL WHERE sid=? AND nonce=?',s.sid,s.nonce).changes,401,denied);
  let g;try{g=await verifyGoogle(req.body.credential,clientId,s.nonce)}catch{fail(401,'Google could not verify this sign-in. Try again.')}
  validSession(req);
  const existing=bySub(g.sub);
  if(existing)return start(req,res,existing.id);
  const email=mailbox(g.email);
  check(!byMail(email),409,conflict);
  const pending=session(req,res);
  run('UPDATE sessions SET googleInfo=?,expires=? WHERE sid=?',JSON.stringify({sub:g.sub,email}),Date.now()+ten,pending.sid);
  res.json({onboard:true,email,name:g.name||''});
 }));
 app.post('/api/auth/complete-google',(req,res)=>{
  check(req.login.googleInfo,401,'Please sign in with Google again.');
  const g=JSON.parse(req.login.googleInfo);
  create(req,res,g.email,details(req.body,req.body.role),{sub:g.sub});
 });
 app.post('/api/auth/profile',(req,res)=>{
  check(req.uid,401,denied);
  const me=read(req.uid);
  check(!['id','provider','email','role','status','code'].some(k=>Object.hasOwn(req.body,k)),400,'Your account type and sign-in details are protected.');
  const p=details(req.body,me.role);
  const status=me.role!=='Client'&&(me.name!==p[0]||me.specialty!==p[1])?'pending':me.status;
  run('UPDATE accounts SET name=?,specialty=?,area=?,bio=?,status=? WHERE id=?',...p,status,me.id);
  res.json({user:user(req.uid)});
 });
 app.get('/api/reviews',(req,res)=>{
  check(req.uid&&allowed(req.uid),403,'Reviewer access required.');
  const pending=db.prepare("SELECT id,name,role,specialty,area,createdAt FROM accounts WHERE status='pending' AND id<>? ORDER BY createdAt LIMIT 100").all(req.uid);
  res.json({pending});
 });
 app.post('/api/auth/review',(req,res)=>{
  check(req.uid&&allowed(req.uid),403,'Reviewer access required.');
  const {id}=req.body;
  check(typeof id==='string'&&id!==req.uid);
  check(run("UPDATE accounts SET status='active' WHERE id=? AND status='pending'",id).changes,409,'This application is no longer pending.');
  run('INSERT INTO reviews_log VALUES(?,?,?,?)',id,req.uid,'approved',Date.now());
  res.json({user:user(req.uid)});
 });
}

