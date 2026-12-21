/**
 * pqKeyManagement.ts
 * Secure key backup, recovery, and rotation for PQ Wallet
 * 
 * Phase 12: Production Readiness
 * 
 * SECURITY RULES:
 * - Secret keys NEVER stored in localStorage
 * - Secret keys NEVER transmitted to servers
 * - Backup encryption uses user-provided password
 * - Recovery requires explicit user confirmation
 * - Key rotation requires on-chain authorization
 */

import { keccak256 } from "viem";
import type { KeyPair } from "./mldsaService";
import { generateKeyPair, zeroize } from "./mldsaService";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface KeyMetadata {
  publicKeyHex:  string;
  pubKeyHash:    string;
  generatedAt:   number;
  label:         string;
  isActive:      boolean;
  registeredAt?: number;
  rotatedAt?:    number;
}

export interface EncryptedKeyBackup {
  version:       string;      // "1.0"
  algorithm:     string;      // "AES-GCM"
  publicKeyHex:  string;      // Unencrypted (public)
  pubKeyHash:    string;      // Unencrypted (public)
  encryptedData: string;      // Base64 encrypted secret key
  iv:            string;      // Base64 initialization vector
  salt:          string;      // Base64 PBKDF2 salt
  createdAt:     number;
  label:         string;
}

export interface KeyRotationPlan {
  currentPubKeyHash: string;
  newPubKeyHash:     string;
  registeredAt:      number;
  estimatedGas:      number;
  deadline:          number;  // Unix timestamp
  status:            "pending" | "ready" | "executed" | "failed";
}

export interface RecoveryVerification {
  success:       boolean;
  publicKeyHex?: string;
  pubKeyHash?:   string;
  error?:        string;
}

// ─── Key Backup (Browser-side Encryption) ──────────────────────────────────────

/**
 * Create an encrypted backup of the ML-DSA-44 secret key.
 * Uses Web Crypto API (AES-GCM + PBKDF2).
 * 
 * CRITICAL: User must securely store the password. Lost password = lost key.
 * 
 * @param keyPair - The ML-DSA-44 key pair to backup
 * @param password - User-provided password (min 12 characters recommended)
 * @param label - Optional label for the backup
 * @returns Encrypted backup object (safe to download/store)
 */
export async function createKeyBackup(
  keyPair: KeyPair,
  password: string,
  label = "ML-DSA-44 Key Backup",
): Promise<EncryptedKeyBackup> {
  if (typeof window === "undefined") {
    throw new Error("Key backup must run in browser (requires Web Crypto API)");
  }
  
  if (!password || password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }
  
  // Generate salt for PBKDF2
  const salt = crypto.getRandomValues(new Uint8Array(16));
  
  // Derive encryption key from password using PBKDF2
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  
  const encryptionKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  
  // Generate IV for AES-GCM
  const iv = crypto.getRandomValues(new Uint8Array(12));
  
  // Encrypt the secret key
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    encryptionKey,
    keyPair.secretKey as BufferSource
  );
  
  // Compute public key hash
  const pubKeyHash = keccak256(keyPair.publicKey);
  
  return {
    version: "1.0",
    algorithm: "AES-GCM",
    publicKeyHex: keyPair.publicKeyHex,
    pubKeyHash,
    encryptedData: btoa(String.fromCharCode(...new Uint8Array(encrypted))),
    iv: btoa(String.fromCharCode(...iv)),
    salt: btoa(String.fromCharCode(...salt)),
    createdAt: Date.now(),
    label,
  };
}

/**
 * Recover an ML-DSA-44 secret key from an encrypted backup.
 * 
 * @param backup - The encrypted backup object
 * @param password - The password used to create the backup
 * @returns Recovered key pair
 */
export async function recoverKeyFromBackup(
  backup: EncryptedKeyBackup,
  password: string,
): Promise<KeyPair> {
  if (typeof window === "undefined") {
    throw new Error("Key recovery must run in browser (requires Web Crypto API)");
  }
  
  if (backup.version !== "1.0") {
    throw new Error(`Unsupported backup version: ${backup.version}`);
  }
  
  if (backup.algorithm !== "AES-GCM") {
    throw new Error(`Unsupported encryption algorithm: ${backup.algorithm}`);
  }
  
  // Decode Base64 strings
  const encryptedData = Uint8Array.from(atob(backup.encryptedData), c => c.charCodeAt(0));
  const iv = Uint8Array.from(atob(backup.iv), c => c.charCodeAt(0));
  const salt = Uint8Array.from(atob(backup.salt), c => c.charCodeAt(0));
  
  // Derive decryption key from password
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  
  const decryptionKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  
  // Decrypt the secret key
  let secretKey: Uint8Array;
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      decryptionKey,
      encryptedData
    );
    secretKey = new Uint8Array(decrypted);
  } catch (e) {
    throw new Error("Decryption failed. Incorrect password or corrupted backup.");
  }
  
  // Reconstruct public key from hex
  const publicKey = hexToBytes(backup.publicKeyHex);
  
  // Verify the recovered key pair
  const computedPubKeyHash = keccak256(publicKey);
  if (computedPubKeyHash.toLowerCase() !== backup.pubKeyHash.toLowerCase()) {
    // Zeroize on verification failure
    secretKey.fill(0);
    throw new Error("Key verification failed. Public key hash mismatch.");
  }
  
  return {
    publicKey,
    secretKey,
    publicKeyHex: backup.publicKeyHex,
    secretKeyPreview: toHex(secretKey.slice(0, 16)) + "…",
    generatedAt: backup.createdAt,
  };
}

/**
 * Verify an encrypted backup without decrypting the secret key.
 * Checks format, version, and public key hash integrity.
 */
export function verifyBackupIntegrity(backup: EncryptedKeyBackup): RecoveryVerification {
  try {
    // Check required fields
    if (!backup.version || !backup.algorithm || !backup.encryptedData || !backup.iv || !backup.salt) {
      return { success: false, error: "Missing required fields" };
    }
    
    // Check version
    if (backup.version !== "1.0") {
      return { success: false, error: `Unsupported version: ${backup.version}` };
    }
    
    // Check algorithm
    if (backup.algorithm !== "AES-GCM") {
      return { success: false, error: `Unsupported algorithm: ${backup.algorithm}` };
    }
    
    // Verify public key hex format
    if (!backup.publicKeyHex || backup.publicKeyHex.length !== 2624) { // 1312 bytes = 2624 hex chars
      return { success: false, error: "Invalid public key format" };
    }
    
    // Verify public key hash
    const publicKey = hexToBytes(backup.publicKeyHex);
    const computedHash = keccak256(publicKey);
    if (computedHash.toLowerCase() !== backup.pubKeyHash.toLowerCase()) {
      return { success: false, error: "Public key hash mismatch" };
    }
    
    // Verify Base64 encoding
    try {
      atob(backup.encryptedData);
      atob(backup.iv);
      atob(backup.salt);
    } catch (e) {
      return { success: false, error: "Invalid Base64 encoding" };
    }
    
    return {
      success: true,
      publicKeyHex: backup.publicKeyHex,
      pubKeyHash: backup.pubKeyHash,
    };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Verification failed",
    };
  }
}

// ─── Key Rotation ──────────────────────────────────────────────────────────────

/**
 * Plan a key rotation (does not execute on-chain).
 * Returns a rotation plan with estimated gas and deadline.
 */
export async function planKeyRotation(
  currentPubKeyHash: string,
  newKeyPair: KeyPair,
  estimatedGas = 50000,
): Promise<KeyRotationPlan> {
  const newPubKeyHash = keccak256(newKeyPair.publicKey);
  const now = Math.floor(Date.now() / 1000);
  
  return {
    currentPubKeyHash,
    newPubKeyHash,
    registeredAt: now,
    estimatedGas,
    deadline: now + 3600, // 1 hour from now
    status: "pending",
  };
}

/**
 * Validate a key rotation plan before execution.
 */
export function validateRotationPlan(plan: KeyRotationPlan): ValidationResult[] {
  const results: ValidationResult[] = [];
  const now = Math.floor(Date.now() / 1000);
  
  // Check deadline
  const deadlineValid = plan.deadline > now;
  results.push({
    valid: deadlineValid,
    level: deadlineValid ? "success" : "error",
    category: "ROTATION",
    message: deadlineValid ? "Deadline valid" : "Rotation plan expired",
    details: deadlineValid 
      ? `Expires in ${Math.floor((plan.deadline - now) / 60)} minutes` 
      : `Expired ${Math.floor((now - plan.deadline) / 60)} minutes ago`,
    timestamp: Date.now(),
  });
  
  // Check hashes are different
  const hashesUnique = plan.currentPubKeyHash !== plan.newPubKeyHash;
  results.push({
    valid: hashesUnique,
    level: hashesUnique ? "success" : "error",
    category: "ROTATION",
    message: hashesUnique ? "New key is different" : "New key same as current",
    timestamp: Date.now(),
  });
  
  return results;
}

// ─── Key Metadata Management ───────────────────────────────────────────────────

const METADATA_KEY = "qms_pq_key_metadata";

/**
 * Save key metadata to localStorage (public data only).
 * NEVER stores secret keys.
 */
export function saveKeyMetadata(metadata: KeyMetadata): void {
  if (typeof window === "undefined") return;
  
  // Safety check: ensure no secret key data
  const safe = {
    publicKeyHex: metadata.publicKeyHex,
    pubKeyHash: metadata.pubKeyHash,
    generatedAt: metadata.generatedAt,
    label: metadata.label,
    isActive: metadata.isActive,
    registeredAt: metadata.registeredAt,
    rotatedAt: metadata.rotatedAt,
  };
  
  try {
    const existing = loadAllKeyMetadata();
    // Replace or add
    const index = existing.findIndex(m => m.pubKeyHash === metadata.pubKeyHash);
    if (index >= 0) {
      existing[index] = safe;
    } else {
      existing.push(safe);
    }
    
    localStorage.setItem(METADATA_KEY, JSON.stringify(existing));
  } catch (e) {
    console.error("Failed to save key metadata:", e);
  }
}

/**
 * Load all key metadata from localStorage.
 */
export function loadAllKeyMetadata(): KeyMetadata[] {
  if (typeof window === "undefined") return [];
  
  try {
    const raw = localStorage.getItem(METADATA_KEY);
    if (!raw) return [];
    
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("Failed to load key metadata:", e);
    return [];
  }
}

/**
 * Get active key metadata (most recently registered).
 */
export function getActiveKeyMetadata(): KeyMetadata | null {
  const all = loadAllKeyMetadata();
  const active = all.filter(m => m.isActive);
  if (active.length === 0) return null;
  
  // Return most recent
  return active.reduce((latest, current) =>
    (current.registeredAt || 0) > (latest.registeredAt || 0) ? current : latest
  );
}

/**
 * Mark a key as inactive (after rotation).
 */
export function deactivateKey(pubKeyHash: string): void {
  const all = loadAllKeyMetadata();
  const updated = all.map(m =>
    m.pubKeyHash === pubKeyHash ? { ...m, isActive: false, rotatedAt: Date.now() } : m
  );
  
  if (typeof window !== "undefined") {
    localStorage.setItem(METADATA_KEY, JSON.stringify(updated));
  }
}

// ─── Helper Functions ──────────────────────────────────────────────────────────

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, "").replace(/\s/g, "");
  if (clean.length % 2 !== 0) throw new Error("Invalid hex length");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

// Re-export ValidationResult type for convenience
interface ValidationResult {
  valid: boolean;
  level: "success" | "warning" | "error" | "info";
  category: string;
  message: string;
  details?: string;
  timestamp: number;
}

// ─── Secure Download Helper ────────────────────────────────────────────────────

/**
 * Create a downloadable encrypted backup file.
 * 
 * @param backup - The encrypted backup object
 * @param filename - Optional filename (default: "pq-wallet-backup-[timestamp].json")
 */
export function downloadBackup(backup: EncryptedKeyBackup, filename?: string): void {
  if (typeof window === "undefined") {
    throw new Error("Download must run in browser");
  }
  
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `pq-wallet-backup-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parse an uploaded backup file.
 */
export async function parseBackupFile(file: File): Promise<EncryptedKeyBackup> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const json = e.target?.result as string;
        const backup = JSON.parse(json) as EncryptedKeyBackup;
        
        // Verify it's a valid backup structure
        const verification = verifyBackupIntegrity(backup);
        if (!verification.success) {
          reject(new Error(`Invalid backup file: ${verification.error}`));
          return;
        }
        
        resolve(backup);
      } catch (err) {
        reject(new Error("Failed to parse backup file. Invalid JSON."));
      }
    };
    
    reader.onerror = () => {
      reject(new Error("Failed to read backup file."));
    };
    
    reader.readAsText(file);
  });
}
