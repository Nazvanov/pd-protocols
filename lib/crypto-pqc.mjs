import crypto from "node:crypto";
import { keccak256, getBytes } from "ethers";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const INFO = Buffer.from("pd-protocol");

function kemGen() {
  const k = ml_kem768.keygen();
  return { sk: k.secretKey, pk: k.publicKey };
}

function signGen() {
  const k = ml_dsa65.keygen();
  return { sk: k.secretKey, pk: k.publicKey };
}

function encap(pk) {
  const r = ml_kem768.encapsulate(pk);
  return { ct: r.cipherText, ss: r.sharedSecret };
}

function decap(ct, sk) {
  return ml_kem768.decapsulate(ct, sk);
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
  return Buffer.from(ml_dsa65.sign(Buffer.from(msg), sk));
}

function verify(msg, sig, pk) {
  try {
    return ml_dsa65.verify(Buffer.from(sig), Buffer.from(msg), pk);
  } catch {
    return false;
  }
}

function H(b) {
  return Buffer.from(getBytes(keccak256(Buffer.from(b))));
}

export { kemGen, signGen, encap, decap, seal, open, sign, verify, H };
export const name = "PQC (ML-KEM-768 + ML-DSA-65 + AES-256-GCM)";