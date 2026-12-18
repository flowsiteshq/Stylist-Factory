import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createApp} from '../server/app.mjs';

// Loopback HTTP, independent cookies and isolated SQLite. Only the Google verifier
// is injected. signed-flow.test.mjs separately covers signatures and nonce replay.
const identity = name => ({sub:randomUUID(),name,email:'sf'+randomUUID().replaceAll('-','').slice(0,20)+'@gmail.com'});
const fields = (name, role='Client') => ({name,role,specialty:'Braiding',area:'Midtown',bio:'Fixture'});

async function fixture(t, config={}) {
  const server=createServer().listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const owner=identity('Test Owner');
  const grants=new Map();
  let instance;
  t.after(async()=>{
    const closed=once(server,'close');
    server.close();
    await closed;
    instance?.close();
  });
  instance=createApp({
    dbPath:':memory:',origin,googleClientId:'admin-fixture.apps.googleusercontent.com',
    adminEmails:[owner.email],...config,
    async verifyGoogle(token) {
      const result=grants.get(token);
      assert.ok(result,'unknown mock credential');
      grants.delete(token);
      return result;
    }
  });
  server.on('request',instance.app);

  function browser(initialCookie='') {
    let cookie=initialCookie;
    async function call(path,body,expected=200,headers={},method=body===undefined?'GET':'POST') {
      const res=await fetch(origin+'/api/'+path,{
        method,redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Origin:origin,Cookie:cookie,'X-Studio':'private-v2','Content-Type':'application/json',...headers},
        body:JSON.stringify(body)
      });
      const next=res.headers.get('set-cookie');
      if(next)cookie=next.split(';')[0];
      const data=await res.json();
      const allowed=Array.isArray(expected)?expected:[expected];
      assert.ok(allowed.includes(res.status),path+' expected '+allowed.join('/')+' got '+res.status+' '+(data.error||''));
      assert.match(res.headers.get('cache-control'),/no-store/);
      if(path.startsWith('admin/')) {
        assert.doesNotMatch(JSON.stringify(data),/"(?:password(?:Hash)?|salt|googleSub|googleInfo|nonce|credential|sid|snapshot)":/i);
      }
      return data;
    }
    const session=()=>call('auth/session');
    const google=async(person,password,adminPortal=false,expected=200)=>{
      await session();
      const token=randomUUID();
      grants.set(token,person);
      return call(password?'auth/link-google':'auth/google',{credential:token,password,adminPortal},expected);
    };
    return {
      call,session,google,clone:()=>browser(cookie),
      async signup(person,role='Client') {
        assert.equal((await google(person)).onboard,true);
        return (await call('auth/complete-google',fields(person.name,role),201)).user;
      }
    };
  }
  return {browser,owner};
}

const overview='admin/overview';
const profiles='admin/profiles';
const staff='admin/staff';
const audit='admin/audit';
const decision='admin/decision';
const inspect=async (admin,id)=>(await admin.call(profiles+'/'+id)).profile;
const action=({id,version},action,reason='')=>({id,version,action,reason});

test('admin access fails closed for guests, ordinary Google members and client-supplied permissions',async t=>{
  const {browser,owner}=await fixture(t,{adminEmails:[]});
  const member=browser();
  for (const path of [overview,profiles,audit,staff])await member.call(path,undefined,401);
  await member.google(owner);
  const {user}=await member.call('auth/complete-google',{
    ...fields(owner.name),adminRole:'super',reviewer:true,status:'active'
  },201);
  assert.equal(user.adminRole,null);
  assert.equal(user.reviewer,false);
  for (const path of [overview,profiles,profiles+'/'+user.id,audit,staff,'reviews'])await member.call(path,undefined,403);
  await member.call(staff,{email:owner.email,role:'manager'},403);
  await member.call(decision,action(user,'approve'),403);
});

test('staff sign-in enrolls only a configured owner or invitee, never an uninvited Google visitor',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser(),guest=browser(),applicant=identity('Staff Candidate');
  await guest.google(applicant,undefined,true,403);
  await guest.call('auth/complete-google',fields(applicant.name),401);
  assert.equal((await guest.session()).user,null);

  assert.equal((await admin.google(owner,undefined,true)).onboard,true);
  const root=await admin.call('auth/complete-google',fields(owner.name),201);
  assert.equal(root.user.adminRole,'super');
  assert.equal((await admin.call(overview)).accounts,1);
  const ownerSeat=(await admin.call(staff)).items.find(x=>x.email===owner.email);
  await admin.call(staff+'/revoke',{id:ownerSeat.id},404);
  const grant=await admin.call(staff,{email:applicant.email,role:'reviewer'},201);
  assert.equal((await guest.google(applicant,undefined,true)).onboard,true);
  const result=await guest.call('auth/complete-google',{...fields(applicant.name),adminRole:'super'},201);
  assert.equal(result.user.adminRole,'reviewer');
  await guest.call(staff,undefined,403);
  await admin.call(staff+'/revoke',{id:grant.id});
  await guest.call(overview,undefined,403);
});

test('linked passwords cannot grant staff authority, and a changed Google email cannot reuse a saved address',async t=>{
  const {browser,owner}=await fixture(t);
  const member=browser();
  const credentials={email:owner.email,password:randomUUID()};
  await member.session();
  await member.call('auth/register',{...credentials,...fields('Owner')},201);
  await member.call(overview,undefined,403);
  const link=await member.google(owner,credentials.password);
  assert.equal(link.user.provider,'both');
  assert.equal(link.user.adminRole,null);
  await member.call(overview,undefined,403);
  await member.call('auth/logout',{});
  const first=await member.google(owner);
  assert.equal(first.user.adminRole,'super');
  await member.call(overview);
  const oldSession=member.clone();
  await member.call('auth/logout',{});
  await oldSession.call(overview,undefined,401);
  await member.session();
  const byPassword=await member.call('auth/login',credentials);
  assert.equal(byPassword.user.adminRole,null);
  await member.call(staff,undefined,403);
  await member.call('auth/logout',{});
  const changed=await member.google({...owner,email:identity('Updated address').email});
  assert.equal(changed.user.adminRole,null);
  await member.call(overview,undefined,403);
});

test('overview distinguishes accounts and profiles, validates filters and returns related roles without credentials',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser(),member=browser(),third=browser(),person=identity('Avery Sample');
  await admin.signup(owner);
  const first=await member.signup(person,'Salon');
  const {user:second}=await member.call('auth/add-role',fields('Another Profile','Mentor'),201);
  await third.signup(identity('Blake Example'),'Salon');
  const stats=await admin.call(overview+'?days=7');
  assert.equal(stats.accounts,3);
  assert.equal(stats.profiles,4);
  assert.equal(stats.active,1);
  assert.equal(stats.pending,3);
  assert.equal(stats.newAccounts,3);
  assert.equal(stats.trend.length,7);
  assert.equal(stats.trend.reduce((a,b)=>a+b.accounts,0),3);
  assert.equal(stats.trend.reduce((a,b)=>a+b.profiles,0),4);
  assert.equal(stats.roles.find(x=>x.role==='Salon').pending,2);
  assert.equal(stats.queue.length,3);
  const search=await admin.call(profiles+'?q='+encodeURIComponent(person.email.toUpperCase()));
  assert.equal(search.total,2);
  const list=await admin.call(profiles+'?role=Salon&status=pending&sort=name&limit=1&page=2');
  assert.equal(list.total,2);
  assert.equal(list.items.length,1);
  assert.equal(list.items[0].name,'Blake Example');
  const detail=await admin.call(profiles+'/'+second.id);
  assert.equal(detail.profile.accountId,first.id);
  assert.deepEqual(detail.related.map(x=>x.id),[first.id]);
  assert.equal((await admin.call(profiles+'?q=AVERY&role=Salon')).total,1);
  await admin.call(profiles+'?role=Admin',undefined,400);
  await admin.call(profiles+'?status=unknown',undefined,400);
  await admin.call(profiles+'?limit=300',undefined,400);
  await admin.call(profiles+'/'+randomUUID(),undefined,404);
});

test('decisions are same-origin, versioned and recorded once even when two operators race',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser(),candidate=browser();
  const operator=await admin.signup(owner);
  const person=await candidate.signup(identity('Pending Example'),'Instructor');
  const stale=await inspect(admin,person.id);
  await candidate.call('auth/profile',{name:'Updated Name',specialty:'Cosmetology'});
  const updated=await inspect(admin,person.id);
  assert.ok(updated.version>stale.version);
  await admin.call(decision,action(stale,'approve'),409);
  const vote=action(updated,'approve');
  await admin.call(decision,vote,403,{Origin:'https://other.example.test'});
  await admin.call(decision,vote,403,{'X-Studio':'invalid'});
  await admin.call(decision,vote,401,{'X-Account':person.id});
  await admin.call(decision,action(updated,'reject','   '),400);
  assert.equal((await admin.call(audit)).total,0);
  const results=await Promise.all([admin,admin.clone()].map(c=>c.call(decision,vote,[200,409],{'X-Account':operator.id})));
  assert.equal(results.filter(v=>v.status==='active').length,1);
  assert.equal((await candidate.session()).user.status,'active');
  const events=await admin.call(audit);
  assert.equal(events.total,1);
  assert.equal(events.items[0].action,'approve');
  assert.equal(events.items[0].actor,owner.email);
  assert.equal(events.items[0].target,'Updated Name');
  const detail=await admin.call(profiles+'/'+person.id);
  assert.deepEqual(detail.history.map(x=>x.id),[events.items[0].id]);
  await admin.call('auth/review',{id:person.id},409);
  assert.equal((await admin.call(audit)).total,1);
});

test('staff cannot moderate any of their own roles or use a stale active-profile header',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser();
  const first=await admin.signup(owner);
  const {user:other}=await admin.call('auth/add-role',fields('Owner school','School'),201);
  await admin.call(overview,undefined,401,{'X-Account':first.id});
  const ownSchool=await inspect(admin,other.id);
  const ownClient=await inspect(admin,first.id);
  assert.deepEqual(ownSchool.actions,[]);
  assert.deepEqual(ownClient.actions,[]);
  await admin.call(decision,action(ownClient,'suspend','Mistake'),400);
  await admin.call('auth/switch-role',{id:first.id});
  await admin.call(decision,action(ownSchool,'approve'),400);
  await admin.call('auth/review',{id:other.id},400);
  assert.deepEqual((await admin.call(overview)).queue,[]);
  assert.equal((await admin.call(audit)).total,0);
});

test('rejection and suspension lock only that role, survive profile switching and permit audited reinstatement',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser(),member=browser();
  await admin.signup(owner);
  const client=await member.signup(identity('Other Role'));
  const {user:merchant}=await member.call('auth/add-role',fields('Local Seller','Seller'),201);
  const state={bookings:[],orders:[],profiles:[],rentals:[],chairs:[],jobs:[],cart:[0,1,0],ledger:[],likes:[],wishlist:[]};
  await member.call('studio',{revision:0,state},200,{},'PUT');
  async function transition(operation,expected) {
    const before=await inspect(admin,merchant.id);
    assert.ok(before.actions.includes(operation));
    const result=await admin.call(decision,action(before,operation,'Review reason'));
    assert.equal(result.status,expected);
    assert.equal((await member.session()).user.status,expected);
  }
  async function locked(status) {
    await member.call('auth/profile',{name:'Different seller',specialty:'Cosmetology'},403);
    await member.call('auth/add-role',fields('Second Seller','Seller'),409);
    await member.call('studio',{revision:1,state},403,{},'PUT');
    assert.deepEqual(await member.call('studio'),{revision:0,state:null});
    const original=await member.call('auth/switch-role',{id:client.id});
    assert.equal(original.user.status,'active');
    await member.call('auth/profile',{name:'Other Role',bio:'Still active'});
    const back=await member.call('auth/switch-role',{id:merchant.id});
    assert.equal(back.user.status,status);
    assert.equal(back.user.name,merchant.name);
  }
  await transition('reject','rejected');
  await locked('rejected');
  await transition('reopen','pending');
  await transition('approve','active');
  await transition('suspend','suspended');
  await locked('suspended');
  await transition('reactivate','active');
  assert.deepEqual(await member.call('studio'),{revision:1,state});
  await member.call('auth/profile',{name:'New business name',specialty:merchant.specialty});
  assert.equal((await member.session()).user.status,'pending');
  const history=(await admin.call(profiles+'/'+merchant.id)).history;
  assert.deepEqual(history.map(x=>x.action),['reactivate','suspend','approve','reopen','reject']);
  assert.ok(history.every(x=>x.reason==='Review reason'));
});

test('a restricted reviewer sees only pending applications belonging to others and cannot grant or suspend',async t=>{
  const employee=identity('Staff Reviewer');
  const {browser,owner}=await fixture(t,{reviewers:[employee.sub]});
  const admin=browser(),reviewer=browser(),member=browser(),person=identity('Member Example');
  const root=await admin.signup(owner);
  const staffUser=await reviewer.signup(employee,'Professional');
  assert.equal(staffUser.adminRole,'reviewer');
  await member.signup(person);
  const {user:requested}=await member.call('auth/add-role',fields('School Example','School'),201);
  const summary=await reviewer.call(overview);
  assert.equal(summary.pending,1);
  assert.equal(summary.accounts,undefined);
  assert.equal(summary.activity,undefined);
  const queue=await reviewer.call(profiles);
  assert.equal(queue.total,1);
  assert.equal(queue.items[0].id,requested.id);
  assert.equal((await reviewer.call(profiles+'?q='+encodeURIComponent(person.email))).total,0);
  const detail=await reviewer.call(profiles+'/'+requested.id);
  assert.deepEqual(detail.history,[]);
  assert.deepEqual(detail.related,[]);
  for(const data of [queue,detail,summary]) {
    assert.ok(!JSON.stringify(data).includes(person.email));
    assert.doesNotMatch(JSON.stringify(data),/"(?:accountId|provider|email)":/);
  }
  await reviewer.call(profiles+'/'+staffUser.id,undefined,[403,404]);
  await reviewer.call(profiles+'/'+root.id,undefined,[403,404]);
  await reviewer.call(staff,undefined,403);
  await reviewer.call(audit,undefined,403);
  await reviewer.call(staff,{email:employee.email,role:'manager'},403);
  await reviewer.call(decision,action(detail.profile,'approve'));
  const changed=await inspect(admin,requested.id);
  assert.equal(changed.status,'active');
  await reviewer.call(decision,action(changed,'suspend','Outside scope'),403);
  assert.equal((await reviewer.call(profiles)).total,0);
});

test('Google staff invitations require fresh sign-in and can be revoked immediately, including legacy review controls',async t=>{
  const {browser,owner}=await fixture(t);
  const admin=browser(),manager=browser(),employee=identity('Staff Manager');
  await admin.signup(owner);
  await manager.signup(employee);
  await admin.call(staff,{email:employee.email,role:'super'},400);
  await admin.call(staff,{email:'staff@example.test',role:'manager'},400);
  await admin.call(staff,{email:owner.email,role:'manager'},[400,409]);
  const grant={email:employee.email,role:'manager'};
  const {id}=await admin.call(staff,grant,201);
  await admin.call(staff,grant,409);
  const seat=async()=> (await admin.call(staff)).items.find(i=>i.id===id);
  assert.equal((await seat()).status,'invited');
  await manager.call(overview,undefined,403);
  await manager.call('auth/logout',{});
  assert.equal((await manager.google(employee)).user.adminRole,'manager');
  assert.equal((await seat()).status,'active');
  await manager.call(overview);
  await manager.call(audit);
  await manager.call(staff,undefined,403);
  await manager.call(staff+'/revoke',{id},403);
  const applicant=browser();
  const role=await applicant.signup(identity('Applicant'),'Apprentice');
  await manager.call('auth/review',{id:role.id});
  assert.equal((await applicant.session()).user.status,'active');
  assert.equal((await admin.call(audit)).items.filter(x=>x.actor===employee.email&&x.action==='approve').length,1);
  const pending=await applicant.call('auth/add-role',fields('Second role','Mentor'),201);
  await admin.call(staff+'/revoke',{id});
  assert.equal((await manager.session()).user.adminRole,null);
  await manager.call(profiles,undefined,403);
  await manager.call('reviews',undefined,403);
  await manager.call('auth/review',{id:pending.user.id},403);
  assert.equal((await applicant.session()).user.status,'pending');
  const events=await admin.call(audit);
  assert.deepEqual(events.items.map(x=>x.action),['revoke','approve','grant']);
  const next=await admin.call(staff,{email:employee.email,role:'reviewer'},201);
  await manager.call(overview,undefined,403);
  await manager.call('auth/logout',{});
  assert.equal((await manager.google(employee)).user.adminRole,'reviewer');
  await manager.call(audit,undefined,403);
  await admin.call(staff+'/revoke',{id:next.id});
  await manager.call(overview,undefined,403);
});

test('staff records and financial audit entries are manager-only and never expose notes in the audit trail',async t=>{
  const reviewIdentity=identity('Limited Reviewer');
  const {browser,owner}=await fixture(t,{reviewers:[reviewIdentity.sub]});
  const admin=browser(),reviewer=browser(),manager=browser(),guest=browser(),operator=identity('Staff Manager');
  const path='admin/operations/finance';
  const entry={data:{reference:'Manual-01',type:'Income',date:'2026-10-09',amount:'32.50',notes:'Private notes'}};
  await admin.signup(owner);
  await reviewer.signup(reviewIdentity);
  const {id}=await admin.call(staff,{email:operator.email,role:'manager'},201);
  await manager.signup(operator);
  for (const [visitor,status] of [[guest,401],[reviewer,403]]) {
    for(const module of ['appointments','rentals','products','orders','memberships','moderation','finance']) {
      await visitor.call('admin/operations/'+module,undefined,status);
      await visitor.call('admin/operations/'+module,entry,status);
    }
  }
  assert.equal((await admin.call(path)).total,0);
  const item=await manager.call(path,entry,201);
  const post={version:item.version,status:'recorded'};
  await reviewer.call(path+'/'+item.id,post,403);
  await admin.call(path+'/'+item.id,post);
  const summary=await manager.call(path);
  assert.equal(summary.recordedByType.Income,3250);
  const actions=await admin.call(audit);
  assert.deepEqual(actions.items.map(x=>[x.action,x.actor]),[
    ['update_finance',owner.email],['create_finance',operator.email],['grant',owner.email]
  ]);
  assert.ok(!JSON.stringify(actions).includes('Private notes'));
  await admin.call(staff+'/revoke',{id});
  await manager.call(path,undefined,403);
  await manager.call(path+'/'+item.id,{version:item.version+1,status:'voided'},403);
  assert.equal((await admin.call(path)).recordedByType.Income,3250);
});
