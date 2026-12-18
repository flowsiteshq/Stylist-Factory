import {randomUUID} from 'node:crypto';
import {initOperations} from './operations.mjs';

const day = 86400000;
const gmail = value => typeof value === 'string' && /^[a-z0-9](?:[a-z0-9.]{0,62}[a-z0-9])?@gmail\.com$/.test(value) && !value.includes('..');
const transitions = {
  pending: {approve:'active', reject:'rejected'},
  active: {suspend:'suspended', reopen:'pending'},
  suspended: {reactivate:'active', reopen:'pending'},
  rejected: {reopen:'pending'}
};

export function initAdmin(app,db,{roles,reviewers,adminEmails,atomic,check,run,one,text}) {
  const all=(sql,...args)=>db.prepare(sql).all(...args);
  const owners=new Set(adminEmails.map(e=>e.trim().toLowerCase()).filter(gmail));
  atomic(()=>{
    db.exec(`
      CREATE TABLE IF NOT EXISTS staff_access (
        id TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('reviewer','manager')),
        createdAt INTEGER NOT NULL, accountId TEXT REFERENCES accounts(id), revokedAt INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS active_staff ON staff_access(email) WHERE revokedAt IS NULL;
      CREATE TABLE IF NOT EXISTS admin_audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT, createdAt INTEGER NOT NULL, action TEXT NOT NULL,
        actorId TEXT NOT NULL, actor TEXT NOT NULL, targetId TEXT NOT NULL, target TEXT NOT NULL,
        role TEXT NOT NULL, reason TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS target_events ON admin_audit(targetId,id);
      CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON admin_audit
        BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
      CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON admin_audit
        BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
      CREATE INDEX IF NOT EXISTS profile_dates ON profiles(createdAt,id);
      CREATE INDEX IF NOT EXISTS account_dates ON accounts(createdAt);
    `);
    if(!all('PRAGMA table_info(profiles)').some(c=>c.name==='version')){
      db.exec('ALTER TABLE profiles ADD COLUMN version INTEGER NOT NULL DEFAULT 0');
    }
  });

  // Only a newly proven Google identity may claim an invitation. A session
  // carries that exact grant ID, so revoking and re-inviting cannot revive it.
  function claim(uid,email){
    if(!gmail(email)||!one('SELECT id FROM accounts WHERE id=? AND email=? AND googleSub IS NOT NULL',uid,email))return null;
    run('UPDATE staff_access SET accountId=? WHERE email=? AND revokedAt IS NULL AND accountId IS NULL',uid,email);
    return one('SELECT id FROM staff_access WHERE email=? AND accountId=? AND revokedAt IS NULL',email,uid)?.id||null;
  }
  function roleFor(req){
    const login=req.login;
    if(!req.uid||login?.method!=='google'||!login.verifiedEmail)return null;
    const account=one('SELECT email,googleSub FROM accounts WHERE id=?',req.uid);
    if(!account?.googleSub)return null;
    if(account.email===login.verifiedEmail&&gmail(login.verifiedEmail)){
      if(owners.has(login.verifiedEmail))return 'super';
      if(login.staffGrant){
        const grant=one('SELECT role FROM staff_access WHERE id=? AND accountId=? AND email=? AND revokedAt IS NULL',login.staffGrant,req.uid,login.verifiedEmail);
        if(grant)return grant.role;
      }
    }
    return reviewers.includes(account.googleSub)?'reviewer':null;
  }

  app.use('/api/admin',(req,res,next)=>{
    check(req.uid,401,'Sign in with your Google account.');
    req.adminRole=roleFor(req);
    check(req.adminRole,403,'This Google account does not have staff access.');
    check(Object.values(req.query).every(value=>typeof value==='string'),400,'Use a single value for each filter.');
    next();
  });
  const authorize=req=>check(['super','manager'].includes(req.adminRole),403,'Manager access required.');
  const superOnly=req=>check(req.adminRole==='super',403,'Super administrator access required.');
  const events='id,createdAt,action,actor,target,role,reason';
  function record(req,action,id,target,role,reason){
    run('INSERT INTO admin_audit(createdAt,action,actorId,actor,targetId,target,role,reason) VALUES(?,?,?,?,?,?,?,?)',
        Date.now(),action,req.uid,req.login.verifiedEmail,id,target,role,reason);
  }
  initOperations(app,db,{authorize,audit(req,action,id,details=''){
    authorize(req);
    record(req,action,id,'#'+id.slice(0,8).toUpperCase(),'',text(details,500));
  }});

  const columns='p.id,p.accountId,p.name,p.role,p.status,p.specialty,p.area,p.bio,p.createdAt,p.version,a.email,a.provider';
  const source=' FROM profiles AS p JOIN accounts AS a ON p.accountId=a.id ';
  function actions(req,p) {
    if(p.accountId===req.uid||!Object.hasOwn(transitions,p.status))return [];
    if(req.adminRole==='reviewer'&&p.status!=='pending')return [];
    return Object.keys(transitions[p.status]).filter(a=>a!=='reopen'||p.role!=='Client');
  }
  function profile(req,row){
    const result={...row,actions:actions(req,row)};
    if(req.adminRole==='reviewer'){
      delete result.email;
      delete result.provider;
      delete result.accountId;
    }
    return result;
  }
  function profiles(req,condition,...params){
    return all('SELECT '+columns+source+condition,...params).map(p=>profile(req,p));
  }
  function visible(req){
    return req.adminRole==='reviewer'?["p.status='pending' AND p.accountId<>?",req.uid]:['1'];
  }
  function paging(q){
    const page=Number(q.page??1),limit=Number(q.limit??20);
    check(Number.isSafeInteger(page)&&page>=1&&page<=1000000&&Number.isSafeInteger(limit)&&limit>=1&&limit<=100);
    return {page,limit};
  }

  app.get('/api/admin/overview',(req,res)=>{
    const days=Number(req.query.days??30);
    check([7,30,90].includes(days));
    const queue=profiles(req,"WHERE p.status='pending' AND p.accountId<>? ORDER BY p.createdAt,p.id LIMIT 5",req.uid);
    if(req.adminRole==='reviewer'){
      const pending=one("SELECT COUNT(*) AS n FROM profiles WHERE status='pending' AND accountId<>?",req.uid).n;
      const recent=profiles(req,"WHERE p.status='pending' AND p.accountId<>? ORDER BY p.createdAt DESC,p.id DESC LIMIT 6",req.uid);
      return res.json({pending,queue,recent});
    }
    const end=(Math.floor(Date.now()/day)+1)*day, start=end-days*day;
    const trend=Array.from({length:days},(_,i)=>({
      date:new Date(start+i*day).toISOString().slice(0,10),accounts:0,profiles:0
    }));
    for(const table of ['accounts','profiles']){
      for(const row of all('SELECT CAST((createdAt-?)/86400000 AS INTEGER) AS idx,COUNT(*) AS n FROM '+table+' WHERE createdAt>=? AND createdAt<? GROUP BY idx',start,start,end)){
        trend[row.idx][table]=row.n;
      }
    }
    const counts=one(`SELECT COUNT(*) profiles,
      COUNT(*) FILTER (WHERE status='active') active, COUNT(*) FILTER (WHERE status='pending') pending,
      COUNT(*) FILTER (WHERE status='rejected') rejected, COUNT(*) FILTER (WHERE status='suspended') suspended FROM profiles`);
    const totals=one(`SELECT COUNT(*) accounts,
      COUNT(*) FILTER (WHERE createdAt>=? AND createdAt<?) newAccounts,
      COUNT(*) FILTER (WHERE createdAt>=? AND createdAt<?) previousNewAccounts FROM accounts`,start,end,start-days*day,start);
    const byRole=all(`SELECT role,COUNT(*) total, COUNT(*) FILTER (WHERE status='pending') pending,
      COUNT(*) FILTER (WHERE status='active') active FROM profiles GROUP BY role`);
    res.json({...counts,...totals,days,trend,queue,
      roles:roles.map(role=>byRole.find(row=>row.role===role)||{role,total:0,active:0,pending:0}),
      recent:profiles(req,'ORDER BY p.createdAt DESC,p.id DESC LIMIT 6'),
      activity:all('SELECT '+events+' FROM admin_audit ORDER BY id DESC LIMIT 6')
    });
  });
  app.get('/api/admin/profiles',(req,res)=>{
    const {page,limit}=paging(req.query);
    const {role,status,sort='newest'}=req.query;
    const q=text(req.query.q,100);
    const [scope,...args]=visible(req);
    let where='WHERE '+scope;
    if(role){check(roles.includes(role));where+=' AND p.role=?';args.push(role)}
    if(status){
      check(Object.hasOwn(transitions,status));
      check(req.adminRole!=='reviewer'||status==='pending',403,'Only pending profiles are available.');
      where+=' AND p.status=?';args.push(status);
    }
    if(q){
      const fields=['p.name','p.area','p.specialty'];
      if(req.adminRole!=='reviewer')fields.push('a.email');
      where+=' AND ('+fields.map(f=>'instr(lower('+f+'),lower(?))>0').join(' OR ')+')';
      args.push(...fields.map(()=>q));
    }
    const order={oldest:'p.createdAt,p.id',newest:'p.createdAt DESC,p.id DESC',name:'p.name COLLATE NOCASE,p.id'};
    check(typeof sort==='string'&&Object.hasOwn(order,sort));
    const total=one('SELECT COUNT(*) n'+source+where,...args).n;
    const items=profiles(req,where+' ORDER BY '+order[sort]+' LIMIT ? OFFSET ?',...args,limit,(page-1)*limit);
    res.json({items,total,page,limit});
  });
  app.get('/api/admin/profiles/:id',(req,res)=>{
    const [scope,...args]=visible(req);
    const [item]=profiles(req,'WHERE '+scope+' AND p.id=?',...args,req.params.id);
    check(item,404,'Profile not found.');
    const limited=req.adminRole==='reviewer';
    res.json({profile:item,
      related:limited?[]:profiles(req,'WHERE p.accountId=? AND p.id<>? ORDER BY p.createdAt',item.accountId,item.id),
      history:limited?[]:all('SELECT '+events+' FROM admin_audit WHERE targetId=? ORDER BY id DESC LIMIT 50',item.id)
    });
  });

  function decision(req,{id,version,action,reason}){
    check(typeof id==='string'&&Number.isSafeInteger(version)&&version>=0&&typeof action==='string');
    const note=text(reason,500,action==='approve'?0:1);
    return atomic(()=>{
      const p=one('SELECT id,accountId,name,role,status,version FROM profiles WHERE id=?',id);
      check(p,404,'Profile not found.');
      check(p.accountId!==req.uid,400,'You cannot review your own profiles.');
      check(req.adminRole!=='reviewer'||['approve','reject'].includes(action),403,'Manager access required.');
      check(p.version===version,409,'This profile changed. Refresh before reviewing it.');
      check(actions(req,p).includes(action),409,'This action is no longer available.');
      const status=transitions[p.status][action];
      check(run('UPDATE profiles SET status=?,version=version+1 WHERE id=? AND version=?',status,id,version).changes,409,'This profile changed.');
      if(p.id===p.accountId)run('UPDATE accounts SET status=? WHERE id=?',status,id);
      if(action==='approve'||action==='reject')
        run('INSERT INTO reviews_log(account,reviewer,outcome,reviewedAt) VALUES(?,?,?,?)',id,req.uid,action==='approve'?'approved':'rejected',Date.now());
      record(req,action,id,p.name,p.role,note);
      return {id,status};
    });
  }
  app.post('/api/admin/decision',(req,res)=>res.json(decision(req,req.body)));
  app.get('/api/admin/audit',(req,res)=>{
    authorize(req);
    const {page,limit}=paging(req.query);
    res.json({page,limit,total:one('SELECT COUNT(*) n FROM admin_audit').n,
      items:all('SELECT '+events+' FROM admin_audit ORDER BY id DESC LIMIT ? OFFSET ?',limit,(page-1)*limit)});
  });

  app.get('/api/admin/staff',(req,res)=>{
    superOnly(req);
    const items=Array.from(owners,(email,i)=>({id:'owner-'+i,email,role:'super',status:'active',createdAt:null}));
    items.push(...all(`SELECT id,email,role,createdAt,CASE WHEN accountId IS NULL THEN 'invited' ELSE 'active' END status
      FROM staff_access WHERE revokedAt IS NULL ORDER BY createdAt`));
    res.json({items});
  });
  app.post('/api/admin/staff',(req,res)=>{
    superOnly(req);
    const email=text(req.body.email,254,1).toLowerCase(),role=req.body.role;
    check(gmail(email),400,'Enter the Gmail address used for Google sign-in.');
    check(['reviewer','manager'].includes(role),400,'Choose reviewer or manager.');
    check(!owners.has(email),409,'This administrator already has access.');
    const id=randomUUID();
    atomic(()=>{
      check(run('INSERT OR IGNORE INTO staff_access(id,email,role,createdAt) VALUES(?,?,?,?)',id,email,role,Date.now()).changes,409,'This address already has staff access.');
      record(req,'grant',id,email,role,'');
    });
    res.status(201).json({id});
  });
  app.post('/api/admin/staff/revoke',(req,res)=>{
    superOnly(req);
    const {id}=req.body;
    check(typeof id==='string');
    atomic(()=>{
      const grant=one('SELECT email,role FROM staff_access WHERE id=? AND revokedAt IS NULL',id);
      check(grant,404,'Staff grant not found.');
      run('UPDATE staff_access SET revokedAt=? WHERE id=?',Date.now(),id);
      record(req,'revoke',id,grant.email,grant.role,'');
    });
    res.json({id});
  });
  function canEnroll(subject,email){
    return reviewers.includes(subject)||owners.has(email)||Boolean(one('SELECT id FROM staff_access WHERE email=? AND revokedAt IS NULL',email));
  }
  return {claim,roleFor,decision,canEnroll};
}
