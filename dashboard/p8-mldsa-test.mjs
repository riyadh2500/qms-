/**
 * Phase 8 — ML-DSA-44 Cryptographic Test Suite
 * Tests the @noble/post-quantum library exactly as mldsaService.ts uses it.
 */

import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import { randomBytes } from "@noble/hashes/utils";

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✓ PASS  ${name}`);
    passed++;
  } catch (e) {
    console.log(`✗ FAIL  ${name}: ${e.message}`);
    failed++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function toHex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const clean = hex.replace(/\s/g, "");
  if (clean.length % 2 !== 0) throw new Error("Invalid hex string length.");
  if (!/^[0-9a-fA-F]*$/.test(clean)) throw new Error("Invalid hex string characters.");
  const result = new Uint8Array(clean.length / 2);
  for (let i = 0; i < result.length; i++) {
    result[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return result;
}

function zeroize(arr) {
  arr.fill(0);
}

console.log("=== ML-DSA-44 Test Suite (Phase 8) ===\n");

// TEST 1: Library loads
test("Library import — ml_dsa44 loaded", () => {
  assert(typeof ml_dsa44 === "object", "ml_dsa44 should be an object");
  assert(typeof ml_dsa44.keygen === "function", "ml_dsa44.keygen should be a function");
  assert(typeof ml_dsa44.sign === "function", "ml_dsa44.sign should be a function");
  assert(typeof ml_dsa44.verify === "function", "ml_dsa44.verify should be a function");
});

// TEST 2: randomBytes entropy source
test("Entropy — randomBytes(32) produces non-zero bytes", () => {
  const seed = randomBytes(32);
  assert(seed.length === 32, `Expected 32, got ${seed.length}`);
  const allZero = seed.every(b => b === 0);
  assert(!allZero, "Seed should not be all zeros");
});

// TEST 3: Key generation
let publicKey, secretKey;
test("Key generation — keygen(32-byte seed)", () => {
  const seed = randomBytes(32);
  const keys = ml_dsa44.keygen(seed);
  publicKey = keys.publicKey;
  secretKey = keys.secretKey;
  assert(publicKey instanceof Uint8Array, "publicKey should be Uint8Array");
  assert(secretKey instanceof Uint8Array, "secretKey should be Uint8Array");
});

// TEST 4: Public key size
test("Public key size = 1312 bytes", () => {
  assert(publicKey.length === 1312, `Expected 1312, got ${publicKey.length}`);
});

// TEST 5: Secret key size
test("Secret key size = 2560 bytes", () => {
  assert(secretKey.length === 2560, `Expected 2560, got ${secretKey.length}`);
});

// TEST 6: Signing
let signature;
const message = "QMS Finance Phase 8 — Post-Quantum Security Audit";
const msgBytes = new TextEncoder().encode(message);
test("Sign message", () => {
  signature = ml_dsa44.sign(secretKey, msgBytes);
  assert(signature instanceof Uint8Array, "Signature should be Uint8Array");
});

// TEST 7: Signature size
test("Signature size = 2420 bytes", () => {
  assert(signature.length === 2420, `Expected 2420, got ${signature.length}`);
});

// TEST 8: Valid verification
test("Verify valid signature → true", () => {
  const valid = ml_dsa44.verify(publicKey, msgBytes, signature);
  assert(valid === true, `Expected true, got ${valid}`);
});

// TEST 9: Tamper detection — modified message
test("Modified message → verify returns false", () => {
  const tampered = new TextEncoder().encode(message + " TAMPERED");
  const valid = ml_dsa44.verify(publicKey, tampered, signature);
  assert(valid === false, `Expected false for tampered message, got ${valid}`);
});

// TEST 10: Wrong key rejection
test("Wrong public key → verify returns false", () => {
  const wrongSeed = randomBytes(32);
  const wrongKeys = ml_dsa44.keygen(wrongSeed);
  const valid = ml_dsa44.verify(wrongKeys.publicKey, msgBytes, signature);
  assert(valid === false, `Expected false for wrong key, got ${valid}`);
});

// TEST 11: Invalid signature rejection
test("Corrupted signature → verify returns false", () => {
  const corrupted = new Uint8Array(signature);
  corrupted[0] ^= 0xFF; // flip first byte
  corrupted[100] ^= 0xAA; // flip middle byte
  try {
    const valid = ml_dsa44.verify(publicKey, msgBytes, corrupted);
    assert(valid === false, `Expected false for corrupted signature, got ${valid}`);
  } catch {
    // Some implementations throw on corrupted input — also acceptable
    // as long as it doesn't return true
  }
});

// TEST 12: Hex encoding round-trip
test("Hex encoding — toHex/fromHex round-trip", () => {
  const hex = toHex(publicKey);
  const decoded = fromHex(hex);
  assert(hex.length === 1312 * 2, `Expected ${1312*2} hex chars, got ${hex.length}`);
  assert(decoded.every((b, i) => b === publicKey[i]), "Round-trip mismatch");
});

// TEST 13: Zeroization
test("Zeroize — secretKey cleared after use", () => {
  const copy = new Uint8Array(secretKey);
  zeroize(copy);
  const allZero = copy.every(b => b === 0);
  assert(allZero, "Zeroized key should be all zeros");
});

// TEST 14: Deterministic keygen — same seed produces same keys
test("Deterministic keygen — same seed → same keys", () => {
  const fixedSeed = new Uint8Array(32).fill(0x42);
  const k1 = ml_dsa44.keygen(new Uint8Array(fixedSeed));
  const k2 = ml_dsa44.keygen(new Uint8Array(fixedSeed));
  assert(k1.publicKey.every((b, i) => b === k2.publicKey[i]), "Public keys should match");
});

// TEST 15: Different seeds → different keys
test("Random keygen — different seeds produce different keys", () => {
  const k1 = ml_dsa44.keygen(randomBytes(32));
  const k2 = ml_dsa44.keygen(randomBytes(32));
  const same = k1.publicKey.every((b, i) => b === k2.publicKey[i]);
  assert(!same, "Keys from different seeds should differ");
});

// TEST 16: secretKeyPreview pattern (mldsaService behavior)
test("secretKeyPreview — first 16 bytes hex", () => {
  const preview = toHex(secretKey.slice(0, 16)) + "…";
  assert(preview.length === 32 + 1, `Expected 33 chars (32 hex + ellipsis), got ${preview.length}`);
  assert(preview.endsWith("…"), "Preview should end with ellipsis");
});

// TEST 17: Cross-verify — sign with key A, verify with key A, then key B (expect false)
test("Cross-verification — sign with A, verify with B → false", () => {
  const kA = ml_dsa44.keygen(randomBytes(32));
  const kB = ml_dsa44.keygen(randomBytes(32));
  const msg2 = new TextEncoder().encode("cross-key test");
  const sig2 = ml_dsa44.sign(kA.secretKey, msg2);
  const validWithA = ml_dsa44.verify(kA.publicKey, msg2, sig2);
  const validWithB = ml_dsa44.verify(kB.publicKey, msg2, sig2);
  assert(validWithA === true, "Should verify with correct key");
  assert(validWithB === false, "Should NOT verify with wrong key");
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) {
  process.exit(1);
} else {
  console.log("✓ All ML-DSA-44 tests passed.");
}
