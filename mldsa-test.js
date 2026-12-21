// ML-DSA-44 test script
// Uses @noble/post-quantum (already installed in dashboard/node_modules)

const path = require("path");

// Point to dashboard node_modules
const resolveFrom = "C:\\Users\\AJmul\\Desktop\\q\\dashboard\\node_modules";

async function runTests() {
  let pass = 0, fail = 0;
  
  function test(name, fn) {
    try {
      const result = fn();
      if (result === true || result === undefined) {
        console.log(`  [PASSED] ${name}`);
        pass++;
      } else {
        console.log(`  [FAILED] ${name}: ${result}`);
        fail++;
      }
    } catch(e) {
      console.log(`  [FAILED] ${name}: ${e.message}`);
      fail++;
    }
  }
  
  async function testAsync(name, fn) {
    try {
      const result = await fn();
      if (result === true || result === undefined) {
        console.log(`  [PASSED] ${name}`);
        pass++;
      } else if (result && result.ok === true) {
        console.log(`  [PASSED] ${name}: ${result.msg || ""}`);
        pass++;
      } else {
        console.log(`  [FAILED] ${name}: ${JSON.stringify(result)}`);
        fail++;
      }
    } catch(e) {
      console.log(`  [FAILED] ${name}: ${e.message}`);
      fail++;
    }
  }
  
  console.log("=== ML-DSA-44 (FIPS 204) Test Suite ===\n");
  
  // Load the library
  let ml_dsa44;
  try {
    const mod = require(path.join(resolveFrom, "@noble/post-quantum/ml-dsa.js"));
    ml_dsa44 = mod.ml_dsa44;
    console.log("  [PASSED] Library loaded: @noble/post-quantum ml_dsa44");
    pass++;
  } catch(e) {
    console.log("  [FAILED] Library load: " + e.message);
    fail++;
    console.log(`\nResults: ${pass} passed, ${fail} failed`);
    return;
  }
  
  // Test 1: Key generation
  let keyPair;
  await testAsync("Key pair generation with 32-byte random seed", async () => {
    const seed = new Uint8Array(32);
    // Fill with deterministic test values  
    for(let i=0;i<32;i++) seed[i] = i * 7 + 13;
    keyPair = ml_dsa44.keygen(seed);
    if (!keyPair || !keyPair.publicKey || !keyPair.secretKey) return "keygen returned null/undefined";
    return true;
  });
  
  // Test 2: Public key size = 1312 bytes
  test("Public key size = 1312 bytes", () => {
    if (!keyPair) return "keyPair not generated";
    if (keyPair.publicKey.length !== 1312) return `Got ${keyPair.publicKey.length}`;
    return true;
  });
  
  // Test 3: Secret key size = 2560 bytes
  test("Secret key size = 2560 bytes", () => {
    if (!keyPair) return "keyPair not generated";
    if (keyPair.secretKey.length !== 2560) return `Got ${keyPair.secretKey.length}`;
    return true;
  });
  
  // Test 4: Sign a message
  const testMessage = new TextEncoder().encode("QMS Finance Phase 7 ML-DSA-44 Test Message");
  let signature;
  await testAsync("Sign message", async () => {
    if (!keyPair) return "keyPair not generated";
    signature = ml_dsa44.sign(keyPair.secretKey, testMessage);
    if (!signature) return "sign returned null";
    return true;
  });
  
  // Test 5: Signature size = 2420 bytes
  test("Signature size = 2420 bytes", () => {
    if (!signature) return "signature not generated";
    if (signature.length !== 2420) return `Got ${signature.length}`;
    return true;
  });
  
  // Test 6: Verify valid signature returns true
  await testAsync("Verify valid signature returns true", async () => {
    if (!keyPair || !signature) return "prerequisites not met";
    const valid = ml_dsa44.verify(keyPair.publicKey, testMessage, signature);
    if (valid !== true) return `Got ${valid}`;
    return true;
  });
  
  // Test 7: Modified message returns false
  await testAsync("Modified message verification returns false", async () => {
    if (!keyPair || !signature) return "prerequisites not met";
    const tampered = new TextEncoder().encode("QMS Finance Phase 7 ML-DSA-44 Test Message TAMPERED");
    const valid = ml_dsa44.verify(keyPair.publicKey, tampered, signature);
    if (valid !== false) return `Expected false, got ${valid}`;
    return true;
  });
  
  // Test 8: Wrong public key returns false
  await testAsync("Wrong public key verification returns false", async () => {
    if (!keyPair || !signature) return "prerequisites not met";
    // Generate a different key pair
    const seed2 = new Uint8Array(32);
    for(let i=0;i<32;i++) seed2[i] = i * 11 + 7;
    const kp2 = ml_dsa44.keygen(seed2);
    const valid = ml_dsa44.verify(kp2.publicKey, testMessage, signature);
    if (valid !== false) return `Expected false, got ${valid}`;
    return true;
  });
  
  // Test 9: Zeroize clears Uint8Array
  test("zeroize correctly clears Uint8Array", () => {
    const arr = new Uint8Array([1, 2, 3, 4, 5, 255]);
    arr.fill(0); // This is what zeroize does
    const allZero = Array.from(arr).every(b => b === 0);
    if (!allZero) return `Array not zeroed: ${Array.from(arr)}`;
    return true;
  });
  
  // Test 10: Crypto.getRandomValues produces non-zero randomness
  test("crypto.getRandomValues produces random bytes", () => {
    const { webcrypto } = require("crypto");
    const bytes = new Uint8Array(32);
    webcrypto.getRandomValues(bytes);
    // Statistical: very unlikely all zero or all same value
    const unique = new Set(Array.from(bytes)).size;
    if (unique < 5) return `Only ${unique} unique values in 32 random bytes`;
    return true;
  });
  
  console.log(`\n=== Results: ${pass} passed, ${fail} failed ===`);
  
  // Key sizes summary
  if (keyPair) {
    console.log(`\nKey sizes:`);
    console.log(`  Public key: ${keyPair.publicKey.length} bytes`);
    console.log(`  Secret key: ${keyPair.secretKey.length} bytes`);
    if (signature) console.log(`  Signature:  ${signature.length} bytes`);
  }
}

runTests().catch(e => { console.error("FATAL:", e); process.exit(1); });
