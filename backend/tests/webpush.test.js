// The web push crypto, run the way Apps Script runs it: the bundle alone, with no Node or browser globals.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../webPushLib.js'), 'utf8'), ctx);
const W = vm.runInContext('WebPush', ctx);
const b = (s) => Buffer.from(s, 'base64url');
let n = 0;
function check(name, fn) { fn(); n++; console.log('  ✓ ' + name); }

check('encrypts exactly like the worked example in RFC 8291', () => {
  const out = W.encrypt('When I grow up, I want to be a watermelon',
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
    { priv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', pub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8' },
    b('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.strictEqual(W.toB64u(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

check('the signature is accepted by an independent verifier', () => {
  const keys = W.makeKeys(crypto.randomBytes(48));
  const [, jwt, k] = W.vapid('https://web.push.apple.com', 'https://example.com/', 1800000000, keys).match(/^vapid t=(.+), k=(.+)$/);
  const [h, p, s] = jwt.split('.');
  assert.strictEqual(k, keys.pub);
  assert.deepStrictEqual(JSON.parse(b(p)), { aud: 'https://web.push.apple.com', exp: 1800000000, sub: 'https://example.com/' });
  const pub = b(k);
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + p), { key, dsaEncoding: 'ieee-p1363' }, b(s)));
});

check('base64 round trips and bad subscription keys are refused', () => {
  for (let i = 0; i < 70; i++) { const r = crypto.randomBytes(i); assert.strictEqual(W.toB64u(r), r.toString('base64url')); assert.deepStrictEqual(Buffer.from(W.fromB64u(r.toString('base64'))), r); }
  const good = W.makeKeys(crypto.randomBytes(48)).pub, auth = crypto.randomBytes(16).toString('base64url');
  assert.strictEqual(W.validKeys(good, auth), true);
  assert.strictEqual(W.validKeys(good.slice(0, -4) + 'AAAA', auth), false);
  assert.strictEqual(W.validKeys(good, 'short'), false);
});

console.log(n + ' web push checks passed');
