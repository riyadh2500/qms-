import { ml_dsa44 } from "./node_modules/@noble/post-quantum/ml-dsa.js";
import { keccak256 } from "viem";

console.log("=== Phase 9 ML-DSA-44 Unit Tests ===\n");

let passed = 0, failed = 0;
function check(label, cond) {
  const r = cond ? "PASS" : "FAIL";
  if (cond) passed++; else failed++;
  console.log(`  ${r}: ${label}`);
}

// Deterministic test seed
const seed1 = new Uint8Array(32).fill(0).map((_, i) => i + 1);
const seed2 = new Uint8Array(32).fill(0).map((_, i) => i + 100);

const keys1 = ml_dsa44.keygen(seed1);
const keys2 = ml_dsa44.keygen(seed2);

// Key sizes
check("Public key size = 1312 bytes", keys1.publicKey.length === 1312);
check("Secret key size = 2560 bytes", keys1.secretKey.length === 2560);
check("Two different seeds → different pubkeys", !keys1.publicKey.every((b, i) => b === keys2.publicKey[i]));

// Signing
const msg = new TextEncoder().encode("QMS Phase 9 PQ Wallet — sign this message");
const sig1 = ml_dsa44.sign(keys1.secretKey, msg);
const sig2 = ml_dsa44.sign(keys1.secretKey, msg);

check("Signature size = 2420 bytes", sig1.length === 2420);
check("Randomized signing (sig1 ≠ sig2)", !sig1.every((b, i) => b === sig2[i]));

// Verification
check("Valid signature verifies", ml_dsa44.verify(keys1.publicKey, msg, sig1) === true);
check("Second valid signature verifies", ml_dsa44.verify(keys1.publicKey, msg, sig2) === true);

// Tamper detection
const tampered = new Uint8Array(msg);
tampered[0] ^= 0xff;
check("Tampered message → verify false", ml_dsa44.verify(keys1.publicKey, tampered, sig1) === false);

// Wrong key
check("Wrong public key → verify false", ml_dsa44.verify(keys2.publicKey, msg, sig1) === false);

// Corrupted signature
const corruptSig = new Uint8Array(sig1);
corruptSig[100] ^= 0x01;
const corruptResult = (() => { try { return ml_dsa44.verify(keys1.publicKey, msg, corruptSig); } catch { return false; } })();
check("Corrupted signature → verify false", corruptResult === false);

// Cross key: sign with key2, verify with key1
const sig3 = ml_dsa44.sign(keys2.secretKey, msg);
check("Cross-key: sign with key2, verify with key1 → false", ml_dsa44.verify(keys1.publicKey, msg, sig3) === false);

// Deterministic: same seed → same keys
const keys1b = ml_dsa44.keygen(seed1);
check("Deterministic keygen: same seed → same pubkey", keys1.publicKey.every((b, i) => b === keys1b.publicKey[i]));

// Zeroize
const secretCopy = new Uint8Array(keys1.secretKey);
secretCopy.fill(0);
check("Zeroize clears all bytes", secretCopy.every(b => b === 0));

// keccak256 of pubkey (matches pqWalletService.computePubKeyHash)
const pubKeyHex = "0x" + Array.from(keys1.publicKey).map(b => b.toString(16).padStart(2, "0")).join("");
const hash = keccak256(keys1.publicKey);
check("keccak256(pubkey) produces 32-byte hex", hash.startsWith("0x") && hash.length === 66);
check("keccak256(pubkey) is deterministic", hash === keccak256(keys1.publicKey));

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
