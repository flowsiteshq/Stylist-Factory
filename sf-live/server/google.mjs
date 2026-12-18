// Verify Google Identity Services ID tokens only. The caller issues a fresh,
// session-bound nonce and consumes it once. Identify Google users by sub.
import {constants, createPublicKey, timingSafeEqual, verify} from 'node:crypto';

const JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const issuers = new Set(['https://accounts.google.com', 'accounts.google.com']);
const utf8 = new TextDecoder('utf-8', {fatal: true});
const maxKeyBytes = 65536;
const validKid = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const isObject = data => data !== null && typeof data === 'object' && !Array.isArray(data);
const validText = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max && s.trim() === s && !/[\x00-\x1f\x7f]/.test(s);
function check(condition) {
  if (!condition) throw new Error('Invalid Google credential');
}
function decode(s) {
  check(/^[A-Za-z0-9_-]+$/.test(s));
  const b = Buffer.from(s, 'base64url');
  check(b.toString('base64url') === s);
  return b;
}
function decodeJSON(s) {
  const object = JSON.parse(utf8.decode(decode(s)));
  check(isObject(object));
  return object;
}

function cacheLifetime(headers) {
  const control = headers.get('cache-control') || '';
  if (/\b(?:no-cache|no-store)\b/i.test(control)) return 0;
  const maxAge = control.match(/(?:^|,)\s*max-age\s*=\s*"?(\d+)"?\s*(?:,|$)/i);
  const age = Number(headers.get('age') || 0);
  if (!Number.isSafeInteger(age) || age < 0) return 0;
  return 1000 * Math.max(0, Math.min(3600, (maxAge ? Number(maxAge[1]) : 300) - age));
}

async function getKeys(fetchKeys) {
  const response = await fetchKeys(JWKS, {
    headers: {accept: 'application/json'}, redirect: 'error', signal: AbortSignal.timeout(5000)
  });
  check(response.ok && response.body && !response.redirected);
  check(Number(response.headers.get('content-length') || 0) <= maxKeyBytes);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    check(bytes <= maxKeyBytes);
    chunks.push(chunk);
  }
  const {keys} = JSON.parse(utf8.decode(Buffer.concat(chunks)));
  check(Array.isArray(keys) && keys.length > 0 && keys.length <= 32);
  const byID = new Map();
  for (const key of keys) {
    if (!isObject(key) || key.kty !== 'RSA' || key.alg !== 'RS256' || key.use !== 'sig') continue;
    check(validKid(key.kid) && !byID.has(key.kid) && !Object.hasOwn(key,'d'));
    check(key.key_ops === undefined || (Array.isArray(key.key_ops) && key.key_ops.includes('verify')));
    check(typeof key.n === 'string' && typeof key.e === 'string');
    check(decode(key.n).length <= 1024 && decode(key.e).length <= 8);
    const publicKey = createPublicKey({key: {kty:'RSA', n:key.n, e:key.e}, format:'jwk'});
    check(publicKey.asymmetricKeyType === 'rsa' && publicKey.asymmetricKeyDetails.modulusLength >= 2048);
    byID.set(key.kid, publicKey);
  }
  check(byID.size > 0);
  return {byID, lifetime:cacheLifetime(response.headers)};
}

// Isolated instances let tests supply real signed tokens and a local JWKS
// response. The exported production verifier always uses the fixed Google URL.
export function createGoogleVerifier(fetchKeys) {
  if (typeof fetchKeys !== 'function') throw new TypeError('Fetch function required');
  let cache, inflight, retryAfter = 0;
  async function signingKey(kid) {
    const now = Date.now();
    if (cache && now < cache.expires) {
      if (cache.byID.has(kid)) return cache.byID.get(kid);
      // Bound refreshes for random unknown key IDs during key rotation.
      check(now >= cache.nextRefresh);
    }
    check(now >= retryAfter);
    if (!inflight) {
      inflight = getKeys(fetchKeys).then(({byID, lifetime}) => {
        const fetched = Date.now();
        cache = {byID, expires:fetched + lifetime, nextRefresh:fetched + 30_000};
        return byID;
      }).catch(err => {
        retryAfter = Date.now() + 2_000;
        throw err;
      }).finally(() => { inflight = undefined; });
    }
    return (await inflight).get(kid);
  }

  return async function verifyGoogle(credential, clientId, nonce) {
    try {
      check(typeof credential === 'string' && credential.length <= 16384);
      check(validText(clientId,512) && validText(nonce,512));
      const parts = credential.split('.');
      check(parts.length === 3);
      const [first, second, last] = parts;
      const header = decodeJSON(first);
      check(header.alg === 'RS256' && header.typ === 'JWT' && validKid(header.kid));
      check(!['crit','b64','jku','jwk','x5u','x5c'].some(key => Object.hasOwn(header,key)));
      const signature = decode(last);
      check(signature.length >= 256 && signature.length <= 1024);
      const key = await signingKey(header.kid);
      check(key && verify('sha256', Buffer.from(first + '.' + second),
        {key, padding:constants.RSA_PKCS1_PADDING},signature));
      const payload = decodeJSON(second);
      check(issuers.has(payload.iss) && payload.aud === clientId);
      check(payload.azp === undefined || payload.azp === clientId);
      const now = Math.floor(Date.now()/1000);
      const {iat, exp, nbf, sub, email, name} = payload;
      check(Number.isSafeInteger(iat) && Number.isSafeInteger(exp));
      check(iat >= now-3600 && iat <= now+60 && exp > now && exp > iat && exp-iat <= 3660);
      check(nbf === undefined || (Number.isSafeInteger(nbf) && nbf <= now && nbf < exp));
      check(validText(payload.nonce,512));
      const observed = Buffer.from(payload.nonce), expected = Buffer.from(nonce);
      check(observed.length === expected.length && timingSafeEqual(observed,expected));
      check(validText(sub,255) && /^[!-~]+$/.test(sub));
      check(payload.email_verified === true && validText(email,320) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
      check(name === undefined || (typeof name === 'string' && name.length <= 512 && !/[\x00-\x1f\x7f]/.test(name)));
      return {sub,email:email.toLowerCase(),name:name?.trim() || ''};
    } catch {
      // Never return raw tokens, payloads or parser messages to callers.
      throw new Error('Invalid Google credential');
    }
  };
}

export const verifyGoogle = createGoogleVerifier(globalThis.fetch);
