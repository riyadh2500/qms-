/**
 * pqWalletService.ts
 * Hybrid Post-Quantum Smart Account service for QMS Testnet.
 *
 * EXPERIMENTAL: ML-DSA-44 signatures are verified off-chain (browser) using
 * @noble/post-quantum. The on-chain PQSmartAccount stores a keccak256 commitment
 * of the ML-DSA-44 public key and enforces nonces, deadlines, and chainId.
 * Full on-chain ML-DSA-44 verification is NOT feasible at current QMS Testnet
 * gas limits (block limit: 36M gas; a pure-Solidity ML-DSA-44 verifier needs
 * 50–200M gas).
 *
 * Security model:
 *   - Owner (ECDSA EOA) controls execution.
 *   - ML-DSA-44 public key hash is committed on-chain.
 *   - Every execute() call requires an ML-DSA-44 signature (browser-verified,
 *     stored on-chain as keccak256(sig) for independent off-chain audit).
 *   - Nonce, deadline, and chainId prevent replay attacks.
 *
 * Key management rules:
 *   - Private keys NEVER enter this service. Only publicKeyHex and pubKeyHash
 *     are stored (in localStorage).
 *   - Signing is performed in mldsaService.ts; this service receives sigHex/sigBytes.
 */

import { keccak256, toBytes, encodeAbiParameters, parseAbiParameters } from "viem";

// ─── RPC constants ─────────────────────────────────────────────────────────────

export const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL       ?? "https://rpc.testnet.qms.finance";
export const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";
export const QMS_CHAIN_ID = 19480;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PQKeyPair {
  publicKeyHex:     string;   // 1312-byte ML-DSA-44 public key, hex
  pubKeyHash:       string;   // keccak256(publicKeyBytes), 0x-prefixed hex
  generatedAt:      number;   // unix ms
}

export interface PQWalletAccount {
  contractAddress:    string | null; // null before deployment
  ownerEoa:           string;
  mlDsaPubKeyHex:     string;        // full 1312-byte pubkey hex
  mlDsaPubKeyHash:    string;        // keccak256 of pubkey, 0x-prefixed
  registeredOnChain:  boolean;
  deployedAt:         number | null;
  chainId:            number;
  label:              string;
}

export interface PQSignedOp {
  nonce:     bigint;
  deadline:  number; // unix seconds
  target:    string;
  calldata:  string; // hex
  chainId:   number;
  opHash:    string; // 0x-prefixed hex
  signature: Uint8Array;
  sigHex:    string;
}

export interface PQOpResult {
  success:          boolean;
  txHash?:          string;
  contractAddress?: string;
  error?:           string;
}

export interface PQWalletState {
  owner:       string;
  pubKeyHash:  string;
  nonce:       bigint;
  chainId:     bigint;
}

export interface PQTxRecord {
  id:              string;
  kind:            "deploy" | "register" | "execute" | "verify";
  txHash:          string | null;
  contractAddress: string | null;
  nonce:           number | null;
  target:          string | null;
  success:         boolean;
  sigHash:         string | null; // keccak256 of the ML-DSA sig (matches event)
  error:           string | null;
  at:              number;        // unix ms
}

// ─── Solidity source ──────────────────────────────────────────────────────────

export const PQ_ACCOUNT_SOURCE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * PQSmartAccount — Hybrid Post-Quantum Smart Account
 *
 * EXPERIMENTAL: ML-DSA-44 signatures are verified off-chain (browser) using
 * @noble/post-quantum. The on-chain contract stores the keccak256 commitment of
 * the ML-DSA-44 public key and enforces nonce, deadline, chainId, and ECDSA
 * owner authorization. Full on-chain ML-DSA-44 verification is not feasible
 * at current QMS Testnet gas limits (block limit: 36M gas; a pure-Solidity
 * ML-DSA-44 verifier requires 50–200M gas).
 *
 * Security model:
 *   - Owner (ECDSA EOA) controls execution.
 *   - ML-DSA-44 public key hash is registered on-chain as a commitment.
 *   - Every execute() call requires the caller to submit the ML-DSA-44
 *     signature over the operation hash as calldata (stored in tx history).
 *   - The contract records the sig hash on-chain so observers can verify
 *     the browser-side signature independently.
 *   - Nonce prevents replay. Deadline prevents stale operations.
 *   - ChainId separation prevents cross-chain replay.
 */
contract PQSmartAccount {
    address public owner;
    bytes32 public mlDsa44PubKeyHash;   // keccak256 of the 1312-byte ML-DSA-44 public key
    uint256 public nonce;
    uint256 public immutable chainId;

    event PublicKeyRegistered(bytes32 indexed pubKeyHash, uint256 indexed at);
    event OperationExecuted(
        uint256 indexed nonce,
        address indexed target,
        bool success,
        bytes32 sigHash,     // keccak256(mlDsa44Signature) — stored for off-chain audit
        uint256 at
    );
    event OwnershipTransferred(address indexed previous, address indexed next);

    error NotOwner();
    error DeadlineExpired();
    error NonceMismatch(uint256 expected, uint256 got);
    error WrongChain(uint256 expected, uint256 got);
    error NoPubKeyRegistered();
    error ExecutionFailed();
    error ZeroAddress();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address _owner) {
        if (_owner == address(0)) revert ZeroAddress();
        owner = _owner;
        chainId = block.chainid;
    }

    /**
     * Register or update the ML-DSA-44 public key commitment.
     * Only the owner can call this.
     * @param pubKeyHash keccak256(mlDsa44PublicKeyBytes)
     */
    function registerPublicKey(bytes32 pubKeyHash) external onlyOwner {
        mlDsa44PubKeyHash = pubKeyHash;
        emit PublicKeyRegistered(pubKeyHash, block.timestamp);
    }

    /**
     * Compute the operation hash that must be signed with the ML-DSA-44 key.
     * This is the canonical domain-separated hash the browser must sign.
     */
    function getOperationHash(
        uint256 _nonce,
        uint256 _deadline,
        address _target,
        bytes calldata _calldata
    ) public view returns (bytes32) {
        return keccak256(abi.encode(
            block.chainid,
            address(this),
            _nonce,
            _deadline,
            _target,
            _calldata
        ));
    }

    /**
     * Execute a call authorized by:
     *   1. The ECDSA owner calling this function (msg.sender check).
     *   2. A valid nonce (replay protection).
     *   3. A deadline (stale operation protection).
     *   4. The correct chainId (cross-chain replay protection).
     *   5. An ML-DSA-44 signature (browser-verified, stored on-chain as hash).
     *
     * IMPORTANT: The contract does NOT verify the ML-DSA-44 signature itself —
     * full on-chain ML-DSA-44 verification is not feasible at current gas limits.
     * The signature bytes are stored as a keccak256 commitment in the event log.
     * Anyone can re-verify the signature off-chain using the public key and event data.
     *
     * @param _nonce       Must equal current nonce.
     * @param _deadline    Unix timestamp (seconds). Must be > block.timestamp.
     * @param _target      Address to call.
     * @param _calldata    Encoded function call.
     * @param _mlDsaSig    ML-DSA-44 signature bytes (2420 bytes). Browser-verified.
     */
    function execute(
        uint256 _nonce,
        uint256 _deadline,
        address _target,
        bytes calldata _calldata,
        bytes calldata _mlDsaSig
    ) external onlyOwner returns (bool) {
        if (block.chainid != chainId)         revert WrongChain(chainId, block.chainid);
        if (_nonce != nonce)                  revert NonceMismatch(nonce, _nonce);
        if (block.timestamp > _deadline)      revert DeadlineExpired();
        if (mlDsa44PubKeyHash == bytes32(0))  revert NoPubKeyRegistered();

        // Store the signature commitment for off-chain audit
        bytes32 sigHash = keccak256(_mlDsaSig);

        // Increment nonce before call to prevent reentrancy-based replay
        nonce++;

        // Execute the target call
        (bool success, ) = _target.call(_calldata);

        emit OperationExecuted(_nonce, _target, success, sigHash, block.timestamp);

        if (!success) revert ExecutionFailed();
        return true;
    }

    /**
     * Transfer ownership. Two-step not implemented here for simplicity;
     * owner should use a fresh address they control.
     */
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    receive() external payable {}
}`;

// ─── ABI ──────────────────────────────────────────────────────────────────────

export const PQ_ACCOUNT_ABI = [
  // State variables (auto-generated getters)
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [{ name: "", type: "address", internalType: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "mlDsa44PubKeyHash",
    inputs: [],
    outputs: [{ name: "", type: "bytes32", internalType: "bytes32" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "nonce",
    inputs: [],
    outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "chainId",
    inputs: [],
    outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
    stateMutability: "view",
  },
  // Constructor
  {
    type: "constructor",
    inputs: [{ name: "_owner", type: "address", internalType: "address" }],
    stateMutability: "nonpayable",
  },
  // registerPublicKey
  {
    type: "function",
    name: "registerPublicKey",
    inputs: [{ name: "pubKeyHash", type: "bytes32", internalType: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  // getOperationHash
  {
    type: "function",
    name: "getOperationHash",
    inputs: [
      { name: "_nonce",    type: "uint256",  internalType: "uint256" },
      { name: "_deadline", type: "uint256",  internalType: "uint256" },
      { name: "_target",   type: "address",  internalType: "address" },
      { name: "_calldata", type: "bytes",    internalType: "bytes" },
    ],
    outputs: [{ name: "", type: "bytes32", internalType: "bytes32" }],
    stateMutability: "view",
  },
  // execute
  {
    type: "function",
    name: "execute",
    inputs: [
      { name: "_nonce",    type: "uint256", internalType: "uint256" },
      { name: "_deadline", type: "uint256", internalType: "uint256" },
      { name: "_target",   type: "address", internalType: "address" },
      { name: "_calldata", type: "bytes",   internalType: "bytes" },
      { name: "_mlDsaSig", type: "bytes",   internalType: "bytes" },
    ],
    outputs: [{ name: "", type: "bool", internalType: "bool" }],
    stateMutability: "nonpayable",
  },
  // transferOwnership
  {
    type: "function",
    name: "transferOwnership",
    inputs: [{ name: "newOwner", type: "address", internalType: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  // receive
  {
    type: "receive",
    stateMutability: "payable",
  },
  // Events
  {
    type: "event",
    name: "PublicKeyRegistered",
    inputs: [
      { name: "pubKeyHash", type: "bytes32", indexed: true },
      { name: "at",         type: "uint256", indexed: true },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OperationExecuted",
    inputs: [
      { name: "nonce",   type: "uint256", indexed: true },
      { name: "target",  type: "address", indexed: true },
      { name: "success", type: "bool",    indexed: false },
      { name: "sigHash", type: "bytes32", indexed: false },
      { name: "at",      type: "uint256", indexed: false },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OwnershipTransferred",
    inputs: [
      { name: "previous", type: "address", indexed: true },
      { name: "next",     type: "address", indexed: true },
    ],
    anonymous: false,
  },
  // Errors
  { type: "error", name: "NotOwner",         inputs: [] },
  { type: "error", name: "DeadlineExpired",  inputs: [] },
  { type: "error", name: "NonceMismatch",    inputs: [{ name: "expected", type: "uint256" }, { name: "got", type: "uint256" }] },
  { type: "error", name: "WrongChain",       inputs: [{ name: "expected", type: "uint256" }, { name: "got", type: "uint256" }] },
  { type: "error", name: "NoPubKeyRegistered", inputs: [] },
  { type: "error", name: "ExecutionFailed",  inputs: [] },
  { type: "error", name: "ZeroAddress",      inputs: [] },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, "").replace(/\s/g, "");
  if (clean.length % 2 !== 0) throw new Error("Invalid hex length");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return "0x" + Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

/** Compute keccak256 of the raw pubkey bytes (not hex-encoded) */
export function computePubKeyHash(pubKeyHex: string): string {
  const pubKeyBytes = hexToBytes(pubKeyHex);
  return keccak256(pubKeyBytes);
}

/** Generate a PQKeyPair metadata object (no secret key). */
export function buildPQKeyPair(publicKeyHex: string): PQKeyPair {
  return {
    publicKeyHex,
    pubKeyHash:   computePubKeyHash(publicKeyHex),
    generatedAt:  Date.now(),
  };
}

// ─── Error extraction ────────────────────────────────────────────────────────

function extractErrorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e == null) return "Unknown error";
  if (e instanceof Error) {
    const viemErr = e as Error & { shortMessage?: string };
    if (viemErr.shortMessage) return viemErr.shortMessage;
    if (e.message) return e.message;
  }
  try {
    const j = JSON.stringify(e);
    if (j && j !== "{}") return j;
  } catch { /* ignore */ }
  return (e as { constructor?: { name?: string } })?.constructor?.name ?? "Unknown error";
}

// ─── Raw JSON-RPC helper ──────────────────────────────────────────────────────

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res = await fetch(url, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { result?: T; error?: { message: string } };
      if (json.error) throw new Error(json.error.message);
      if (json.result === undefined && !("result" in json))
        throw new Error("No result field in response");
      return json.result as T;
    } catch (e) {
      if (url === FALLBACK_RPC) throw e;
    }
  }
  throw new Error("All RPC endpoints failed");
}

/** eth_call helper — returns raw hex result */
async function ethCall(to: string, data: string): Promise<string> {
  return rpc<string>("eth_call", [{ to, data }, "latest"]);
}

/** ABI-encode a function selector + 32-byte slot read */
function encodeCall(selector: string): string {
  // selector is already 4-byte hex e.g. "0x8da5cb5b"
  return selector;
}

/** Compute 4-byte selector from signature string */
function selector(sig: string): string {
  const bytes = keccak256(toBytes(sig));
  return bytes.slice(0, 10); // "0x" + 8 hex chars
}

// ─── Contract read: getPQAccountState ─────────────────────────────────────────

export async function getPQAccountState(contractAddr: string): Promise<PQWalletState | null> {
  try {
    const ownerSel      = selector("owner()");
    const pubKeyHashSel = selector("mlDsa44PubKeyHash()");
    const nonceSel      = selector("nonce()");
    const chainIdSel    = selector("chainId()");

    const [ownerHex, pubKeyHashHex, nonceHex, chainIdHex] = await Promise.all([
      ethCall(contractAddr, encodeCall(ownerSel)),
      ethCall(contractAddr, encodeCall(pubKeyHashSel)),
      ethCall(contractAddr, encodeCall(nonceSel)),
      ethCall(contractAddr, encodeCall(chainIdSel)),
    ]);

    // Each returns a 32-byte padded result
    const owner      = "0x" + ownerHex.slice(-40);            // last 20 bytes
    const pubKeyHash = pubKeyHashHex.length >= 66 ? pubKeyHashHex.slice(0, 66) : pubKeyHashHex;
    const nonceVal   = BigInt(nonceHex);
    const chainIdVal = BigInt(chainIdHex);

    return { owner, pubKeyHash, nonce: nonceVal, chainId: chainIdVal };
  } catch {
    return null;
  }
}

// ─── Contract read: buildOperationHash ───────────────────────────────────────

export async function buildOperationHash(
  contractAddr: string,
  nonce:        bigint,
  deadline:     number, // unix seconds
  target:       string,
  calldata:     string, // hex
): Promise<string> {
  // Encode the call: getOperationHash(uint256,uint256,address,bytes)
  const fnSel = selector("getOperationHash(uint256,uint256,address,bytes)");

  // Manual ABI encoding: 4 params (nonce=uint256, deadline=uint256, target=address, calldata=bytes)
  // Slot 0: nonce (uint256) — 32 bytes
  // Slot 1: deadline (uint256) — 32 bytes
  // Slot 2: target (address) — 32 bytes (padded)
  // Slot 3: offset to bytes (dynamic) — 32 bytes, value = 4*32 = 128 = 0x80
  // Then bytes: length (32 bytes) + data (padded to 32-byte boundary)

  const calldataBytes = hexToBytes(calldata.startsWith("0x") ? calldata : "0x" + calldata);
  const calldataLen   = calldataBytes.length;
  const paddedLen     = Math.ceil(calldataLen / 32) * 32;

  // Build buffer
  const bufLen = 4 + 4 * 32 + 32 + paddedLen; // selector + 4 head slots + length word + padded data
  const buf    = new Uint8Array(bufLen);

  const selBytes = hexToBytes(fnSel);
  buf.set(selBytes, 0);

  // Slot 0: nonce
  const nonceHex = nonce.toString(16).padStart(64, "0");
  buf.set(hexToBytes("0x" + nonceHex), 4);

  // Slot 1: deadline
  const deadlineHex = BigInt(deadline).toString(16).padStart(64, "0");
  buf.set(hexToBytes("0x" + deadlineHex), 4 + 32);

  // Slot 2: target address (padded left to 32 bytes)
  const targetClean = target.toLowerCase().replace("0x", "").padStart(64, "0");
  buf.set(hexToBytes("0x" + targetClean), 4 + 64);

  // Slot 3: offset to bytes data = 4 * 32 = 128
  const offsetHex = (128n).toString(16).padStart(64, "0");
  buf.set(hexToBytes("0x" + offsetHex), 4 + 96);

  // bytes length word
  const lenHex = BigInt(calldataLen).toString(16).padStart(64, "0");
  buf.set(hexToBytes("0x" + lenHex), 4 + 128);

  // bytes data
  if (calldataLen > 0) buf.set(calldataBytes, 4 + 128 + 32);

  const callHex = bytesToHex(buf);
  const result  = await ethCall(contractAddr, callHex);
  // result is a 32-byte hex value
  return result.length >= 66 ? result.slice(0, 66) : result;
}

// ─── Deployment ───────────────────────────────────────────────────────────────

export async function deployPQAccount(ownerAddress: string): Promise<PQOpResult> {
  if (typeof window === "undefined") throw new Error("Must run in browser.");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found. Connect wallet first.");

  try {
    // Use the pre-compiled artifact from Phase 12.3 / Phase 13 verification
    // instead of re-compiling via CDN solc. This is faster, deterministic,
    // and avoids CDN availability issues.
    const { deployContract } = await import("./contractService");

    let bytecode: string;
    let abi: unknown[];
    try {
      const res = await fetch("/compilation-result.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const artifact = await res.json() as { bytecode: string; abi: unknown[]; success: boolean };
      if (!artifact.success || !artifact.bytecode) throw new Error("Artifact missing bytecode");
      // compilation-result.json stores bytecode with 0x prefix; deployContract expects no prefix
      bytecode = artifact.bytecode.replace(/^0x/, "");
      abi      = artifact.abi;
    } catch (e) {
      return { success: false, error: `Failed to load pre-compiled artifact: ${extractErrorMessage(e)}` };
    }

    const result = await deployContract(
      bytecode,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      abi as any,
      [ownerAddress],
      ownerAddress,
    );

    return {
      success:         result.success,
      txHash:          result.txHash,
      contractAddress: result.contractAddress,
      error:           result.error,
    };
  } catch (e: unknown) {
    const msg = extractErrorMessage(e);
    return { success: false, error: msg };
  }
}

// ─── Register Public Key ──────────────────────────────────────────────────────

export async function registerPublicKey(
  contractAddr: string,
  pubKeyHex:    string,
  ownerAddr:    string,
): Promise<PQOpResult> {
  if (typeof window === "undefined") throw new Error("Must run in browser.");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found.");

  try {
    const pubKeyHash = computePubKeyHash(pubKeyHex); // 0x-prefixed 32-byte hex

    // Encode registerPublicKey(bytes32)
    const fnSel   = selector("registerPublicKey(bytes32)");
    const argHex  = pubKeyHash.slice(2).padStart(64, "0"); // 32 bytes
    const data    = fnSel + argHex;

    const { createPublicClient, http } = await import("viem");
    const { qmsTestnet } = await import("./walletService");

    const txHash = await eth.request({
      method: "eth_sendTransaction",
      params: [{ from: ownerAddr, to: contractAddr, data }],
    }) as string;

    const client  = createPublicClient({ chain: qmsTestnet, transport: http(PRIMARY_RPC) });
    const receipt = await client.waitForTransactionReceipt({
      hash:    txHash as `0x${string}`,
      timeout: 60_000,
    });

    return {
      success: receipt.status === "success",
      txHash:  receipt.transactionHash,
      error:   receipt.status !== "success" ? "Transaction reverted" : undefined,
    };
  } catch (e: unknown) {
    const msg = extractErrorMessage(e);
    if (msg.includes("4001") || msg.toLowerCase().includes("reject")) {
      return { success: false, error: "Transaction rejected by user." };
    }
    return { success: false, error: msg };
  }
}

// ─── Execute Operation ────────────────────────────────────────────────────────

export async function executeOperation(
  contractAddr:  string,
  op:            PQSignedOp,
  mlDsaSigBytes: Uint8Array,
  ownerAddr:     string,
): Promise<PQOpResult> {
  if (typeof window === "undefined") throw new Error("Must run in browser.");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found.");

  try {
    const { createPublicClient, http, encodeFunctionData } = await import("viem");
    const { qmsTestnet } = await import("./walletService");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = encodeFunctionData({
      abi: PQ_ACCOUNT_ABI as any,
      functionName: "execute",
      args: [
        op.nonce,
        BigInt(op.deadline),
        op.target as `0x${string}`,
        (op.calldata.startsWith("0x") ? op.calldata : "0x" + op.calldata) as `0x${string}`,
        bytesToHex(mlDsaSigBytes) as `0x${string}`,
      ],
    });

    const txHash = await eth.request({
      method: "eth_sendTransaction",
      params: [{ from: ownerAddr, to: contractAddr, data }],
    }) as string;

    const client  = createPublicClient({ chain: qmsTestnet, transport: http(PRIMARY_RPC) });
    const receipt = await client.waitForTransactionReceipt({
      hash:    txHash as `0x${string}`,
      timeout: 60_000,
    });

    return {
      success: receipt.status === "success",
      txHash:  receipt.transactionHash,
      error:   receipt.status !== "success" ? "Transaction reverted" : undefined,
    };
  } catch (e: unknown) {
    const msg = extractErrorMessage(e);
    if (msg.includes("4001") || msg.toLowerCase().includes("reject")) {
      return { success: false, error: "Transaction rejected by user." };
    }
    return { success: false, error: msg };
  }
}

// ─── LocalStorage ─────────────────────────────────────────────────────────────

const WALLET_KEY     = "qms_pq_wallet";
const TX_HISTORY_KEY = "qms_pq_tx_history";

export function savePQWallet(w: PQWalletAccount): void {
  if (typeof window === "undefined") return;
  // Safety: strip any accidental secret key fields before saving
  const safe: PQWalletAccount = {
    contractAddress:   w.contractAddress,
    ownerEoa:          w.ownerEoa,
    mlDsaPubKeyHex:    w.mlDsaPubKeyHex,
    mlDsaPubKeyHash:   w.mlDsaPubKeyHash,
    registeredOnChain: w.registeredOnChain,
    deployedAt:        w.deployedAt,
    chainId:           w.chainId,
    label:             w.label,
  };
  localStorage.setItem(WALLET_KEY, JSON.stringify(safe));
}

export function loadPQWallet(): PQWalletAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(WALLET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const w = parsed as PQWalletAccount;
    if (!w.ownerEoa || !w.mlDsaPubKeyHex) return null;
    return w;
  } catch {
    return null;
  }
}

export function savePQTxRecord(r: PQTxRecord): void {
  if (typeof window === "undefined") return;
  const history = loadPQTxHistory();
  history.unshift(r);
  // Keep at most 100 records
  localStorage.setItem(TX_HISTORY_KEY, JSON.stringify(history.slice(0, 100)));
}

export function loadPQTxHistory(): PQTxRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TX_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as PQTxRecord[];
  } catch {
    return [];
  }
}

export function generateTxId(): string {
  return `pq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ─── Re-export keccak256 for use in components ────────────────────────────────

export { keccak256 };

// ─── encodeAbiParameters re-export (for opHash building in components) ────────

export { encodeAbiParameters, parseAbiParameters };
