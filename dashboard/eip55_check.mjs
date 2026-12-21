/**
 * EIP-55 checksum verification for 0x575D7EF206B5649b1185034C74f9fBE61b0B00B3
 * Uses Node.js built-in crypto for keccak256 via createHash('sha3-256')
 * Note: sha3-256 ≠ keccak256. We use the 'keccak' npm package if available,
 * otherwise fall back to structural validation only.
 */

const supplied = "0x575D7EF206B5649b1185034C74f9fBE61b0B00B3";
const addrLower = supplied.slice(2).toLowerCase();

// Structural checks (independent of checksum)
const lengthOk  = addrLower.length === 40;
const hexOk     = /^[0-9a-f]{40}$/.test(addrLower);
const nonZero   = addrLower !== "0".repeat(40);

console.log("=== EIP-55 Address Validation ===");
console.log("Input:         " + supplied);
console.log("Lowercase hex: " + addrLower);
console.log("Length = 40:   " + lengthOk);
console.log("All hex chars: " + hexOk);
console.log("Non-zero:      " + nonZero);

// Attempt EIP-55 checksum via keccak (js-sha3 or ethers if available)
let checksumVerified = false;
let checksumNote = "";

try {
  // Try ethers v6 (may be installed in dashboard)
  const { ethers } = await import("ethers");
  const checksummed = ethers.getAddress(supplied.toLowerCase());
  const match = checksummed === supplied;
  checksumVerified = match;
  checksumNote = match
    ? "EIP-55 checksum VALID (verified via ethers.getAddress)"
    : `EIP-55 checksum MISMATCH — expected: ${checksummed}`;
  console.log("Checksum:      " + checksumNote);
} catch {
  try {
    // Try viem (also installed)
    const { getAddress, isAddress } = await import("viem");
    const valid = isAddress(supplied);
    if (valid) {
      const canonical = getAddress(supplied);
      const match = canonical === supplied;
      checksumVerified = match;
      checksumNote = match
        ? "EIP-55 checksum VALID (verified via viem.getAddress)"
        : `EIP-55 checksum MISMATCH — expected: ${canonical}`;
    } else {
      checksumNote = "viem.isAddress returned false";
    }
    console.log("Checksum:      " + checksumNote);
  } catch (e2) {
    checksumNote = "Could not verify EIP-55 checksum (no keccak library available): " + e2.message;
    console.log("Checksum:      " + checksumNote);
  }
}

console.log("FORMAT VALID:  " + (lengthOk && hexOk && nonZero));
console.log("EIP55 VALID:   " + checksumVerified);
