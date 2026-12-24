// Web push for Apps Script: signs (VAPID, RFC 8292) and encrypts (RFC 8291) one notification.
// Apps Script has no elliptic-curve crypto, so the audited @noble libraries are bundled with
// this into ../webPushLib.js: esbuild src.mjs --bundle --format=iife --global-name=WebPush --target=es2020
// --charset=ascii. Edit this file, never the bundle.
import { p256 } from '@noble/curves/nist.js'
import { gcm } from '@noble/ciphers/aes.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

// Apps Script has no TextEncoder or btoa/atob.
const utf8 = (s) => Uint8Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0))

export function toB64u(bytes) {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0)
    const chars = ABC[n >> 18] + ABC[(n >> 12) & 63] + ABC[(n >> 6) & 63] + ABC[n & 63]
    out += chars.slice(0, Math.min(4, bytes.length - i + 1))
  }
  return out
}

export function fromB64u(s) {
  const out = []
  let bits = 0, n = 0
  for (const c of String(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')) {
    const v = ABC.indexOf(c)
    if (v < 0) throw new Error('bad base64')
    n = ((n << 6) | v) & 0xffff
    bits += 6
    if (bits >= 8) { bits -= 8; out.push((n >> bits) & 255) }
  }
  return Uint8Array.from(out)
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** A P-256 key pair from 48 or more random bytes. */
export function makeKeys(random) {
  const priv = p256.utils.randomSecretKey(Uint8Array.from(random))
  return { priv: toB64u(priv), pub: toB64u(p256.getPublicKey(priv, false)) }
}

/** True for a real browser subscription key pair (a point on the curve and a 16-byte secret). */
export function validKeys(p256dh, auth) {
  try {
    const key = fromB64u(p256dh)
    p256.Point.fromBytes(key).assertValidity()
    return key.length === 65 && fromB64u(auth).length === 16
  } catch { return false }
}

/** The Authorization header that tells the push service who is sending. exp is in seconds. */
export function vapid(audience, subject, exp, keys) {
  const body = [{ typ: 'JWT', alg: 'ES256' }, { aud: audience, exp, sub: subject }]
    .map((x) => toB64u(utf8(JSON.stringify(x)))).join('.')
  return `vapid t=${body}.${toB64u(p256.sign(utf8(body), fromB64u(keys.priv)))}, k=${keys.pub}`
}

/** The encrypted request body (aes128gcm). keys is a fresh makeKeys() pair, salt 16 random bytes. */
export function encrypt(text, p256dh, auth, keys, salt) {
  const theirs = fromB64u(p256dh), mine = fromB64u(keys.pub)
  salt = Uint8Array.from(salt)
  const shared = p256.getSharedSecret(fromB64u(keys.priv), theirs, true).slice(1)
  const ikm = hkdf(sha256, shared, fromB64u(auth), concat(utf8('WebPush: info\0'), theirs, mine), 32)
  const key = hkdf(sha256, ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(sha256, ikm, salt, utf8('Content-Encoding: nonce\0'), 12)
  const sealed = gcm(key, nonce).encrypt(concat(utf8(text), Uint8Array.of(2)))
  return concat(salt, Uint8Array.of(0, 0, 16, 0, mine.length), mine, sealed)
}
