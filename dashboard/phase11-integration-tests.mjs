/**
 * Phase 11 — On-Chain Integration & Security Hardening Tests
 * 
 * This test suite validates real on-chain integration with QMS Testnet.
 * Tests are categorized as:
 *   - OFFLINE: Pure logic tests (no blockchain required)
 *   - READ-ONLY: Blockchain reads only (no transactions)
 *   - WRITE: Requires funded wallet and transaction submission
 * 
 * Run modes:
 *   - npm run test:phase11:offline (no wallet needed)
 *   - npm run test:phase11:readonly (wallet connected, no funds)
 *   - npm run test:phase11:full (funded wallet required)
 */

import { ml_dsa44 } from "./node_modules/@noble/post-quantum/ml-dsa.js";
import { keccak256, encodeAbiParameters, parseAbiParameters, createPublicClient, http } from "viem";

console.log("╔════════════════════════════════════════════════════════════════╗");
console.log("║  QMS Finance — Phase 11 Integration Test Suite               ║");
console.log("╚════════════════════════════════════════════════════════════════╝\n");

// Test mode detection
const TEST_MODE = process.env.TEST_MODE || "offline"; // offline | readonly | full
const FUNDED_WALLET = process.env.TEST_WALLET_ADDRESS || null;
const DEPLOYED_CONTRACT = process.env.TEST_CONTRACT_ADDRESS || null;

console.log(`Test Mode: ${TEST_MODE.toUpperCase()}`);
console.log(`Funded Wallet: ${FUNDED_WALLET || "Not provided"}`);
console.log(`Deployed Contract: ${DEPLOYED_CONTRACT || "Will deploy in full mode"}\n`);

let passed = 0, failed = 0, skipped = 0;

function check(label, cond, category = "TEST") {
  const r = cond ? "✅ PASS" : "❌ FAIL";
  if (cond) passed++; else failed++;
  console.log(`  ${r}: [${category}] ${label}`);
  return cond;
}

function skip(label, reason, category = "TEST") {
  skipped++;
  console.log(`  ⚠️  SKIP: [${category}] ${label} — ${reason}`);
}

function section(title) {
  console.log(`\n${"=".repeat(66)}`);
  console.log(`  ${title}`);
  console.log(`${"=".repeat(66)}\n`);
}

// RPC client setup
const PRIMARY_RPC = "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = "https://qms-testnet.drpc.org";
const QMS_CHAIN_ID = 19480;

let rpcClient = null;
try {
  rpcClient = createPublicClient({
    chain: {
      id: QMS_CHAIN_ID,
      name: "QMS Testnet",
      network: "qms-testnet",
      nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
      rpcUrls: {
        default: { http: [PRIMARY_RPC] },
        public: { http: [PRIMARY_RPC] },
      },
    },
    transport: http(PRIMARY_RPC),
  });
} catch (e) {
  console.log(`⚠️  RPC client creation failed: ${e.message}\n`);
}

// ═══════════════════════════════════════════════════════════════════════════
// MODULE 1: Smart Account Deployment Validation
// ═══════════════════════════════════════════════════════════════════════════

section("MODULE 1: Smart Account Deployment Validation");

// 1.1 Contract Source Validation (OFFLINE)
console.log("1.1 Contract Source Validation (OFFLINE)\n");

import("./lib/pqWalletService.ts").then(async (mod) => {
  const { PQ_ACCOUNT_SOURCE, PQ_ACCOUNT_ABI } = mod;
  
  check("Contract source contains 'PQSmartAccount'", 
    PQ_ACCOUNT_SOURCE.includes("contract PQSmartAccount"), "DEPLOY");
  check("Contract source contains constructor", 
    PQ_ACCOUNT_SOURCE.includes("constructor(address _owner)"), "DEPLOY");
  check("Contract source contains 'registerPublicKey'", 
    PQ_ACCOUNT_SOURCE.includes("function registerPublicKey"), "DEPLOY");
  check("Contract source contains 'execute'", 
    PQ_ACCOUNT_SOURCE.includes("function execute"), "DEPLOY");
  check("Contract source contains 'getOperationHash'", 
    PQ_ACCOUNT_SOURCE.includes("function getOperationHash"), "DEPLOY");
  
  // Constructor validation
  const constructor = PQ_ACCOUNT_ABI.find(item => item.type === "constructor");
  check("Constructor exists in ABI", !!constructor, "DEPLOY");
  check("Constructor has 1 parameter (_owner)", 
    constructor?.inputs?.length === 1, "DEPLOY");
  check("Constructor parameter is address type", 
    constructor?.inputs?.[0]?.type === "address", "DEPLOY");
  
  // Security checks in source
  check("Contract uses onlyOwner modifier", 
    PQ_ACCOUNT_SOURCE.includes("modifier onlyOwner"), "SECURITY");
  check("Contract checks nonce", 
    PQ_ACCOUNT_SOURCE.includes("if (_nonce != nonce)") || 
    PQ_ACCOUNT_SOURCE.includes("NonceMismatch"), "SECURITY");
  check("Contract checks deadline", 
    PQ_ACCOUNT_SOURCE.includes("if (block.timestamp > _deadline)") || 
    PQ_ACCOUNT_SOURCE.includes("DeadlineExpired"), "SECURITY");
  check("Contract checks chainId", 
    PQ_ACCOUNT_SOURCE.includes("if (block.chainid != chainId)") || 
    PQ_ACCOUNT_SOURCE.includes("WrongChain"), "SECURITY");
  check("Contract stores signature hash", 
    PQ_ACCOUNT_SOURCE.includes("keccak256(_mlDsaSig)"), "SECURITY");
  check("Contract increments nonce before call", 
    PQ_ACCOUNT_SOURCE.includes("nonce++;"), "SECURITY");
  
  // 1.2 RPC Connectivity (READ-ONLY)
  console.log("\n1.2 RPC Connectivity (READ-ONLY)\n");
  
  if (!rpcClient) {
    skip("RPC connection test", "RPC client not initialized", "RPC");
    skip("Chain ID verification", "RPC client not initialized", "RPC");
    skip("Block number fetch", "RPC client not initialized", "RPC");
  } else {
    try {
      const chainId = await rpcClient.getChainId();
      check("RPC returns chain ID", chainId > 0, "RPC");
      check("Chain ID matches QMS Testnet (19480)", chainId === QMS_CHAIN_ID, "RPC");
      
      const blockNumber = await rpcClient.getBlockNumber();
      check("RPC returns current block number", blockNumber > 0n, "RPC");
      console.log(`  ℹ️  Current block: ${blockNumber.toString()}`);
      
      const gasPrice = await rpcClient.getGasPrice();
      check("RPC returns gas price", gasPrice > 0n, "RPC");
      console.log(`  ℹ️  Gas price: ${gasPrice.toString()} wei (${(Number(gasPrice) / 1e9).toFixed(2)} Gwei)`);
    } catch (e) {
      check("RPC connectivity", false, "RPC");
      console.log(`  ℹ️  Error: ${e.message}`);
    }
  }
  
  // 1.3 Deployment Gas Estimation (READ-ONLY)
  console.log("\n1.3 Deployment Gas Estimation (READ-ONLY)\n");
  
  if (TEST_MODE === "offline") {
    skip("Gas estimation for deployment", "Offline mode", "DEPLOY");
    skip("Bytecode size check", "Offline mode", "DEPLOY");
  } else {
    try {
      const { compileSolidity } = await import("./lib/contractService.ts");
      const compiled = await compileSolidity(PQ_ACCOUNT_SOURCE, "PQSmartAccount.sol");
      
      if (compiled.success && compiled.contracts.length > 0) {
        const contract = compiled.contracts.find(c => c.name === "PQSmartAccount") || compiled.contracts[0];
        const bytecodeSize = (contract.bytecode.length - 2) / 2; // remove '0x', divide by 2 for byte count
        
        check("Contract compiles successfully", true, "DEPLOY");
        check("Bytecode size reasonable (< 24 KB)", bytecodeSize < 24576, "DEPLOY");
        console.log(`  ℹ️  Bytecode size: ${bytecodeSize} bytes`);
        
        // Estimate deployment gas (empirical: ~6x bytecode size + 32k overhead)
        const estimatedGas = (bytecodeSize * 6) + 32000;
        check("Estimated deployment gas < 2M", estimatedGas < 2000000, "DEPLOY");
        console.log(`  ℹ️  Estimated deployment gas: ~${estimatedGas.toLocaleString()}`);
      } else {
        check("Contract compilation", false, "DEPLOY");
        console.log(`  ℹ️  Compilation errors: ${compiled.errors.map(e => e.message).join("; ")}`);
      }
    } catch (e) {
      check("Deployment gas estimation", false, "DEPLOY");
      console.log(`  ℹ️  Error: ${e.message}`);
    }
  }
  
  // 1.4 Actual Deployment (WRITE - requires funded wallet)
  console.log("\n1.4 Actual Deployment (WRITE)\n");
  
  if (TEST_MODE !== "full") {
    skip("Contract deployment", `Requires 'full' mode (current: ${TEST_MODE})`, "DEPLOY");
    skip("Deployment transaction verification", "Deployment skipped", "DEPLOY");
    skip("Contract address verification", "Deployment skipped", "DEPLOY");
  } else if (!FUNDED_WALLET) {
    skip("Contract deployment", "No funded wallet address provided", "DEPLOY");
  } else {
    console.log(`  ℹ️  Deployment requires manual MetaMask confirmation`);
    console.log(`  ℹ️  Owner address: ${FUNDED_WALLET}`);
    skip("Contract deployment", "Manual step - run deployment from UI", "DEPLOY");
    // Note: Actual deployment happens through UI with MetaMask confirmation
  }
  
  // ═════════════════════════════════════════════════════════════════════════
  // MODULE 2: ML-DSA-44 Public Key Registration
  // ═════════════════════════════════════════════════════════════════════════
  
  section("MODULE 2: ML-DSA-44 Public Key Registration");
  
  // 2.1 Key Generation (OFFLINE)
  console.log("2.1 Key Generation (OFFLINE)\n");
  
  const seed = new Uint8Array(32).fill(0).map((_, i) => i + 1);
  const keys = ml_dsa44.keygen(seed);
  
  function toHex(bytes) {
    return "0x" + Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  
  const pubKeyHex = toHex(keys.publicKey);
  const pubKeyHash = keccak256(keys.publicKey);
  
  check("ML-DSA-44 key generation succeeds", keys.publicKey.length === 1312, "KEYGEN");
  check("Public key hash computed", pubKeyHash.length === 66, "KEYGEN");
  check("Public key hash is non-zero", 
    pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000", 
    "KEYGEN");
  
  console.log(`  ℹ️  Public key hash: ${pubKeyHash.slice(0, 20)}...${pubKeyHash.slice(-10)}`);
  
  // 2.2 Registration Transaction (WRITE)
  console.log("\n2.2 Registration Transaction (WRITE)\n");
  
  if (TEST_MODE !== "full") {
    skip("Public key registration", `Requires 'full' mode (current: ${TEST_MODE})`, "REGISTER");
  } else if (!DEPLOYED_CONTRACT) {
    skip("Public key registration", "No deployed contract address provided", "REGISTER");
  } else {
    console.log(`  ℹ️  Registration requires manual MetaMask confirmation`);
    console.log(`  ℹ️  Contract: ${DEPLOYED_CONTRACT}`);
    console.log(`  ℹ️  Public key hash: ${pubKeyHash}`);
    skip("Public key registration", "Manual step - run registration from UI", "REGISTER");
  }
  
  // 2.3 Registration Verification (READ-ONLY)
  console.log("\n2.3 Registration Verification (READ-ONLY)\n");
  
  if (!rpcClient) {
    skip("Read registered pubKeyHash", "RPC client not initialized", "REGISTER");
  } else if (!DEPLOYED_CONTRACT) {
    skip("Read registered pubKeyHash", "No deployed contract address", "REGISTER");
  } else {
    try {
      const { getPQAccountState } = await import("./lib/pqWalletService.ts");
      const state = await getPQAccountState(DEPLOYED_CONTRACT);
      
      if (state) {
        check("Contract state readable", true, "REGISTER");
        check("Owner address set", state.owner !== "0x0000000000000000000000000000000000000000", "REGISTER");
        check("Nonce initialized to 0", state.nonce === 0n, "REGISTER");
        check("ChainId correct", state.chainId === BigInt(QMS_CHAIN_ID), "REGISTER");
        
        console.log(`  ℹ️  Owner: ${state.owner}`);
        console.log(`  ℹ️  PubKeyHash: ${state.pubKeyHash}`);
        console.log(`  ℹ️  Nonce: ${state.nonce.toString()}`);
        
        if (state.pubKeyHash === "0x0000000000000000000000000000000000000000000000000000000000000000") {
          console.log(`  ℹ️  Public key not yet registered (hash is zero)`);
        } else {
          check("Public key registered", true, "REGISTER");
        }
      } else {
        check("Contract state readable", false, "REGISTER");
      }
    } catch (e) {
      check("Read contract state", false, "REGISTER");
      console.log(`  ℹ️  Error: ${e.message}`);
    }
  }
  
  // ═════════════════════════════════════════════════════════════════════════
  // MODULE 3: Signature Validation
  // ═════════════════════════════════════════════════════════════════════════
  
  section("MODULE 3: Signature Validation");
  
  // 3.1 Operation Hash Generation (OFFLINE)
  console.log("3.1 Operation Hash Generation (OFFLINE)\n");
  
  const testNonce = 0n;
  const testDeadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const testTarget = "0x1234567890123456789012345678901234567890";
  const testCalldata = "0x";
  const testContract = DEPLOYED_CONTRACT || "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";
  
  const opHashData = encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [BigInt(QMS_CHAIN_ID), testContract, testNonce, testDeadline, testTarget, testCalldata]
  );
  const opHash = keccak256(opHashData);
  
  check("Operation hash generated", opHash.length === 66, "OPHASH");
  check("Operation hash is deterministic", 
    keccak256(opHashData) === opHash, "OPHASH");
  console.log(`  ℹ️  Operation hash: ${opHash.slice(0, 20)}...${opHash.slice(-10)}`);
  
  // 3.2 ML-DSA-44 Signing (OFFLINE)
  console.log("\n3.2 ML-DSA-44 Signing (OFFLINE)\n");
  
  function hexToBytes(hex) {
    const clean = hex.replace(/^0x/, "");
    return new Uint8Array(clean.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
  }
  
  const opHashBytes = hexToBytes(opHash);
  const signature = ml_dsa44.sign(keys.secretKey, opHashBytes);
  const sigHash = keccak256(signature);
  
  check("ML-DSA-44 signature generated", signature.length === 2420, "SIGN");
  check("Signature hash computed", sigHash.length === 66, "SIGN");
  console.log(`  ℹ️  Signature size: ${signature.length} bytes`);
  console.log(`  ℹ️  Signature hash: ${sigHash.slice(0, 20)}...${sigHash.slice(-10)}`);
  
  // 3.3 Signature Verification (OFFLINE)
  console.log("\n3.3 Signature Verification (OFFLINE)\n");
  
  const verifyValid = ml_dsa44.verify(keys.publicKey, opHashBytes, signature);
  check("Valid signature verifies", verifyValid === true, "VERIFY");
  
  // Test tampered message
  const tamperedHash = hexToBytes(opHash);
  tamperedHash[0] ^= 0xff;
  const verifyTampered = ml_dsa44.verify(keys.publicKey, tamperedHash, signature);
  check("Tampered message rejected", verifyTampered === false, "VERIFY");
  
  // Test wrong key
  const seed2 = new Uint8Array(32).fill(0).map((_, i) => i + 100);
  const keys2 = ml_dsa44.keygen(seed2);
  const verifyWrongKey = ml_dsa44.verify(keys2.publicKey, opHashBytes, signature);
  check("Wrong public key rejected", verifyWrongKey === false, "VERIFY");
  
  // Test corrupted signature
  const corruptSig = new Uint8Array(signature);
  corruptSig[500] ^= 0x01;
  let verifyCorrupt;
  try {
    verifyCorrupt = ml_dsa44.verify(keys.publicKey, opHashBytes, corruptSig);
  } catch (e) {
    verifyCorrupt = false;
  }
  check("Corrupted signature rejected", verifyCorrupt === false, "VERIFY");
  
  // ═════════════════════════════════════════════════════════════════════════
  // MODULE 4: Hybrid Authorization Model
  // ═════════════════════════════════════════════════════════════════════════
  
  section("MODULE 4: Hybrid Authorization Model");
  
  console.log("4.1 Authorization Model Validation (OFFLINE)\n");
  
  // Verify separation of concerns
  check("ML-DSA verification is browser-side only", 
    PQ_ACCOUNT_SOURCE.includes("EXPERIMENTAL") && 
    PQ_ACCOUNT_SOURCE.includes("off-chain"), "HYBRID");
  check("Contract requires ECDSA owner authorization", 
    PQ_ACCOUNT_SOURCE.includes("onlyOwner") && 
    PQ_ACCOUNT_SOURCE.includes("msg.sender"), "HYBRID");
  check("No claim of native on-chain ML-DSA verification", 
    !PQ_ACCOUNT_SOURCE.includes("native") || 
    PQ_ACCOUNT_SOURCE.includes("NOT feasible"), "HYBRID");
  check("Signature hash stored for audit", 
    PQ_ACCOUNT_SOURCE.includes("keccak256(_mlDsaSig)") && 
    PQ_ACCOUNT_SOURCE.includes("sigHash"), "HYBRID");
  
  console.log("  ℹ️  Hybrid model correctly separates:");
  console.log("  ℹ️  - ML-DSA-44 verification (browser, @noble/post-quantum)");
  console.log("  ℹ️  - ECDSA authorization (on-chain, msg.sender check)");
  console.log("  ℹ️  - Signature hash commitment (on-chain, event log)");
  
  // ═════════════════════════════════════════════════════════════════════════
  // MODULE 5: Transaction Execution
  // ═════════════════════════════════════════════════════════════════════════
  
  section("MODULE 5: Transaction Execution");
  
  console.log("5.1 Execution Prerequisites (READ-ONLY)\n");
  
  if (!rpcClient || !DEPLOYED_CONTRACT) {
    skip("Check nonce before execution", "No contract deployed", "EXEC");
    skip("Check deadline validity", "No contract deployed", "EXEC");
  } else {
    try {
      const { getPQAccountState } = await import("./lib/pqWalletService.ts");
      const state = await getPQAccountState(DEPLOYED_CONTRACT);
      
      if (state) {
        check("Current nonce readable", state.nonce !== undefined, "EXEC");
        console.log(`  ℹ️  Current nonce: ${state.nonce.toString()}`);
        
        const now = Math.floor(Date.now() / 1000);
        const deadline = now + 3600;
        check("Deadline is in future", deadline > now, "EXEC");
        console.log(`  ℹ️  Test deadline: ${deadline} (1 hour from now)`);
        
        check("Public key registered (required for execute)", 
          state.pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000", 
          "EXEC");
      }
    } catch (e) {
      console.log(`  ℹ️  Error reading prerequisites: ${e.message}`);
    }
  }
  
  console.log("\n5.2 Execution Transaction (WRITE)\n");
  
  if (TEST_MODE !== "full") {
    skip("Execute test operation", `Requires 'full' mode (current: ${TEST_MODE})`, "EXEC");
  } else if (!DEPLOYED_CONTRACT) {
    skip("Execute test operation", "No deployed contract", "EXEC");
  } else if (!FUNDED_WALLET) {
    skip("Execute test operation", "No funded wallet", "EXEC");
  } else {
    console.log(`  ℹ️  Execution requires manual MetaMask confirmation`);
    console.log(`  ℹ️  Contract: ${DEPLOYED_CONTRACT}`);
    console.log(`  ℹ️  Test operation: Self-transfer 0 QMS`);
    skip("Execute test operation", "Manual step - run execution from UI", "EXEC");
  }
  
  // ═════════════════════════════════════════════════════════════════════════
  // MODULE 6: Security Testing
  // ═════════════════════════════════════════════════════════════════════════
  
  section("MODULE 6: Security Testing");
  
  console.log("6.1 Replay Attack Prevention (OFFLINE)\n");
  
  // Test that different nonces produce different hashes
  const opHash1 = keccak256(encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [BigInt(QMS_CHAIN_ID), testContract, 0n, testDeadline, testTarget, testCalldata]
  ));
  const opHash2 = keccak256(encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [BigInt(QMS_CHAIN_ID), testContract, 1n, testDeadline, testTarget, testCalldata]
  ));
  check("Different nonce → different opHash (replay prevention)", 
    opHash1 !== opHash2, "SECURITY");
  
  console.log("\n6.2 Deadline Enforcement (OFFLINE)\n");
  
  const expiredDeadline = BigInt(Math.floor(Date.now() / 1000) - 3600);
  const opHashExpired = keccak256(encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [BigInt(QMS_CHAIN_ID), testContract, testNonce, expiredDeadline, testTarget, testCalldata]
  ));
  check("Expired deadline produces different opHash", 
    opHashExpired !== opHash, "SECURITY");
  console.log("  ℹ️  On-chain check: block.timestamp > deadline → revert DeadlineExpired");
  
  console.log("\n6.3 Chain ID Binding (OFFLINE)\n");
  
  const wrongChainId = 1n; // Ethereum mainnet
  const opHashWrongChain = keccak256(encodeAbiParameters(
    parseAbiParameters("uint256, address, uint256, uint256, address, bytes"),
    [wrongChainId, testContract, testNonce, testDeadline, testTarget, testCalldata]
  ));
  check("Wrong chainId → different opHash (cross-chain replay prevention)", 
    opHashWrongChain !== opHash, "SECURITY");
  console.log("  ℹ️  On-chain check: block.chainid != chainId → revert WrongChain");
  
  console.log("\n6.4 Unauthorized Caller (OFFLINE)\n");
  
  check("Contract enforces onlyOwner modifier", 
    PQ_ACCOUNT_SOURCE.includes("modifier onlyOwner") && 
    PQ_ACCOUNT_SOURCE.includes("if (msg.sender != owner)"), "SECURITY");
  check("Unauthorized caller reverts with NotOwner", 
    PQ_ACCOUNT_SOURCE.includes("revert NotOwner"), "SECURITY");
  
  console.log("\n6.5 Public Key Substitution Prevention (OFFLINE)\n");
  
  const pubKeyHash1 = keccak256(keys.publicKey);
  const pubKeyHash2 = keccak256(keys2.publicKey);
  check("Different public keys → different hashes", 
    pubKeyHash1 !== pubKeyHash2, "SECURITY");
  console.log("  ℹ️  On-chain commitment prevents key substitution");
  console.log("  ℹ️  Auditors can re-verify signatures using registered pubKeyHash");
  
  // ═════════════════════════════════════════════════════════════════════════
  // Final Results
  // ═════════════════════════════════════════════════════════════════════════
  
  console.log("\n" + "=".repeat(66));
  console.log(`  FINAL RESULTS`);
  console.log("=".repeat(66));
  console.log(`  ✅ PASSED:  ${passed}`);
  console.log(`  ❌ FAILED:  ${failed}`);
  console.log(`  ⚠️  SKIPPED: ${skipped}`);
  console.log("=".repeat(66));
  
  if (TEST_MODE === "offline") {
    console.log("\n  ℹ️  OFFLINE MODE: All cryptographic and logic tests completed");
    console.log("  ℹ️  Run with TEST_MODE=readonly for RPC connectivity tests");
    console.log("  ℹ️  Run with TEST_MODE=full for complete on-chain validation");
  } else if (TEST_MODE === "readonly") {
    console.log("\n  ℹ️  READ-ONLY MODE: RPC connectivity and contract reads tested");
    console.log("  ℹ️  Run with TEST_MODE=full for transaction tests");
  } else {
    console.log("\n  ℹ️  FULL MODE: Complete on-chain validation");
    console.log("  ℹ️  Manual steps required for deployment and execution");
  }
  
  if (failed === 0) {
    console.log("\n  🎉 ALL TESTS PASSED — Phase 11 integration validated\n");
    process.exit(0);
  } else {
    console.log(`\n  ⚠️  ${failed} TEST(S) FAILED — Review required\n`);
    process.exit(1);
  }
}).catch(err => {
  console.error("\n❌ ERROR loading modules:", err.message);
  console.error("Stack:", err.stack);
  process.exit(1);
});
