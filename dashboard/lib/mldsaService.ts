/**
 * mldsaService.ts
 * ML-DSA-44 (FIPS 204) cryptographic operations using @noble/post-quantum.
 *
 * SECURITY RULES — strictly enforced:
 * - Private keys NEVER leave the browser.
 * - Private keys are NEVER logged or persisted.
 * - Private keys live only in memory as Uint8Array.
 * - crypto.getRandomValues() is the entropy source (via @noble/post-quantum internals).
 * - No custom cryptographic primitives.
 */

// Dynamic import to ensure this only runs in the browser
// (Next.js may try to execute this on the server during SSR build)
let _mlDsa44: typeof import("@noble/post-quantum/ml-dsa.js").ml_dsa44 | null = null;

async function getMlDsa44() {
  if (_mlDsa44) return _mlDsa44;
  const mod = await import("@noble/post-quantum/ml-dsa.js");
  _mlDsa44 = mod.ml_dsa44;
  return _mlDsa44;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface KeyPair {
  publicKey:    Uint8Array;
  /** Private key — keep in memory only, never persist or transmit */
  secretKey:    Uint8Array;
  publicKeyHex: string;
  /** First 16 bytes shown publicly; full key exported only on explicit user action */
  secretKeyPreview: string;
  generatedAt:  number; // unix ms
}

export interface SignResult {
  signature:    Uint8Array;
  signatureHex: string;
  messageText:  string;
  signedAt:     number;
}

export interface VerifyResult {
  valid:   boolean;
  message: string;
}

export const ML_DSA_44_PARAMS = {
  algorithm:      "ML-DSA-44",
  standard:       "FIPS 204",
  securityLevel:  "NIST Level 2 (128-bit post-quantum)",
  publicKeyBytes: 1312,
  secretKeyBytes: 2560,
  signatureBytes: 2420,
  basis:          "Module lattices (CRYSTALS-Dilithium)",
  quantumSafe:    true,
  note:           "Not constant-time in JS. Suitable for demonstration. Use a native implementation for production.",
} as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/\s/g, "");
  if (clean.length % 2 !== 0) throw new Error("Invalid hex string length.");
  if (!/^[0-9a-fA-F]*$/.test(clean)) throw new Error("Invalid hex string characters.");
  const result = new Uint8Array(clean.length / 2);
  for (let i = 0; i < result.length; i++) {
    result[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return result;
}

/** Securely zero a Uint8Array to remove sensitive key material from memory */
export function zeroize(arr: Uint8Array): void {
  arr.fill(0);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate an ML-DSA-44 key pair.
 * Uses crypto.getRandomValues() internally (via @noble/post-quantum).
 * The returned secretKey must be zeroized when no longer needed.
 */
export async function generateKeyPair(): Promise<KeyPair> {
  if (typeof window === "undefined") {
    throw new Error("Key generation must run in the browser.");
  }
  const mlDsa = await getMlDsa44();

  // Generate a cryptographically secure 32-byte seed using Web Crypto API
  const seed = new Uint8Array(32);
  crypto.getRandomValues(seed);

  const keys = mlDsa.keygen(seed);
  // Zeroize the seed after use
  seed.fill(0);

  return {
    publicKey:        keys.publicKey,
    secretKey:        keys.secretKey,
    publicKeyHex:     toHex(keys.publicKey),
    secretKeyPreview: toHex(keys.secretKey.slice(0, 16)) + "…",
    generatedAt:      Date.now(),
  };
}

/**
 * Sign a UTF-8 message with an ML-DSA-44 secret key.
 * Uses randomized signing (default) — different signature each call.
 */
export async function signMessage(message: string, secretKey: Uint8Array): Promise<SignResult> {
  if (typeof window === "undefined") throw new Error("Signing must run in the browser.");
  if (!message.trim()) throw new Error("Message cannot be empty.");
  if (secretKey.length !== ML_DSA_44_PARAMS.secretKeyBytes) {
    throw new Error(`Invalid secret key length: expected ${ML_DSA_44_PARAMS.secretKeyBytes}, got ${secretKey.length}`);
  }

  const mlDsa   = await getMlDsa44();
  const msgBytes = new TextEncoder().encode(message);
  const sig      = mlDsa.sign(secretKey, msgBytes);

  return {
    signature:    sig,
    signatureHex: toHex(sig),
    messageText:  message,
    signedAt:     Date.now(),
  };
}

/**
 * Verify an ML-DSA-44 signature.
 * @param message  — the message text to verify (UTF-8)
 * @param sigHex   — hex-encoded signature
 * @param pubKeyHex — hex-encoded public key
 */
export async function verifySignature(
  message:    string,
  sigHex:     string,
  pubKeyHex:  string,
): Promise<VerifyResult> {
  if (typeof window === "undefined") throw new Error("Verification must run in the browser.");

  try {
    const mlDsa    = await getMlDsa44();
    const msgBytes = new TextEncoder().encode(message);
    const sig      = fromHex(sigHex);
    const pubKey   = fromHex(pubKeyHex);

    if (pubKey.length !== ML_DSA_44_PARAMS.publicKeyBytes) {
      return { valid: false, message: `Invalid public key size: expected ${ML_DSA_44_PARAMS.publicKeyBytes} bytes, got ${pubKey.length}` };
    }
    if (sig.length !== ML_DSA_44_PARAMS.signatureBytes) {
      return { valid: false, message: `Invalid signature size: expected ${ML_DSA_44_PARAMS.signatureBytes} bytes, got ${sig.length}` };
    }

    const valid = mlDsa.verify(pubKey, msgBytes, sig);
    return {
      valid,
      message: valid ? "Signature is valid." : "Signature verification failed — message or key does not match.",
    };
  } catch (err) {
    return {
      valid: false,
      message: err instanceof Error ? `Verification error: ${err.message}` : "Verification failed.",
    };
  }
}

/** Export public key as hex — safe to share */
export function exportPublicKeyHex(kp: KeyPair): string {
  return kp.publicKeyHex;
}

/**
 * Export secret key as hex — ONLY after explicit user confirmation.
 * Caller is responsible for showing a security warning before calling this.
 */
export function exportSecretKeyHex(kp: KeyPair): string {
  return toHex(kp.secretKey);
}

/** Convert hex string to downloadable JSON blob */
export function buildExportBlob(data: Record<string, string>): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
}

// ─── Algorithm comparison data ────────────────────────────────────────────────

export interface AlgorithmSpec {
  name:            string;
  standard:        string;
  basis:           string;
  publicKeyBytes:  number;
  secretKeyBytes:  number;
  signatureBytes:  number;
  securityBits:    number;
  quantumSafe:     boolean;
  usedIn:          string;
  note:            string;
}

export const ALGORITHM_COMPARISON: AlgorithmSpec[] = [
  {
    name:           "ECDSA (secp256k1)",
    standard:       "SEC 1 / ANSI X9.62",
    basis:          "Elliptic curve discrete logarithm",
    publicKeyBytes: 33,
    secretKeyBytes: 32,
    signatureBytes: 64,
    securityBits:   128,
    quantumSafe:    false,
    usedIn:         "Ethereum/EVM transaction signing (MetaMask, QMS user wallets)",
    note:           "Broken by Shor's algorithm on a sufficiently powerful quantum computer.",
  },
  {
    name:           "Ed25519",
    standard:       "RFC 8032",
    basis:          "Edwards-curve discrete logarithm (Curve25519)",
    publicKeyBytes: 32,
    secretKeyBytes: 64,
    signatureBytes: 64,
    securityBits:   128,
    quantumSafe:    false,
    usedIn:         "QMS finality layer (hybrid component with ML-DSA-44)",
    note:           "Classical security only. Provides fallback if ML-DSA has an unexpected flaw.",
  },
  {
    name:           "ML-DSA-44",
    standard:       "FIPS 204 (NIST, Aug 2024)",
    basis:          "Module lattices (CRYSTALS-Dilithium)",
    publicKeyBytes: 1312,
    secretKeyBytes: 2560,
    signatureBytes: 2420,
    securityBits:   128,
    quantumSafe:    true,
    usedIn:         "QMS finality layer (hybrid component with Ed25519)",
    note:           "Secure against both classical and quantum adversaries. NIST-standardized.",
  },
];
