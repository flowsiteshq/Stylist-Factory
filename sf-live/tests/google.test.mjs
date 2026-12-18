import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign, randomBytes} from 'node:crypto';
import {createGoogleVerifier, verifyGoogle} from '../server/google.mjs';

function pair(kid) {
  const {privateKey, publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
  return {privateKey,jwk:{...publicKey.export({format:'jwk'}),kid,use:'sig',alg:'RS256'}};
}
const alice = pair('a1'), bob = pair('b2');
const nonce = randomBytes(32).toString('base64url');
const clientId = '1001-test.apps.googleusercontent.com';
const encode = object => Buffer.from(JSON.stringify(object)).toString('base64url');
const response = (keys=[alice.jwk],headers={}) => Response.json({keys},{headers:{'cache-control':'public, max-age=300',...headers}});
const rejected = {name:'Error',message:'Invalid Google credential'};
function token(claims={}, headers={}, key=alice) {
  const now = Math.floor(Date.now()/1000);
  const header = encode({kid:key.jwk.kid,alg:'RS256',typ:'JWT',...headers});
  const payload = encode({iss:'https://accounts.google.com',aud:clientId,azp:clientId,iat:now,exp:now+3600,
    sub:'1092893749283749238',nonce,email:'Example@Gmail.com',email_verified:true,name:'Test Person',...claims});
  const content = header+'.'+payload;
  return content+'.'+sign('sha256',Buffer.from(content),key.privateKey).toString('base64url');
}
const check = (verify,t) => verify(t,clientId,nonce);
const principal = {sub:'1092893749283749238',email:'example@gmail.com',name:'Test Person'};

test('uses the Google JWKS URL and a single shared fetch, returns only the web identity',async()=>{
  let calls = 0;
  const verify=createGoogleVerifier(async (url,opts)=>{
    calls++;
    assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');
    assert.equal(opts.redirect,'error');
    assert.ok(opts.signal instanceof AbortSignal);
    return response();
  });
  const result=await Promise.all(Array.from({length:8},()=>check(verify,token())));
  result.forEach(value=>assert.deepEqual(value,principal));
  assert.deepEqual(await check(verify,token({iss:'accounts.google.com',name:undefined,azp:undefined})),{...principal,name:''});
  assert.equal(calls,1);
});

test('checks the signature, algorithm, token type and key identifier',async()=>{
  let calls = 0;
  const verify=createGoogleVerifier(async ()=>{calls++;return response()});
  for(const header of [{alg:'none'},{alg:'PS256'},{alg:'HS256'},{typ:'at+jwt'},{typ:undefined},{jku:'https://example.org/'},
    {jwk:bob.jwk},{b64:false},{crit:['test']},{kid:null},{kid:''},{kid:'../other'},{kid:42}]){
    await assert.rejects(check(verify,token({},header)),rejected);
  }
  assert.equal(calls,0);
  await assert.rejects(check(verify,token({},{kid:'a1'},bob)),rejected);
  const chunks = token().split('.');
  chunks[1] = token({sub:'123'}).split('.')[1];
  await assert.rejects(check(verify,chunks.join('.')),rejected);
  for(let i=0;i<10;i++)await assert.rejects(check(verify,token({},{kid:'missing'+i})),rejected);
  assert.equal(calls,1);
});

test('requires the expected audience, issuer, temporal validity, nonce and verified contact',async()=>{
  const verify=createGoogleVerifier(async()=>response());
  const now=Math.floor(Date.now()/1000);
  for(const claims of [
    {aud:'foreign'},{aud:[clientId,'foreign']},{azp:'foreign'},{iss:'https://example.com'},{iss:undefined},
    {iat:String(now)},{iat:now+120},{iat:now-3601},{iat:undefined},{exp:now},{exp:now-1},{exp:now+86400},
    {exp:undefined},{iat:now+15,exp:now+10},{nbf:now+30},{nbf:'2026'},{nonce:'wrong'},{nonce:undefined},
    {email_verified:false},{email_verified:'true'},{email:'invalid'},{sub:''},{sub:123},{name:{}}
  ])await assert.rejects(check(verify,token(claims)),rejected);
  await assert.rejects(verify(token(),clientId,''),rejected);
  await assert.rejects(verify(token(),'',nonce),rejected);
  await assert.rejects(verify(token(),clientId,'x'.repeat(nonce.length)),rejected);
});

test('fails closed on malformed tokens, keys and unavailable key service without disclosing underlying errors',async()=>{
  for(const input of ['',null,{},'one.two','one.two.three.four','a'.repeat(16400),'invalid!.body.sig'])
    await assert.rejects(check(verifyGoogle,input),rejected);
  for(const fetcher of [
    async()=>{throw new Error('secret')}, async()=>new Response('',{status:503}),async()=>new Response('bad-json'),
    async()=>new Response('x'.repeat(65537)), async()=>response([]),async()=>response(Array(33).fill(alice.jwk)),
    async()=>response([alice.jwk,alice.jwk]),async()=>response([{...alice.jwk,kty:'EC'}]),
    async()=>response([{...alice.jwk,alg:'HS256'}]),async()=>response([{...alice.jwk,key_ops:['sign']}]),
    async()=>response([{...alice.jwk,use:'enc'}]),async()=>response([{...alice.jwk,n:'AA'}])
  ])await assert.rejects(check(createGoogleVerifier(fetcher),token()),rejected);
});

test('honors cache control, response age and expiry without trusting stale keys',async()=>{
  for(const headers of [{'cache-control':'no-store'},{'cache-control':'max-age=0'},{'cache-control':'public, max-age=20',age:'21'}]){
    let calls=0;
    const verify=createGoogleVerifier(async()=>response([++calls===1?alice.jwk:bob.jwk],headers));
    await check(verify,token());
    await assert.rejects(check(verify,token()),rejected);
    assert.deepEqual(await check(verify,token({},{},bob)),principal);
    assert.equal(calls,3);
  }
});
