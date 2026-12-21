import { ml_dsa44 } from "./node_modules/@noble/post-quantum/ml-dsa.js";

const seed = new Uint8Array(32).fill(1);
const keys = ml_dsa44.keygen(seed);
const msg = new TextEncoder().encode("test message");
const s1 = ml_dsa44.sign(keys.secretKey, msg);
const s2 = ml_dsa44.sign(keys.secretKey, msg);
const same = s1.every((b, i) => b === s2[i]);
console.log("Deterministic signing (same sig each call):", same);
console.log("sig1 verifies:", ml_dsa44.verify(keys.publicKey, msg, s1));
console.log("sig2 verifies:", ml_dsa44.verify(keys.publicKey, msg, s2));
// Check if there's a randomize option
console.log("ml_dsa44 keys:", Object.keys(ml_dsa44));
