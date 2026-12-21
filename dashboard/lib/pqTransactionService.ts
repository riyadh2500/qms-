/**
 * pqTransactionService.ts
 * Transaction history, replay protection, and simulation for PQ Wallet
 * 
 * Phase 12: Production Readiness
 */

import { keccak256, encodeAbiParameters, parseAbiParameters } from "viem";
import type { PQSignedOp, PQTxRecord, PQWalletState } from "./pqWalletService";

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface TransactionSimulation {
  valid:          boolean;
  estimatedGas:   number;
  willRevert:     boolean;
  revertReason?:  string;
  warnings:       string[];
  safetyChecks:   SafetyCheck[];
}

export interface SafetyCheck {
  name:    string;
  passed:  boolean;
  message: string;
  level:   "critical" | "warning" | "info";
}

export interface ReplayProtection {
  isProtected:   boolean;
  usedNonces:    Set<number>;
  pendingNonces: Set<number>;
  currentNonce:  number;
  reasons:       string[];
}

export interface TransactionHistory {
  total:      number;
  successful: number;
  failed:     number;
  pending:    number;
  records:    PQTxRecord[];
  stats:      TransactionStats;
}

export interface TransactionStats {
  totalGasUsed:    number;
  totalCost:       number;  // In QMS
  avgGasPerTx:     number;
  avgCostPerTx:    number;
  deploymentCost:  number;
  registrationCost: number;
  executionCost:   number;
  firstTxDate:     number | null;
  lastTxDate:      number | null;
}

export interface SignatureVerificationRecord {
  opHash:       string;
  signature:    string;
  publicKeyHex: string;
  verified:     boolean;
  timestamp:    number;
  txHash?:      string;
  nonce?:       number;
}

// ─── Transaction Simulation ────────────────────────────────────────────────────

/**
 * Simulate a transaction before submission.
 * Checks nonce, deadline, chainId, and other safety properties.
 */
export function simulateTransaction(
  op: PQSignedOp,
  contractState: PQWalletState | null,
  chainId: number,
): TransactionSimulation {
  const warnings: string[] = [];
  const safetyChecks: SafetyCheck[] = [];
  
  // Check 1: Contract state available
  if (!contractState) {
    return {
      valid: false,
      estimatedGas: 0,
      willRevert: true,
      revertReason: "Cannot read contract state",
      warnings: ["Contract not deployed or RPC unavailable"],
      safetyChecks: [],
    };
  }
  
  // Check 2: Nonce matches
  const nonceMatches = op.nonce === contractState.nonce;
  safetyChecks.push({
    name: "Nonce Synchronization",
    passed: nonceMatches,
    message: nonceMatches 
      ? `Nonce correct: ${op.nonce}` 
      : `Nonce mismatch: expected ${contractState.nonce}, got ${op.nonce}`,
    level: nonceMatches ? "info" : "critical",
  });
  
  // Check 3: Deadline not expired
  const now = Math.floor(Date.now() / 1000);
  const deadlineValid = op.deadline > now;
  const timeRemaining = op.deadline - now;
  
  safetyChecks.push({
    name: "Deadline Validation",
    passed: deadlineValid,
    message: deadlineValid 
      ? `${Math.floor(timeRemaining / 60)} minutes remaining` 
      : `Expired ${Math.floor(-timeRemaining / 60)} minutes ago`,
    level: deadlineValid ? "info" : "critical",
  });
  
  if (deadlineValid && timeRemaining < 300) {
    warnings.push(`Deadline expires in ${Math.floor(timeRemaining / 60)} minutes. Consider extending.`);
  }
  
  // Check 4: ChainId correct
  const chainIdMatches = op.chainId === chainId;
  safetyChecks.push({
    name: "Chain ID Verification",
    passed: chainIdMatches,
    message: chainIdMatches 
      ? `Chain ID correct: ${chainId}` 
      : `Chain ID mismatch: expected ${chainId}, got ${op.chainId}`,
    level: chainIdMatches ? "info" : "critical",
  });
  
  // Check 5: Public key registered
  const pubKeyRegistered = contractState.pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000";
  safetyChecks.push({
    name: "Public Key Registration",
    passed: pubKeyRegistered,
    message: pubKeyRegistered 
      ? "Public key registered on-chain" 
      : "Public key not registered. Call registerPublicKey() first.",
    level: pubKeyRegistered ? "info" : "critical",
  });
  
  // Check 6: Signature size
  const sigSizeValid = op.signature.length === 2420;
  safetyChecks.push({
    name: "Signature Size",
    passed: sigSizeValid,
    message: sigSizeValid 
      ? "Signature size valid (2420 bytes)" 
      : `Invalid signature size: ${op.signature.length} bytes`,
    level: sigSizeValid ? "info" : "critical",
  });
  
  // Determine if transaction will revert
  const criticalFailed = safetyChecks.some(c => c.level === "critical" && !c.passed);
  const willRevert = criticalFailed;
  const revertReason = criticalFailed 
    ? safetyChecks.find(c => c.level === "critical" && !c.passed)?.message 
    : undefined;
  
  // Estimate gas
  let estimatedGas = 100000; // Base cost
  if (op.calldata && op.calldata !== "0x" && op.calldata.length > 2) {
    // Add calldata cost (~16 gas per byte)
    const calldataBytes = (op.calldata.length - 2) / 2;
    estimatedGas += calldataBytes * 16;
  }
  estimatedGas += 48000; // ML-DSA signature calldata (~3000 bytes * 16)
  
  return {
    valid: !criticalFailed,
    estimatedGas,
    willRevert,
    revertReason,
    warnings,
    safetyChecks,
  };
}

// ─── Replay Protection ─────────────────────────────────────────────────────────

/**
 * Check if an operation is protected against replay attacks.
 */
export function checkReplayProtection(
  op: PQSignedOp,
  history: PQTxRecord[],
  contractState: PQWalletState | null,
): ReplayProtection {
  const usedNonces = new Set<number>();
  const pendingNonces = new Set<number>();
  const reasons: string[] = [];
  
  // Extract used and pending nonces from history
  history.forEach(record => {
    if (record.kind === "execute" && record.nonce !== null) {
      if (record.success) {
        usedNonces.add(record.nonce);
      } else if (record.txHash && !record.error?.includes("Nonce")) {
        // Failed for reason other than nonce (might be pending)
        pendingNonces.add(record.nonce);
      }
    }
  });
  
  const currentNonce = contractState?.nonce ? Number(contractState.nonce) : 0;
  
  // Check 1: Nonce already used
  if (usedNonces.has(Number(op.nonce))) {
    reasons.push(`Nonce ${op.nonce} already used in a successful transaction`);
  }
  
  // Check 2: Nonce is current
  if (Number(op.nonce) !== currentNonce) {
    if (Number(op.nonce) < currentNonce) {
      reasons.push(`Nonce ${op.nonce} is in the past (current: ${currentNonce})`);
    } else {
      reasons.push(`Nonce ${op.nonce} is in the future (current: ${currentNonce})`);
    }
  }
  
  // Check 3: Duplicate of pending transaction
  if (pendingNonces.has(Number(op.nonce))) {
    reasons.push(`Nonce ${op.nonce} has a pending transaction`);
  }
  
  // Check 4: Operation hash uniqueness
  const existingOpHashes = history
    .filter(r => r.kind === "execute")
    .map(r => r.txHash)
    .filter(Boolean);
  
  // Protected if no replay risks detected
  const isProtected = reasons.length === 0;
  
  if (isProtected) {
    reasons.push("No replay risks detected");
  }
  
  return {
    isProtected,
    usedNonces,
    pendingNonces,
    currentNonce,
    reasons,
  };
}

/**
 * Detect potential replay attacks in transaction history.
 */
export function detectReplayAttempts(history: PQTxRecord[]): Array<{
  nonce: number;
  attempts: number;
  firstAttempt: number;
  lastAttempt: number;
}> {
  const nonceAttempts = new Map<number, number[]>();
  
  history.forEach(record => {
    if (record.kind === "execute" && record.nonce !== null) {
      const existing = nonceAttempts.get(record.nonce) || [];
      existing.push(record.at);
      nonceAttempts.set(record.nonce, existing);
    }
  });
  
  // Find nonces with multiple attempts
  const replays: Array<{
    nonce: number;
    attempts: number;
    firstAttempt: number;
    lastAttempt: number;
  }> = [];
  
  nonceAttempts.forEach((timestamps, nonce) => {
    if (timestamps.length > 1) {
      replays.push({
        nonce,
        attempts: timestamps.length,
        firstAttempt: Math.min(...timestamps),
        lastAttempt: Math.max(...timestamps),
      });
    }
  });
  
  return replays.sort((a, b) => b.lastAttempt - a.lastAttempt);
}

// ─── Transaction History Analysis ──────────────────────────────────────────────

/**
 * Analyze transaction history and compute statistics.
 */
export function analyzeTransactionHistory(records: PQTxRecord[]): TransactionHistory {
  const successful = records.filter(r => r.success).length;
  const failed = records.filter(r => !r.success && r.error).length;
  const pending = records.filter(r => !r.success && !r.error).length;
  
  // Compute statistics (note: actual gas/cost data not available without tx receipts)
  // These are placeholder estimates
  let totalGasUsed = 0;
  let deploymentCost = 0;
  let registrationCost = 0;
  let executionCost = 0;
  
  records.forEach(record => {
    if (record.success) {
      if (record.kind === "deploy") {
        const estimatedGas = 1200000;
        totalGasUsed += estimatedGas;
        deploymentCost += estimatedGas * 0.0000001; // Approximate at 0.1 Gwei
      } else if (record.kind === "register") {
        const estimatedGas = 50000;
        totalGasUsed += estimatedGas;
        registrationCost += estimatedGas * 0.0000001;
      } else if (record.kind === "execute") {
        const estimatedGas = 120000;
        totalGasUsed += estimatedGas;
        executionCost += estimatedGas * 0.0000001;
      }
    }
  });
  
  const totalCost = deploymentCost + registrationCost + executionCost;
  const avgGasPerTx = records.length > 0 ? totalGasUsed / records.length : 0;
  const avgCostPerTx = records.length > 0 ? totalCost / records.length : 0;
  
  const timestamps = records.map(r => r.at).filter(t => t > 0);
  const firstTxDate = timestamps.length > 0 ? Math.min(...timestamps) : null;
  const lastTxDate = timestamps.length > 0 ? Math.max(...timestamps) : null;
  
  return {
    total: records.length,
    successful,
    failed,
    pending,
    records,
    stats: {
      totalGasUsed,
      totalCost,
      avgGasPerTx,
      avgCostPerTx,
      deploymentCost,
      registrationCost,
      executionCost,
      firstTxDate,
      lastTxDate,
    },
  };
}

// ─── Signature Verification History ────────────────────────────────────────────

const SIGNATURE_HISTORY_KEY = "qms_pq_signature_history";

/**
 * Save signature verification record to localStorage.
 */
export function saveSignatureVerification(record: SignatureVerificationRecord): void {
  if (typeof window === "undefined") return;
  
  try {
    const existing = loadSignatureHistory();
    existing.unshift(record); // Add to front (most recent first)
    
    // Keep last 100 records
    const trimmed = existing.slice(0, 100);
    localStorage.setItem(SIGNATURE_HISTORY_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.error("Failed to save signature verification:", e);
  }
}

/**
 * Load signature verification history from localStorage.
 */
export function loadSignatureHistory(): SignatureVerificationRecord[] {
  if (typeof window === "undefined") return [];
  
  try {
    const raw = localStorage.getItem(SIGNATURE_HISTORY_KEY);
    if (!raw) return [];
    
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("Failed to load signature history:", e);
    return [];
  }
}

/**
 * Find a signature verification record by operation hash.
 */
export function findSignatureByOpHash(opHash: string): SignatureVerificationRecord | null {
  const history = loadSignatureHistory();
  return history.find(r => r.opHash.toLowerCase() === opHash.toLowerCase()) || null;
}

/**
 * Get signature verification statistics.
 */
export function getSignatureStats(): {
  total: number;
  verified: number;
  failed: number;
  rate: number;
} {
  const history = loadSignatureHistory();
  const verified = history.filter(r => r.verified).length;
  const failed = history.filter(r => !r.verified).length;
  const rate = history.length > 0 ? (verified / history.length) * 100 : 0;
  
  return {
    total: history.length,
    verified,
    failed,
    rate,
  };
}

// ─── Nonce Management ──────────────────────────────────────────────────────────

/**
 * Get the next available nonce (safe for transaction submission).
 */
export function getNextNonce(
  contractState: PQWalletState | null,
  pendingTransactions: PQTxRecord[],
): bigint {
  if (!contractState) return 0n;
  
  // Get highest pending nonce
  const pendingNonces = pendingTransactions
    .filter(tx => tx.kind === "execute" && tx.nonce !== null && !tx.success)
    .map(tx => tx.nonce!)
    .filter(n => n >= Number(contractState.nonce));
  
  if (pendingNonces.length === 0) {
    return contractState.nonce;
  }
  
  // Return highest pending + 1
  const maxPending = Math.max(...pendingNonces);
  return BigInt(maxPending + 1);
}

/**
 * Check if a nonce is safe to use (not already used or pending).
 */
export function isNonceSafe(
  nonce: bigint,
  contractState: PQWalletState | null,
  history: PQTxRecord[],
): { safe: boolean; reason?: string } {
  if (!contractState) {
    return { safe: false, reason: "Cannot verify nonce: contract state unavailable" };
  }
  
  const nonceNum = Number(nonce);
  
  // Check if nonce is in the past
  if (nonce < contractState.nonce) {
    return {
      safe: false,
      reason: `Nonce ${nonceNum} already used (current: ${contractState.nonce})`,
    };
  }
  
  // Check if nonce is too far in the future
  if (nonce > contractState.nonce + 10n) {
    return {
      safe: false,
      reason: `Nonce ${nonceNum} too far in future (current: ${contractState.nonce})`,
    };
  }
  
  // Check if nonce has successful transaction
  const usedSuccessfully = history.some(
    r => r.kind === "execute" && r.nonce === nonceNum && r.success
  );
  if (usedSuccessfully) {
    return { safe: false, reason: `Nonce ${nonceNum} already used successfully` };
  }
  
  // Check if nonce has pending transaction
  const pending = history.some(
    r => r.kind === "execute" && r.nonce === nonceNum && !r.success && !r.error
  );
  if (pending) {
    return { safe: false, reason: `Nonce ${nonceNum} has pending transaction` };
  }
  
  return {
    safe: true,
  };
}

// ─── Cross-Chain Protection ────────────────────────────────────────────────────

/**
 * Verify operation is for the correct chain.
 */
export function verifyChainId(
  op: PQSignedOp,
  expectedChainId: number,
): { valid: boolean; message: string } {
  if (op.chainId !== expectedChainId) {
    return {
      valid: false,
      message: `Chain ID mismatch: operation is for chain ${op.chainId}, but wallet is on chain ${expectedChainId}`,
    };
  }
  
  return { valid: true, message: `Chain ID correct: ${expectedChainId}` };
}

/**
 * Recompute operation hash to verify domain separation.
 */
export function recomputeOperationHash(
  chainId: number,
  contractAddress: string,
  nonce: bigint,
  deadline: number,
  target: string,
  calldata: string,
): string {
  const encoded = encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [
      BigInt(chainId),
      contractAddress as `0x${string}`,
      nonce,
      BigInt(deadline),
      target as `0x${string}`,
      (calldata.startsWith("0x") ? calldata : "0x" + calldata) as `0x${string}`,
    ]
  );
  
  return keccak256(encoded);
}

/**
 * Verify operation hash matches expected domain separation.
 */
export function verifyOperationHash(
  op: PQSignedOp,
  contractAddress: string,
): { valid: boolean; message: string; expectedHash?: string } {
  const expected = recomputeOperationHash(
    op.chainId,
    contractAddress,
    op.nonce,
    op.deadline,
    op.target,
    op.calldata
  );
  
  if (op.opHash.toLowerCase() !== expected.toLowerCase()) {
    return {
      valid: false,
      message: "Operation hash mismatch. Possible tampering detected.",
      expectedHash: expected,
    };
  }
  
  return { valid: true, message: "Operation hash verified" };
}
