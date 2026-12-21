/**
 * pqValidationService.ts
 * Enhanced validation and security checking for PQ Wallet
 * 
 * Phase 11: Real On-chain Validation & Security Hardening
 */

import { keccak256 } from "viem";
import type { PQWalletAccount, PQWalletState, PQSignedOp } from "./pqWalletService";
import { verifySignature } from "./mldsaService";

// ─── Validation Result Types ───────────────────────────────────────────────────

export interface ValidationResult {
  valid:    boolean;
  level:    "success" | "warning" | "error" | "info";
  category: string;
  message:  string;
  details?: string;
  timestamp: number;
}

export interface SecurityCheckResult {
  passed:    number;
  failed:    number;
  warnings:  number;
  checks:    ValidationResult[];
  overall:   "pass" | "fail" | "warning";
}

// ─── Deployment Validation ─────────────────────────────────────────────────────

export async function validateDeployment(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  
  if (!wallet) {
    results.push({
      valid: false,
      level: "error",
      category: "DEPLOY",
      message: "No wallet data found",
      details: "Create a wallet first by deploying a PQSmartAccount contract",
      timestamp: Date.now(),
    });
    return results;
  }
  
  // Check if contract is deployed
  if (!wallet.contractAddress) {
    results.push({
      valid: false,
      level: "warning",
      category: "DEPLOY",
      message: "Contract not deployed",
      details: "Deploy PQSmartAccount contract to QMS Testnet",
      timestamp: Date.now(),
    });
  } else {
    results.push({
      valid: true,
      level: "success",
      category: "DEPLOY",
      message: "Contract deployed",
      details: `Address: ${wallet.contractAddress}`,
      timestamp: Date.now(),
    });
    
    // Verify contract state matches wallet data
    if (contractState) {
      // Check owner
      const ownerMatches = contractState.owner.toLowerCase() === wallet.ownerEoa.toLowerCase();
      results.push({
        valid: ownerMatches,
        level: ownerMatches ? "success" : "error",
        category: "DEPLOY",
        message: ownerMatches ? "Owner address verified" : "Owner address mismatch",
        details: ownerMatches 
          ? `Owner: ${contractState.owner}` 
          : `Expected: ${wallet.ownerEoa}, Got: ${contractState.owner}`,
        timestamp: Date.now(),
      });
      
      // Check chainId
      const chainIdMatches = Number(contractState.chainId) === wallet.chainId;
      results.push({
        valid: chainIdMatches,
        level: chainIdMatches ? "success" : "error",
        category: "DEPLOY",
        message: chainIdMatches ? "Chain ID correct" : "Chain ID mismatch",
        details: chainIdMatches 
          ? `Chain: ${contractState.chainId}` 
          : `Expected: ${wallet.chainId}, Got: ${contractState.chainId}`,
        timestamp: Date.now(),
      });
      
      // Check deployment age
      if (wallet.deployedAt) {
        const ageHours = (Date.now() - wallet.deployedAt) / (1000 * 60 * 60);
        results.push({
          valid: true,
          level: "info",
          category: "DEPLOY",
          message: "Deployment age",
          details: ageHours < 1 
            ? `${Math.floor(ageHours * 60)} minutes ago` 
            : `${Math.floor(ageHours)} hours ago`,
          timestamp: Date.now(),
        });
      }
    } else {
      results.push({
        valid: false,
        level: "warning",
        category: "DEPLOY",
        message: "Cannot read contract state",
        details: "RPC error or contract not found on-chain",
        timestamp: Date.now(),
      });
    }
  }
  
  return results;
}

// ─── Public Key Registration Validation ───────────────────────────────────────

export async function validateRegistration(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  
  if (!wallet) {
    results.push({
      valid: false,
      level: "error",
      category: "REGISTER",
      message: "No wallet data",
      timestamp: Date.now(),
    });
    return results;
  }
  
  if (!wallet.mlDsaPubKeyHex || !wallet.mlDsaPubKeyHash) {
    results.push({
      valid: false,
      level: "warning",
      category: "REGISTER",
      message: "No ML-DSA-44 key generated",
      details: "Generate a key pair first",
      timestamp: Date.now(),
    });
    return results;
  }
  
  // Verify public key hash computation
  function hexToBytes(hex: string): Uint8Array {
    const clean = hex.replace(/^0x/, "");
    return new Uint8Array(clean.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
  }
  
  const pubKeyBytes = hexToBytes(wallet.mlDsaPubKeyHex);
  const computedHash = keccak256(pubKeyBytes);
  const hashMatches = computedHash.toLowerCase() === wallet.mlDsaPubKeyHash.toLowerCase();
  
  results.push({
    valid: hashMatches,
    level: hashMatches ? "success" : "error",
    category: "REGISTER",
    message: hashMatches ? "Public key hash valid" : "Public key hash mismatch",
    details: hashMatches 
      ? "Local computation matches stored hash" 
      : `Computed: ${computedHash}, Stored: ${wallet.mlDsaPubKeyHash}`,
    timestamp: Date.now(),
  });
  
  // Check on-chain registration
  if (contractState) {
    const isRegistered = contractState.pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000";
    
    if (isRegistered) {
      const onChainMatches = contractState.pubKeyHash.toLowerCase() === wallet.mlDsaPubKeyHash.toLowerCase();
      results.push({
        valid: onChainMatches,
        level: onChainMatches ? "success" : "error",
        category: "REGISTER",
        message: onChainMatches ? "Public key registered on-chain" : "Public key hash mismatch on-chain",
        details: onChainMatches 
          ? `Hash: ${contractState.pubKeyHash.slice(0, 20)}...${contractState.pubKeyHash.slice(-10)}` 
          : `Expected: ${wallet.mlDsaPubKeyHash}, Got: ${contractState.pubKeyHash}`,
        timestamp: Date.now(),
      });
      
      if (onChainMatches) {
        results.push({
          valid: true,
          level: "success",
          category: "REGISTER",
          message: "Registration verified",
          details: "Public key commitment stored on-chain correctly",
          timestamp: Date.now(),
        });
      }
    } else {
      results.push({
        valid: false,
        level: "warning",
        category: "REGISTER",
        message: "Public key not registered on-chain",
        details: "Call registerPublicKey() transaction",
        timestamp: Date.now(),
      });
    }
  }
  
  return results;
}

// ─── Signature Validation ──────────────────────────────────────────────────────

export async function validateSignature(
  opHash: string,
  signature: Uint8Array,
  publicKeyHex: string,
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  
  // Verify signature size
  if (signature.length !== 2420) {
    results.push({
      valid: false,
      level: "error",
      category: "SIGN",
      message: "Invalid signature size",
      details: `Expected 2420 bytes, got ${signature.length} bytes`,
      timestamp: Date.now(),
    });
    return results;
  }
  
  results.push({
    valid: true,
    level: "success",
    category: "SIGN",
    message: "Signature size valid",
    details: "2420 bytes (ML-DSA-44 standard)",
    timestamp: Date.now(),
  });
  
  // Verify signature
  function hexToBytes(hex: string): Uint8Array {
    const clean = hex.replace(/^0x/, "");
    return new Uint8Array(clean.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
  }
  
  const opHashBytes = hexToBytes(opHash);
  const result = await verifySignature(
    new TextDecoder().decode(opHashBytes),
    Array.from(signature).map(b => b.toString(16).padStart(2, "0")).join(""),
    publicKeyHex
  );
  
  results.push({
    valid: result.valid,
    level: result.valid ? "success" : "error",
    category: "VERIFY",
    message: result.valid ? "Signature verified" : "Signature verification failed",
    details: result.message,
    timestamp: Date.now(),
  });
  
  // Compute signature hash (for event log matching)
  const sigHash = keccak256(signature);
  results.push({
    valid: true,
    level: "info",
    category: "VERIFY",
    message: "Signature hash computed",
    details: `${sigHash.slice(0, 20)}...${sigHash.slice(-10)} (for event log)`,
    timestamp: Date.now(),
  });
  
  return results;
}

// ─── Operation Validation ──────────────────────────────────────────────────────

export async function validateOperation(
  op: PQSignedOp,
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  
  if (!wallet || !contractState) {
    results.push({
      valid: false,
      level: "error",
      category: "EXEC",
      message: "Cannot validate operation",
      details: "Wallet or contract state not available",
      timestamp: Date.now(),
    });
    return results;
  }
  
  // Check nonce
  const nonceMatches = op.nonce === contractState.nonce;
  results.push({
    valid: nonceMatches,
    level: nonceMatches ? "success" : "error",
    category: "EXEC",
    message: nonceMatches ? "Nonce correct" : "Nonce mismatch",
    details: nonceMatches 
      ? `Nonce: ${op.nonce.toString()}` 
      : `Expected: ${contractState.nonce.toString()}, Got: ${op.nonce.toString()}`,
    timestamp: Date.now(),
  });
  
  // Check deadline
  const now = Math.floor(Date.now() / 1000);
  const deadlineValid = op.deadline > now;
  results.push({
    valid: deadlineValid,
    level: deadlineValid ? "success" : "error",
    category: "EXEC",
    message: deadlineValid ? "Deadline valid" : "Deadline expired",
    details: deadlineValid 
      ? `Expires in ${Math.floor((op.deadline - now) / 60)} minutes` 
      : `Expired ${Math.floor((now - op.deadline) / 60)} minutes ago`,
    timestamp: Date.now(),
  });
  
  // Check chainId
  const chainIdMatches = op.chainId === wallet.chainId;
  results.push({
    valid: chainIdMatches,
    level: chainIdMatches ? "success" : "error",
    category: "EXEC",
    message: chainIdMatches ? "Chain ID correct" : "Chain ID mismatch",
    details: chainIdMatches 
      ? `Chain: ${op.chainId}` 
      : `Expected: ${wallet.chainId}, Got: ${op.chainId}`,
    timestamp: Date.now(),
  });
  
  // Check operation hash format
  const opHashValid = op.opHash.startsWith("0x") && op.opHash.length === 66;
  results.push({
    valid: opHashValid,
    level: opHashValid ? "success" : "error",
    category: "EXEC",
    message: opHashValid ? "Operation hash valid" : "Invalid operation hash format",
    details: op.opHash,
    timestamp: Date.now(),
  });
  
  return results;
}

// ─── Comprehensive Security Check ──────────────────────────────────────────────

export async function runSecurityChecks(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
  keyGenerated: boolean,
): Promise<SecurityCheckResult> {
  const checks: ValidationResult[] = [];
  
  // Check 1: Wallet exists
  checks.push({
    valid: !!wallet,
    level: wallet ? "success" : "error",
    category: "SECURITY",
    message: wallet ? "Wallet data exists" : "No wallet data",
    timestamp: Date.now(),
  });
  
  // Check 2: Contract deployed
  checks.push({
    valid: !!(wallet?.contractAddress),
    level: wallet?.contractAddress ? "success" : "warning",
    category: "SECURITY",
    message: wallet?.contractAddress ? "Contract deployed" : "Contract not deployed",
    timestamp: Date.now(),
  });
  
  // Check 3: ML-DSA key generated
  checks.push({
    valid: keyGenerated,
    level: keyGenerated ? "success" : "warning",
    category: "SECURITY",
    message: keyGenerated ? "ML-DSA-44 key generated" : "No ML-DSA key",
    timestamp: Date.now(),
  });
  
  // Check 4: Public key registered
  if (contractState) {
    const registered = contractState.pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000";
    checks.push({
      valid: registered,
      level: registered ? "success" : "warning",
      category: "SECURITY",
      message: registered ? "Public key registered on-chain" : "Public key not registered",
      timestamp: Date.now(),
    });
  }
  
  // Check 5: Owner matches
  if (wallet && contractState) {
    const ownerMatches = contractState.owner.toLowerCase() === wallet.ownerEoa.toLowerCase();
    checks.push({
      valid: ownerMatches,
      level: ownerMatches ? "success" : "error",
      category: "SECURITY",
      message: ownerMatches ? "Owner verified" : "Owner mismatch",
      timestamp: Date.now(),
    });
  }
  
  // Check 6: ChainId correct
  if (wallet && contractState) {
    const chainIdMatches = Number(contractState.chainId) === wallet.chainId;
    checks.push({
      valid: chainIdMatches,
      level: chainIdMatches ? "success" : "error",
      category: "SECURITY",
      message: chainIdMatches ? "Chain ID correct" : "Chain ID mismatch",
      timestamp: Date.now(),
    });
  }
  
  // Check 7: No secret keys in localStorage
  if (typeof window !== "undefined") {
    const walletData = localStorage.getItem("qms_pq_wallet");
    const hasSecretKey = walletData?.includes("secretKey") || walletData?.includes("privateKey");
    checks.push({
      valid: !hasSecretKey,
      level: !hasSecretKey ? "success" : "error",
      category: "SECURITY",
      message: !hasSecretKey ? "No secret keys in storage" : "WARNING: Secret key in localStorage",
      details: !hasSecretKey ? "Storage secure" : "CRITICAL: Remove secret keys from storage immediately",
      timestamp: Date.now(),
    });
  }
  
  // Calculate overall status
  const passed = checks.filter(c => c.valid).length;
  const failed = checks.filter(c => !c.valid && c.level === "error").length;
  const warnings = checks.filter(c => !c.valid && c.level === "warning").length;
  
  let overall: "pass" | "fail" | "warning" = "pass";
  if (failed > 0) overall = "fail";
  else if (warnings > 0) overall = "warning";
  
  return {
    passed,
    failed,
    warnings,
    checks,
    overall,
  };
}

// ─── Export validation status types ────────────────────────────────────────────

export interface DeploymentStatus {
  deployed:      boolean;
  verified:      boolean;
  contractAddr:  string | null;
  ownerVerified: boolean;
  chainVerified: boolean;
}

export interface RegistrationStatus {
  keyGenerated:  boolean;
  hashValid:     boolean;
  registered:    boolean;
  onChainMatch:  boolean;
}

export interface ExecutionStatus {
  ready:         boolean;
  nonceValid:    boolean;
  deadlineValid: boolean;
  chainIdValid:  boolean;
}

export function getDeploymentStatus(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
): DeploymentStatus {
  return {
    deployed:      !!(wallet?.contractAddress),
    verified:      !!(wallet && contractState),
    contractAddr:  wallet?.contractAddress ?? null,
    ownerVerified: !!(wallet && contractState && contractState.owner.toLowerCase() === wallet.ownerEoa.toLowerCase()),
    chainVerified: !!(wallet && contractState && Number(contractState.chainId) === wallet.chainId),
  };
}

export function getRegistrationStatus(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
  keyGenerated: boolean,
): RegistrationStatus {
  const hashValid = !!(wallet?.mlDsaPubKeyHash && wallet.mlDsaPubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000");
  const registered = !!(contractState && contractState.pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000");
  const onChainMatch = !!(wallet && contractState && registered && contractState.pubKeyHash.toLowerCase() === wallet.mlDsaPubKeyHash.toLowerCase());
  
  return {
    keyGenerated,
    hashValid,
    registered,
    onChainMatch,
  };
}

export function getExecutionStatus(
  wallet: PQWalletAccount | null,
  contractState: PQWalletState | null,
  op: PQSignedOp | null,
): ExecutionStatus {
  if (!wallet || !contractState || !op) {
    return {
      ready: false,
      nonceValid: false,
      deadlineValid: false,
      chainIdValid: false,
    };
  }
  
  const nonceValid = op.nonce === contractState.nonce;
  const now = Math.floor(Date.now() / 1000);
  const deadlineValid = op.deadline > now;
  const chainIdValid = op.chainId === wallet.chainId;
  
  return {
    ready: nonceValid && deadlineValid && chainIdValid,
    nonceValid,
    deadlineValid,
    chainIdValid,
  };
}
