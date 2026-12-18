import {randomBytes,randomUUID,createHash,timingSafeEqual,scrypt} from 'node:crypto';
import express from 'express';
import {initAdmin} from './admin.mjs';
import {promisify} from 'node:util';
import {verifyGoogle as verify} from './google.mjs';
const derive=promisify(scrypt);
const roles=['Client','Professional','Salon','School','Instructor','Mentor','Apprentice','Seller'];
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
export function initAccounts(app,db,{origin,googleClientId='',verifyGoogle=verify,reviewers=[],adminEmails=[]}){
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
 // Upgrade pre-existing single-profile accounts without losing their sign-in or bookings.
 const atomic=fn=>{
  db.exec('BEGIN IMMEDIATE');
  try{const out=fn();db.exec('COMMIT');return out}
  catch(e){db.exec('ROLLBACK');throw e}
 };
 const profileFields='id,name,role,status,specialty,area,bio,code,createdAt';
 atomic(()=>{
  const add=(table,column)=>{if(!db.prepare('PRAGMA table_info('+table+')').all().some(r=>r.name===column))
    db.exec('ALTER TABLE '+table+' ADD COLUMN '+column+' TEXT')};
  add('accounts','lastProfileId');
  add('sessions','profileId');
  add('sessions','method');
  add('sessions','verifiedEmail');
  add('sessions','staffGrant');
  db.exec(`
   CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY, accountId TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL, specialty TEXT NOT NULL,
    area TEXT NOT NULL, bio TEXT NOT NULL, code TEXT UNIQUE NOT NULL, createdAt INTEGER NOT NULL,
    UNIQUE(accountId,role)
   );
   INSERT OR IGNORE INTO profiles (accountId,${profileFields}) SELECT id,${profileFields} FROM accounts;
   CREATE TABLE IF NOT EXISTS profile_studios (
    owner TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE, revision INTEGER NOT NULL,
    snapshot TEXT NOT NULL, modified INTEGER NOT NULL
   );
   INSERT OR IGNORE INTO profile_studios SELECT owner,revision,snapshot,modified FROM studios;
   CREATE INDEX IF NOT EXISTS byReviewState ON profiles(status,createdAt);
  `);
 });
 const read=(account,id)=>one('SELECT '+profileFields+' FROM profiles WHERE accountId=? AND id=?',account,id);
 const byMail=email=>one('SELECT * FROM accounts WHERE email=?',email);
 const bySub=sub=>one('SELECT * FROM accounts WHERE googleSub=?',sub);
 function user(req){
  const a=one('SELECT email,provider FROM accounts WHERE id=?',req.uid);
  const profiles=db.prepare('SELECT '+profileFields+' FROM profiles WHERE accountId=? ORDER BY createdAt,id').all(req.uid);
  const current=profiles.find(p=>p.id===req.pid);
  check(current,401,'Please sign in again.');
  const adminRole=admin.roleFor(req);
  return {...current,...a,accountId:req.uid,profiles,reviewer:Boolean(adminRole),adminRole}
 }
 function session(req,res,id=null,method=null,verifiedEmail=null){
  const profileId=id?(one('SELECT lastProfileId FROM accounts WHERE id=?',id)?.lastProfileId||id):null;
  const token=key(),sid=digest(token),ms=id?week:3*ten;
  if(req.login)run('DELETE FROM sessions WHERE sid=?',req.login.sid);
  const s={sid,userId:id,profileId,method,expires:Date.now()+ms,nonce:key(),issued:Date.now()};
  s.verifiedEmail=verifiedEmail;
  s.staffGrant=method==='google'?admin.claim(id,verifiedEmail):null;
  run('INSERT INTO sessions(sid,userId,expires,nonce,issued,profileId,method,verifiedEmail,staffGrant) VALUES(?,?,?,?,?,?,?,?,?)',sid,id,s.expires,s.nonce,s.issued,profileId,method,s.verifiedEmail,s.staffGrant);
  res.cookie(cookie,token,{...opts,maxAge:ms});
  req.login=s;req.uid=id;req.pid=profileId;return s;
 }
 const limits=new Map();
 function limit(bucket,max,windowMs=ten){
  const k=digest(bucket);
  let rec=limits.get(k);
  if(!rec||rec.until<Date.now())limits.set(k,rec={count:0,until:Date.now()+windowMs});
  check(++rec.count<=max,429,'Too many attempts. Please wait before trying again.');
 }
 app.use('/api/admin',express.json({limit:24000}));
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
  req.pid=req.login?.profileId||req.uid;
  if(req.uid&&!read(req.uid,req.pid))fail(401,'Invalid account session.');
  if(req.get('X-Account')&&req.get('X-Account')!==(req.pid||'guest'))return res.status(401).json({error:'The signed-in account changed. Reload this page.'});
  next();
 });
 const admin=initAdmin(app,db,{roles,reviewers,adminEmails,atomic,check,run,one,text});
 const restricted=p=>p.status==='suspended'||p.status==='rejected';
 app.use('/api/studio',(req,res,next)=>{
  if(req.uid&&restricted(read(req.uid,req.pid))){
   if(req.method==='GET')return res.json({revision:0,state:null});
   fail(403,'This profile is unavailable.');
  }
  next();
 });
 app.get('/api/auth/session',(req,res)=>{
  if(!req.login)limit('session'+req.ip,150);
  const s=req.login||session(req,res);
  if(!s.nonce||s.issued<Date.now()-ten){
   s.nonce=key();run('UPDATE sessions SET nonce=?,issued=? WHERE sid=?',s.nonce,Date.now(),s.sid);
  }
  res.json({user:req.uid?user(req):null,googleClientId:clientId,nonce:s.nonce});
 });
 app.post('/api/auth/logout',(req,res)=>{
  if(req.login)run('DELETE FROM sessions WHERE sid=?',req.login.sid);
  res.clearCookie(cookie,opts);res.json({user:null});
 });
 const denied='Sign in again to continue.';
 const conflict='This email is already registered. Sign in using the original method.';
 function validSession(req){check(req.login&&one('SELECT sid FROM sessions WHERE sid=? AND expires>?',req.login.sid,Date.now()),401,denied)}
 function start(req,res,id,code=200,method='email',verifiedEmail=null){
  validSession(req);session(req,res,id,method,verifiedEmail);res.status(code).json({user:user(req)});
 }
 function create(req,res,email,profile,auth){
  validSession(req);
  const [name,specialty,area,bio]=profile;
  const id=randomUUID(),role=req.body.role;
  const status=role==='Client'?'active':'pending';
  const code='SF'+randomBytes(6).toString('hex').toUpperCase();
  atomic(()=>{
   const created=run('INSERT OR IGNORE INTO accounts ('+publicFields+',googleSub,passwordHash,salt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,name,email,role,status,specialty,area,bio,auth.sub?'google':'email',code,Date.now(),auth.sub||null,auth.hash||null,auth.salt||null);
  check(created.changes,409,conflict);
  run('INSERT INTO profiles(accountId,'+profileFields+') SELECT id,'+profileFields+' FROM accounts WHERE id=?',id);
  });
  start(req,res,id,201,auth.sub?'google':'email',auth.sub?email:null);
 }
 app.use('/api/auth',(req,res,next)=>{
  if(req.method!=='POST')return res.status(405).json({error:'Invalid method.'});
  check(req.login,401,'Session expired. Reload this page to continue.');
  check(!req.uid||['/profile','/review','/add-role','/switch-role','/link-google'].includes(req.path),409,'Sign out before switching accounts.');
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
 async function googleIdentity(req){
  check(clientId,503,'Google sign-in is currently unavailable.');
  const s=req.login;
  check(s.nonce&&s.issued>=Date.now()-ten,401,'Please reopen sign-in to refresh Google.');
  check(run('UPDATE sessions SET nonce=NULL,googleInfo=NULL WHERE sid=? AND nonce=?',s.sid,s.nonce).changes,401,denied);
  let g;try{g=await verifyGoogle(req.body.credential,clientId,s.nonce)}catch{fail(401,'Google could not verify this sign-in. Try again.')}
  validSession(req);
  return g;
 }
 app.post('/api/auth/google',wrap(async(req,res)=>{
  const g=await googleIdentity(req);
  const existing=bySub(g.sub);
  const email=mailbox(g.email);
  if(existing)return start(req,res,existing.id,200,'google',email);
  const adminPortal=req.body.adminPortal===true;
  if(adminPortal)check(admin.canEnroll(g.sub,email),403,'This Google account has no staff access.');
  check(!byMail(email),409,'This email is already registered. Sign in with your password, then connect Google in your account.');
  const pending=session(req,res);
  run('UPDATE sessions SET googleInfo=?,expires=? WHERE sid=?',JSON.stringify({sub:g.sub,email,adminPortal}),Date.now()+ten,pending.sid);
  res.json({onboard:true,email,name:g.name||''});
 }));
 app.post('/api/auth/complete-google',(req,res)=>{
  check(req.login.googleInfo,401,'Please sign in with Google again.');
  const g=JSON.parse(req.login.googleInfo);
  if(g.adminPortal)check(admin.canEnroll(g.sub,g.email),403,'This Google account has no staff access.');
  create(req,res,g.email,details(req.body,req.body.role),{sub:g.sub});
 });
 app.post('/api/auth/link-google',wrap(async(req,res)=>{
  check(req.uid,401,denied);
  const a=one('SELECT * FROM accounts WHERE id=?',req.uid);
  check(a.passwordHash&&!a.googleSub,409,'This account already uses Google.');
  limit('link'+req.uid,10);
  const g=await googleIdentity(req);
  check(mailbox(g.email)===a.email,403,'Choose the Google account with the same email address.');
  const hash=await stretch(req.body.password,a.salt);
  check(timingSafeEqual(hash,a.passwordHash),401,'Your password did not match. Try again.');
  validSession(req);
  atomic(()=>{
   check(!bySub(g.sub),409,'This Google account has already been connected.');
   check(run("UPDATE accounts SET provider='both',googleSub=? WHERE id=? AND googleSub IS NULL",g.sub,a.id).changes,409,denied);
   run('DELETE FROM sessions WHERE userId=? AND sid<>?',a.id,req.login.sid);
  });
  start(req,res,a.id,200,'email');
 }));
 function selectRole(req,id){
  check(typeof id==='string'&&read(req.uid,id),403,'Choose one of your own profiles.');
  run('UPDATE sessions SET profileId=? WHERE sid=? AND userId=?',id,req.login.sid,req.uid);
  run('UPDATE accounts SET lastProfileId=? WHERE id=?',id,req.uid);
  req.pid=id;
 }
 app.post('/api/auth/add-role',(req,res)=>{
  check(req.uid,401,denied);
  const role=req.body.role;
  const [name,specialty,area,bio]=details(req.body,role);
  const id=randomUUID(),code='SF'+randomBytes(6).toString('hex').toUpperCase();
  atomic(()=>{
   check(run('INSERT OR IGNORE INTO profiles(accountId,'+profileFields+') VALUES(?,?,?,?,?,?,?,?,?,?)',req.uid,id,name,role,role==='Client'?'active':'pending',specialty,area,bio,code,Date.now()).changes,409,'You already have this role. Switch profiles to use it.');
   selectRole(req,id);
  });
  res.status(201).json({user:user(req)});
 });
 app.post('/api/auth/switch-role',(req,res)=>{
  check(req.uid,401,denied);
  atomic(()=>selectRole(req,req.body.id));
  res.json({user:user(req)});
 });
 app.post('/api/auth/profile',(req,res)=>{
  check(req.uid,401,denied);
  const me=read(req.uid,req.pid);
  check(!restricted(me),403,'Contact the team about this profile.');
  check(!['id','provider','email','role','status','code'].some(k=>Object.hasOwn(req.body,k)),400,'Your account type and sign-in details are protected.');
  const p=details(req.body,me.role);
  const status=me.role!=='Client'&&(me.name!==p[0]||me.specialty!==p[1])?'pending':me.status;
  atomic(()=>{
   run('UPDATE profiles SET name=?,specialty=?,area=?,bio=?,status=?,version=version+1 WHERE id=? AND accountId=?',...p,status,me.id,req.uid);
   if(me.id===req.uid)run('UPDATE accounts SET name=?,specialty=?,area=?,bio=?,status=? WHERE id=?',...p,status,me.id);
  });
  res.json({user:user(req)});
 });
 app.get('/api/reviews',(req,res)=>{
  req.adminRole=admin.roleFor(req);
  check(req.adminRole,403,'Reviewer access required.');
  const pending=db.prepare("SELECT id,name,role,specialty,area,createdAt,version FROM profiles WHERE status='pending' AND accountId<>? ORDER BY createdAt LIMIT 100").all(req.uid);
  res.json({pending});
 });
 app.post('/api/auth/review',(req,res)=>{
  req.adminRole=admin.roleFor(req);
  check(req.adminRole,403,'Reviewer access required.');
  admin.decision(req,{id:req.body.id,version:req.body.version??0,action:'approve'});
  res.json({user:user(req)});
 });
}

