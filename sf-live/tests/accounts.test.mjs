import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.mjs';

const origin = 'http://127.0.0.1:4000';
const googleClientId = 'local-integration.apps.googleusercontent.com';
const profile = {
  name: 'Alex Example', role: 'Client', area: 'Montrose',
  specialty: 'Natural hair', bio: 'A fictional profile for integration testing.'
};
const registration = (email = 'alex@example.test', role = 'Client') => ({
  ...profile, email, role, password: randomUUID() + 'tQ9!'
});
const snapshot = () => ({
  bookings: [], orders: [], profiles: [], rentals: [], chairs: [], jobs: [],
  cart: [1, 0, 0], ledger: [], likes: [], wishlist: []
});

// Each test owns an ephemeral database. Restarting reopens that database with a new app.
async function fixture(t, verifyGoogle = async () => { throw Error('unexpected provider call'); }, reviewers = []) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-accounts-'));
  const config = { dbPath: join(dir, 'suite.sqlite'), origin, googleClientId, verifyGoogle, reviewers };
  let instance, server;
  async function stop() {
    if (server?.listening) {
      server.close();
      await once(server, 'close');
    }
    instance?.close();
    instance = null;
  }
  async function start() {
    instance = createApp(config);
    server = createServer(instance.app);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  t.after(async () => {
    try { await stop(); } finally { rmSync(dir, { force: true, recursive: true }); }
  });
  await start();

  function browser(seed = new Map()) {
    const cookies = new Map(seed);
    function send(method, path, input, headers = {}) {
      const body = input === undefined ? '' : JSON.stringify(input);
      const cookie = [...cookies].map(([k, v]) => k + '=' + v).join('; ');
      const opts = {
        hostname: '127.0.0.1', port: server.address().port, method, path,
        headers: {
          Host: new URL(origin).host, Origin: origin, Cookie: cookie,
          'Sec-Fetch-Site': 'same-origin', 'X-Studio': 'private-v2',
          'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
          ...headers
        }
      };
      return new Promise((resolve, reject) => {
        const req = request(opts, res => {
          const set = res.headers['set-cookie'] || [];
          for (const line of set) {
            const pair = line.split(';')[0], at = pair.indexOf('=');
            const key = pair.slice(0, at), val = pair.slice(at + 1);
            if (val && !/;\s*Max-Age=0(?:;|$)/i.test(line)) cookies.set(key, val);
            else cookies.delete(key);
          }
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', part => { raw += part; });
          res.on('error', reject);
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null, set });
            } catch { reject(Error(method + ' ' + path + ' returned invalid JSON, HTTP ' + res.statusCode)); }
          });
        });
        req.on('error', reject);
        req.end(body);
      });
    }
    return {
      clone: () => browser(cookies),
      session: () => send('GET', '/api/auth/session'),
      post: (path, data) => send('POST', '/api/auth/' + path, data),
      read: (headers) => send('GET', '/api/studio', undefined, headers),
      reviews: () => send('GET', '/api/reviews'),
      write: (revision, state, headers) => send('PUT', '/api/studio', { revision, state }, headers)
    };
  }
  return { browser, restart: async prepare => { await stop(); if(prepare)prepare(config.dbPath); await start(); } };
}

async function expectStatus(promise, expected) {
  const { status, data } = await promise;
  const allowed = Array.isArray(expected) ? expected : [expected];
  assert.ok(allowed.includes(status), 'Expected HTTP ' + allowed.join('/') + ', got ' + status + ' ' + (data?.error || ''));
  return data;
}
const denied = [401, 403];
const invalid = [400, 422];
async function register(client, details) {
  await expectStatus(client.session(), 200);
  const { user } = await expectStatus(client.post('register', details), 201);
  assert.ok(user.id);
  assert.equal(user.role, details.role);
  assert.equal(user.status, details.role === 'Client' ? 'active' : 'pending');
  assert.equal(user.email, details.email);
  assert.ok(!Object.keys(user).some(k => /password|salt|hash/i.test(k)));
  return user;
}

test('guest session, duplicate account, login after restart, logout revocation', async t => {
  const { browser, restart } = await fixture(t);
  const a = browser(), info = registration();
  const guest = await a.session();
  assert.equal(guest.status, 200);
  assert.equal(guest.data.user, null);
  assert.equal(guest.data.googleClientId, googleClientId);
  assert.ok(guest.data.nonce);
  assert.ok(guest.set.some(line => /;\s*HttpOnly/i.test(line)));
  await expectStatus(a.read(), denied);
  await expectStatus(a.write(0, snapshot()), denied);
  await expectStatus(a.post('profile', profile), denied);

  const owner = await register(a, info);
  assert.equal((await a.session()).data.user.id, owner.id);
  const other = browser();
  await other.session();
  await expectStatus(other.post('register', { ...info, email: info.email.toUpperCase() }), 409);
  assert.equal((await other.session()).data.user, null);
  const saved = a.clone();
  await expectStatus(a.post('logout', {}), [200, 204]);
  await expectStatus(saved.read(), denied);
  await expectStatus(saved.write(0, snapshot()), denied);
  assert.equal((await saved.session()).data.user, null);

  await restart();
  const returning = browser();
  await returning.session();
  const credentials = { email: info.email, password: info.password };
  await expectStatus(returning.post('login', { ...credentials, password: 'incorrect-login-password' }), denied);
  await expectStatus(returning.read(), denied);
  const result = await expectStatus(returning.post('login', credentials), 200);
  assert.equal(result.user.id, owner.id);
  assert.equal((await returning.session()).data.user.id, owner.id);
});

test('registration rejects invalid password lengths and administrative role', async t => {
  const { browser } = await fixture(t);
  for (const bad of [{ password:'aB1!xyzPQ42' },{ password:'A5#'+'x'.repeat(126) },{ role:'Admin' }]) {
    const c = browser();
    await c.session();
    await expectStatus(c.post('register', { ...registration(), ...bad }), [...invalid, 403]);
    assert.equal((await c.session()).data.user, null);
  }
});

test('professional registrations stay pending and profile edits cannot change role, status, or another account', async t => {
  const { browser } = await fixture(t);
  const a = browser(), owner = await register(a, registration());
  for (const role of ['Professional','Salon','School','Instructor','Mentor','Apprentice','Seller']) {
    const c = browser();
    const user = await register(c, registration(role.toLowerCase()+'@example.test', role));
    const changed = { name:'Sam Example', specialty:'Braids', area:'Midtown', bio:'Example biography' };
    await expectStatus(c.post('profile', changed), 200);
    const updated = (await c.session()).data.user;
    for (const key of Object.keys(changed)) assert.equal(updated[key], changed[key]);
    await expectStatus(c.post('profile', { ...changed, role:'Admin', status:'active', id:owner.id }), [200,400,403,422]);
    const current = (await c.session()).data.user;
    assert.equal(current.id, user.id);
    assert.equal(current.role, role);
    assert.equal(current.status, 'pending');
  }
  assert.equal((await a.session()).data.user.name, owner.name);
});

test('each account owns an independent revision history and ledger across logins', async t => {
  const { browser } = await fixture(t);
  const a = browser(), b = browser(), details = registration();
  await register(a, details);
  await register(b, registration('bob@example.test'));
  const state = snapshot();
  assert.deepEqual(await expectStatus(a.read(), 200), {revision:0,state:null});
  const attempts = await Promise.all([a.write(0, state), a.clone().write(0, state)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200,409]);
  assert.deepEqual(await expectStatus(b.read(), 200), {revision:0,state:null});
  await expectStatus(b.write(0, { ...snapshot(), cart:[0,0,1] }), 200);
  await expectStatus(a.write(1, state, {Origin:'https://example.test'}), 403);
  await expectStatus(a.write(1, state, {'X-Studio':'invalid'}), 403);
  await expectStatus(a.write(1, { ...state, cart:[1,-1,0] }), 422);
  state.ledger.push({from:'client',to:'store',cents:1499,memo:'Demo checkout'});
  assert.equal((await expectStatus(a.write(1, state), 200)).revision, 2);
  await expectStatus(a.write(2, snapshot()), 422);
  await expectStatus(a.post('logout', {}), [200,204]);
  const returning = browser();
  await returning.session();
  await expectStatus(returning.post('login', {email:details.email,password:details.password}), 200);
  assert.deepEqual(await expectStatus(returning.read(), 200), {revision:2,state});
  assert.deepEqual((await expectStatus(b.read(), 200)).state.cart, [0,0,1]);
});

test('Google sign-in verifies app ID and session nonce, then links onboarding only to that browser', async t => {
  const verified = {sub:'local-g-1',name:'Google Example',email:'google@example.test'};
  const calls = [];
  const { browser } = await fixture(t, async (credential,client,nonce) => {
    calls.push({credential,client,nonce});
    return verified;
  });
  const a = browser(), unrelated = browser();
  const {nonce} = await expectStatus(a.session(), 200);
  const token={credential:'injected-google-credential'};
  const result=await expectStatus(a.post('google', token),200);
  assert.deepEqual(calls,[{credential:token.credential,client:googleClientId,nonce}]);
  assert.equal(result.onboard,true);
  assert.equal(result.email,verified.email);
  assert.equal(result.name,verified.name);
  await expectStatus(a.read(), denied);
  await unrelated.session();
  await expectStatus(unrelated.post('complete-google', profile), [400,401,403,409,422]);
  const {user}=await expectStatus(a.post('complete-google', {...profile,role:'Instructor'}),201);
  assert.equal(user.status,'pending');
  assert.equal(user.email, verified.email);
  assert.equal(user.role, 'Instructor');
  assert.equal((await a.session()).data.user.id,user.id);
  const returning = browser();
  const next = await expectStatus(returning.session(),200);
  assert.notEqual(next.nonce,nonce);
  const existing=await expectStatus(returning.post('google',token),200);
  assert.equal(existing.user.id,user.id);
  assert.equal(calls.at(-1).nonce,next.nonce);
});

test('Google cannot auto-link a matching password account', async t => {
  const details=registration();
  const {browser}=await fixture(t,async()=>({sub:'local-g-2',email:details.email,name:'Other Example'}));
  const owner=browser(),c=browser();
  const original=await register(owner,details);
  await c.session();
  await expectStatus(c.post('google',{credential:'injected-matching-credential'}), [403,409]);
  assert.equal((await c.session()).data.user,null);
  await expectStatus(c.read(),denied);
  assert.equal((await owner.session()).data.user.id,original.id);
});

test('a rejected Google credential leaves the browser signed out with no pending onboarding', async t => {
  const { browser } = await fixture(t, async () => { throw Error('Invalid Google credential'); });
  const c = browser();
  await c.session();
  await expectStatus(c.post('google', { credential:'invalid-identity-fixture' }), [400,401,403,422]);
  await expectStatus(c.post('complete-google', profile), [400,401,403,409,422]);
  await expectStatus(c.read(), denied);
  assert.equal((await c.session()).data.user, null);
});

test('only a configured reviewer can approve a pending professional and identity edits require review again', async t => {
  const identity = { sub: 'fixture-reviewer', name: 'Reviewer Example', email:'reviewer@example.test' };
  const { browser } = await fixture(t, async () => identity, [identity.sub]);
  const reviewer = browser(), applicant = browser(), outsider = browser();
  const application = await register(applicant, registration('applicant@example.test', 'Professional'));
  const outsiderUser = await register(outsider, registration('client@example.test'));
  await expectStatus(applicant.reviews(),403);
  await expectStatus(outsider.post('review', {id:application.id}),403);
  await expectStatus(applicant.post('review', {id:application.id}),403);
  await expectStatus(outsider.read({'X-Account':application.id}),401);
  await expectStatus(applicant.write(0, snapshot(), {'X-Account':outsiderUser.id}),401);
  await reviewer.session();
  await expectStatus(reviewer.post('google',{credential:'reviewer-fixture'}),200);
  const { user } = await expectStatus(reviewer.post('complete-google', {...profile,name:identity.name}),201);
  assert.equal(user.reviewer,true);
  const {pending}=await expectStatus(reviewer.reviews(),200);
  assert.deepEqual(pending.map(r=>r.id),[application.id]);
  await expectStatus(reviewer.post('review',{id:user.id}),400);
  await expectStatus(reviewer.post('review',{id:application.id}),200);
  assert.equal((await applicant.session()).data.user.status,'active');
  await expectStatus(reviewer.post('review',{id:application.id}),409);
  await expectStatus(applicant.post('profile',{name:profile.name,specialty:'Barbering',area:'Midtown',bio:'Updated'}),200);
  assert.equal((await applicant.session()).data.user.status,'pending');
});

test('role profiles retain independent workspaces, reject cross-account switches and survive restart', async t => {
  const {browser,restart}=await fixture(t);
  const a=browser(), b=browser(), info=registration();
  const primary=await register(a,info), foreign=await register(b,registration('test2@example.test'));
  await expectStatus(a.write(0,snapshot()),200);
  const added=(await expectStatus(a.post('add-role',{...profile,role:'Salon',status:'active'}),201)).user;
  assert.equal(added.status,'pending');
  assert.equal(added.accountId,primary.id);
  assert.equal(added.profiles.length,2);
  assert.deepEqual(await expectStatus(a.read(),200),{revision:0,state:null});
  await expectStatus(a.read({'X-Account':primary.id}),401);
  await expectStatus(a.write(0,snapshot(),{'X-Account':primary.id}),401);
  await expectStatus(a.post('switch-role',{id:foreign.id}),403);
  await expectStatus(a.post('add-role',{...profile,role:'Salon'}),409);
  await expectStatus(a.post('add-role',{...profile,role:'Admin'}),400);
  await expectStatus(a.write(0,{...snapshot(),cart:[0,1,0]}),200);
  await expectStatus(a.post('logout',{}),200);
  await restart();
  const returning=browser();
  await returning.session();
  const current=(await expectStatus(returning.post('login',info),200)).user;
  assert.equal(current.id,added.id);
  assert.deepEqual((await expectStatus(returning.read(),200)).state.cart,[0,1,0]);
  const back=(await expectStatus(returning.post('switch-role',{id:primary.id}),200)).user;
  assert.equal(back.status,'active');
  assert.deepEqual(await expectStatus(returning.read(),200),{revision:1,state:snapshot()});
});

test('upgrading a single-profile account keeps the session, password and original workspace', async t=>{
  const {browser,restart}=await fixture(t), a=browser(), info=registration();
  const created=await register(a,info);
  await expectStatus(a.write(0,snapshot()),200);
  await restart(path=>{
    const db=new DatabaseSync(path);
    try {
      db.exec(`
        INSERT INTO studios SELECT * FROM profile_studios;
        DROP TABLE profile_studios;
        DROP TABLE profiles;
        ALTER TABLE accounts DROP COLUMN lastProfileId;
        ALTER TABLE sessions DROP COLUMN profileId;
        ALTER TABLE sessions DROP COLUMN method;
      `);
    } finally { db.close(); }
  });
  assert.equal((await expectStatus(a.session(),200)).user.id,created.id);
  assert.deepEqual(await expectStatus(a.read(),200),{revision:1,state:snapshot()});
  await expectStatus(a.post('logout',{}),200);
  await a.session();
  assert.equal((await expectStatus(a.post('login',info),200)).user.id,created.id);
  await expectStatus(a.write(1,{...snapshot(),cart:[0,0,1]}),200);
  await restart();
  assert.deepEqual((await expectStatus(a.read(),200)).state.cart,[0,0,1]);
});
