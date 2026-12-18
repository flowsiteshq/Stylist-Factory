import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, randomUUID, sign} from 'node:crypto';
import {once} from 'node:events';
import {createServer, request} from 'node:http';
import {createApp} from '../server/app.mjs';
import {createGoogleVerifier} from '../server/google.mjs';

// The key source is the only provider boundary replaced here. Signatures,
// challenge binding, session transitions, the HTTP routes and SQLite are real.
const roles = ['Client','Professional','Salon','Instructor','School','Mentor','Apprentice','Seller'];
const googleClientId = 'local-signed-flow.apps.googleusercontent.com';
const {publicKey, privateKey} = generateKeyPairSync('rsa',{modulusLength:2048});
const jwk = {...publicKey.export({format:'jwk'}), kid:randomUUID(), alg:'RS256', use:'sig'};
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function credential(nonce, identity) {
  const iat = Math.floor(Date.now()/1000);
  const header = encode({typ:'JWT',alg:'RS256',kid:jwk.kid});
  const payload = encode({
    iss:'https://accounts.google.com', aud:googleClientId, azp:googleClientId,
    nonce, iat, exp:iat+3600, email_verified:true, ...identity
  });
  const body = header+'.'+payload;
  return body+'.'+sign('sha256', Buffer.from(body), privateKey).toString('base64url');
}

function identityFor(role) {
  return {name:'Sample '+role, sub:randomUUID(), email:role.toLowerCase()+'@example.test'};
}
function details(role, name) {
  return {role,name,area:'Midtown',specialty:'Cosmetology',bio:'Sample for a signed sign-in flow.'};
}
function passwordFor(email) {
  return {email,password:randomUUID()+'Tq!9'};
}
function assertOwner(user,role,email,provider,id) {
  assert.ok(user?.id);
  if(id)assert.equal(user.id,id);
  assert.equal(user.email,email);
  assert.equal(user.role,role);
  assert.equal(user.provider,provider);
  assert.equal(user.status,role==='Client'?'active':'pending');
  assert.equal(user.reviewer,false);
  assert.ok(!Object.keys(user).some(key=>/password|hash|salt|googleSub|credential/i.test(key)));
}

async function fixture(t, reviewers=[]) {
  let fetched = 0;
  const verifyGoogle = createGoogleVerifier(async (url, options) => {
    assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');
    assert.equal(options.redirect,'error');
    fetched++;
    return Response.json({keys:[jwk]},{headers:{'Cache-Control':'public, max-age=3600'}});
  });
  const origin = 'http://127.0.0.1:4000';
  const instance = createApp({dbPath:':memory:',origin,googleClientId,verifyGoogle,reviewers});
  const server = createServer(instance.app);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => {
    try {
      const closed = once(server,'close');
      server.close();
      await closed;
    } finally { instance.close(); }
    assert.equal(fetched,1,'The configured JWKS fixture must validate the signed requests');
  });
  const port = server.address().port;
  function client(initialCookie='') {
    let cookie = initialCookie;
    function call(action, payload, expected=200) {
      const method = payload === undefined ? 'GET' : 'POST';
      const body = payload === undefined ? '' : JSON.stringify(payload);
      const path = '/api/auth/'+action;
      const headers = {
        Host:new URL(origin).host, Origin:origin, Cookie:cookie,
        'Sec-Fetch-Site':'same-origin', 'X-Studio':'private-v2',
        'Content-Type':'application/json', 'Content-Length':Buffer.byteLength(body)
      };
      return new Promise((resolve,reject) => {
        const req = request({hostname:'127.0.0.1',port,method,path,headers},res=>{
          for(const c of res.headers['set-cookie']||[])cookie=c.split(';')[0];
          let raw='';
          res.setEncoding('utf8');
          res.on('error',reject);
          res.on('data',chunk=>{raw+=chunk});
          res.on('end',()=>{
            try {
              const statuses = Array.isArray(expected)?expected:[expected];
              assert.ok(statuses.includes(res.statusCode),
                path+' expected '+statuses.join('/')+' but got HTTP '+res.statusCode);
              resolve(raw?JSON.parse(raw):null);
            } catch(err){reject(err)}
          });
        });
        req.on('error',reject);
        req.end(body);
      });
    }
    return {
      call, clone:()=>client(cookie), session:()=>call('session'),
      challenge:async()=>{
        const session = await call('session');
        assert.equal(session.googleClientId,googleClientId);
        assert.ok(session.nonce);
        return session.nonce;
      }
    };
  }
  return client;
}

for(const role of roles){
  test('signed Google first visit and returning sign-in preserve '+role+' ownership',async t=>{
    const client=await fixture(t), first=client(), identity=identityFor(role);
    const nonce=await first.challenge();
    const onboarding=await first.call('google',{credential:credential(nonce,identity)});
    assert.equal(onboarding.onboard,true);
    assert.equal(onboarding.email,identity.email);
    assert.equal(onboarding.name,identity.name);
    const {user}=await first.call('complete-google',details(role,identity.name),201);
    assertOwner(user,role,identity.email,'google');
    assertOwner((await first.session()).user,role,identity.email,'google',user.id);
    await first.call('logout',{},[200,204]);
    const returning=client(), fresh=await returning.challenge();
    assert.notEqual(fresh,nonce);
    const login=await returning.call('google',{credential:credential(fresh,identity)});
    assertOwner(login.user,role,identity.email,'google',user.id);
    assertOwner((await returning.session()).user,role,identity.email,'google',user.id);
  });
}

test('signed challenges are browser-bound, rejected mismatches consume the challenge, and successful tokens cannot replay',async t=>{
  const client=await fixture(t), owner=client(), other=client();
  const identity=identityFor('Client');
  const first=await owner.challenge(), otherNonce=await other.challenge();
  assert.notEqual(first,otherNonce);
  const signed={credential:credential(first,identity)};
  await other.call('google',signed,[401,403]);
  assert.equal((await other.session()).user,null);
  assert.notEqual(await other.challenge(),otherNonce);
  await other.call('complete-google',details('Client',identity.name),[401,403]);
  const duplicate=owner.clone();
  assert.equal((await owner.call('google',signed)).onboard,true);
  await duplicate.call('google',signed,[401,403]);
  const pending=owner.clone();
  const {user}=await owner.call('complete-google',details('Client',identity.name),201);
  await pending.call('complete-google',details('Client',identity.name),[401,403,409]);
  await owner.call('logout',{},[200,204]);
  const next=await owner.challenge();
  assert.notEqual(next,first);
  await owner.call('google',signed,[401,403]);
  assert.equal((await owner.session()).user,null);
  const loginToken={credential:credential(await owner.challenge(),identity)};
  const cloned=owner.clone();
  const result=await owner.call('google',loginToken);
  assert.equal(result.user.id,user.id);
  await cloned.call('google',loginToken,[401,403]);
  assert.equal((await cloned.session()).user,null);
});

test('password account links only after fresh matching Google proof and password, and keeps the same owner through both logins',async t=>{
  const client=await fixture(t), owner=client(), guest=client();
  const role='Professional', identity=identityFor(role), auth=passwordFor(identity.email);
  const before=await owner.challenge();
  const {user}=await owner.call('register',{...details(role,identity.name),...auth},201);
  assertOwner(user,role,identity.email,'email');
  const registeredNonce=await owner.challenge();
  assert.notEqual(registeredNonce,before);
  const guestNonce=await guest.challenge();
  await guest.call('google',{credential:credential(guestNonce,identity)},[403,409]);
  assert.equal((await guest.session()).user,null);
  await guest.call('link-google',{credential:credential(await guest.challenge(),identity),password:auth.password},[401,403]);
  await owner.call('link-google',{credential:credential(before,identity),password:auth.password},[401,403]);
  const wrongEmail={...identity,email:'other@example.test'};
  await owner.call('link-google',{credential:credential(await owner.challenge(),wrongEmail),password:auth.password},[400,401,403,409,422]);
  const wrongPassword={credential:credential(await owner.challenge(),identity),password:randomUUID()};
  await owner.call('link-google',wrongPassword,[401,403]);
  assertOwner((await owner.session()).user,role,identity.email,'email',user.id);
  const proof={credential:credential(await owner.challenge(),identity),password:auth.password};
  const {user:linked}=await owner.call('link-google',proof);
  assertOwner(linked,role,identity.email,'both',user.id);
  assertOwner((await owner.session()).user,role,identity.email,'both',user.id);
  await owner.call('link-google',proof,[401,403,409]);
  const different={...identity,sub:randomUUID()};
  await owner.call('link-google',{credential:credential(await owner.challenge(),different),password:auth.password},[401,403,409]);
  await owner.call('logout',{},[200,204]);
  const byPassword=client(), byGoogle=client();
  await byPassword.challenge();
  assertOwner((await byPassword.call('login',auth)).user,role,identity.email,'both',user.id);
  assertOwner((await byPassword.session()).user,role,identity.email,'both',user.id);
  const result=await byGoogle.call('google',{credential:credential(await byGoogle.challenge(),identity)});
  assertOwner(result.user,role,identity.email,'both',user.id);
  assertOwner((await byGoogle.session()).user,role,identity.email,'both',user.id);
  const outsider=client();
  await outsider.call('google',{credential:credential(await outsider.challenge(),different)},[403,409]);
  assert.equal((await outsider.session()).user,null);
});

test('one signed Google subject cannot attach to two distinct password accounts',async t=>{
  const client=await fixture(t);
  const first=identityFor('Client'), second={...identityFor('Seller'),sub:first.sub};
  const ids=[];
  for(const [identity,role] of [[first,'Client'],[second,'Seller']]){
    const c=client(), auth=passwordFor(identity.email);
    await c.challenge();
    const {user}=await c.call('register',{...details(role,identity.name),...auth},201);
    ids.push(user.id);
    const proof={credential:credential(await c.challenge(),identity),password:auth.password};
    await c.call('link-google',proof,identity===first?200:[403,409]);
    assertOwner((await c.session()).user,role,identity.email,identity===first?'both':'email',user.id);
  }
  assert.notEqual(ids[0],ids[1]);
  const returning=client();
  const result=await returning.call('google',{credential:credential(await returning.challenge(),first)});
  assertOwner(result.user,'Client',first.email,'both',ids[0]);
});

test('linked reviewer privileges require Google sign-in, stay separate from password sessions, and exclude the reviewer’s own profiles',async t=>{
  const identity=identityFor('Client'),auth=passwordFor(identity.email);
  const client=await fixture(t,[identity.sub]), owner=client(), applicant=client(), oldLogin=client();
  await owner.challenge();
  const {user}=await owner.call('register',{...details('Client',identity.name),...auth},201);
  await oldLogin.challenge();
  await oldLogin.call('login',auth);
  const {user:linked}=await owner.call('link-google',{
    credential:credential(await owner.challenge(),identity),password:auth.password
  });
  assert.equal(linked.reviewer,false);
  assert.equal((await oldLogin.session()).user,null);
  const {user:extra}=await owner.call('add-role',details('Mentor','Sample Mentor'),201);
  assert.equal(extra.accountId,user.accountId);
  assert.notEqual(extra.id,user.id);
  assert.equal(extra.reviewer,false);
  const candidate=identityFor('Instructor');
  await applicant.call('google',{credential:credential(await applicant.challenge(),candidate)});
  const {user:pending}=await applicant.call('complete-google',details('Instructor',candidate.name),201);
  await owner.call('review',{id:pending.id},403);
  const viaPassword=client();
  await viaPassword.challenge();
  const passwordLogin=await viaPassword.call('login',auth);
  assert.equal(passwordLogin.user.reviewer,false);
  await viaPassword.call('review',{id:pending.id},403);
  const viaGoogle=client();
  const {user:reviewer}=await viaGoogle.call('google',{credential:credential(await viaGoogle.challenge(),identity)});
  assert.equal(reviewer.reviewer,true);
  assert.equal(reviewer.accountId,user.accountId);
  assert.equal(reviewer.id,extra.id);
  assert.equal(reviewer.profiles.length,2);
  await viaGoogle.call('review',{id:extra.id},400);
  await viaGoogle.call('review',{id:pending.id},200);
  assert.equal((await applicant.session()).user.status,'active');
  assert.equal((await viaPassword.session()).user.reviewer,false);
});
