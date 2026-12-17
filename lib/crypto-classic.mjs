import crypto from "node:crypto";
import { keccak256, SigningKey, recoverAddress, computeAddress, getBytes, hexlify } from "ethers";

const CURVE = "secp256k1";
const INFO = Buffer.from("pd-protocol");

// Node иногда отдаёт ключ короче 32 байт, если впереди нули. Дополняем.
function pad32(b) {
  const out = Buffer.alloc(32);
  Buffer.from(b).copy(out, 32 - b.length);
  return out;
}

function kemGen() {
  const e = crypto.createECDH(CURVE);
  e.generateKeys();
  return { sk: pad32(e.getPrivateKey()), pk: e.getPublicKey() };
}

function signGen() {
  return kemGen();
}

function encap(pk) {
  const e = crypto.createECDH(CURVE);
  e.generateKeys();
  return { ct: e.getPublicKey(), ss: e.computeSecret(Buffer.from(pk)) };
}

function decap(ct, sk) {
  const e = crypto.createECDH(CURVE);
  e.setPrivateKey(pad32(sk));
  return e.computeSecret(Buffer.from(ct));
}

function kdf(ss) {
  return Buffer.from(crypto.hkdfSync("sha256", ss, Buffer.alloc(0), INFO, 32));
}

function seal(ss, plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", kdf(ss), iv);
  const body = Buffer.concat([c.update(Buffer.from(plain)), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]);
}

function open(ss, blob) {
  const b = Buffer.from(blob);
  const iv = b.subarray(0, 12);
  const tag = b.subarray(b.length - 16);
  const body = b.subarray(12, b.length - 16);
  const d = crypto.createDecipheriv("aes-256-gcm", kdf(ss), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]);
}

function sign(msg, sk) {
  const digest = getBytes(keccak256(Buffer.from(msg)));
  const sig = new SigningKey(hexlify(pad32(sk))).sign(digest);
  return Buffer.from(getBytes(sig.serialized));
}

function verify(msg, sig, pk) {
  const s = Buffer.from(sig);
  if (s.length !== 65) return false;
  try {
    const digest = getBytes(keccak256(Buffer.from(msg)));
    const addr = computeAddress(hexlify(Buffer.from(pk)));
    return recoverAddress(digest, hexlify(s)) === addr;
  } catch {
    return false;
  }
}

function H(b) {
  return Buffer.from(getBytes(keccak256(Buffer.from(b))));
}

export { kemGen, signGen, encap, decap, seal, open, sign, verify, H };
export const name = "classic (ECDH + ECDSA + AES-256-GCM)";