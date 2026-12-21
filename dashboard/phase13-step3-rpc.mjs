/**
 * Phase 13 Step 3 - Live RPC Verification
 * Performs all RPC calls needed for deployment parameter verification.
 * No transactions are broadcast. No private keys used.
 */

import { readFileSync, writeFileSync } from "fs";

const RPC_PRIMARY  = "https://rpc.testnet.qms.finance";
const RPC_FALLBACK = "https://qms-testnet.drpc.org";
const EXPECTED_CHAIN_ID = 19480;

// ─── RPC helper ───────────────────────────────────────────────────────────────

async function rpcCall(method, params = [], id = 1) {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id });
  for (const url of [RPC_PRIMARY, RPC_FALLBACK]) {
    try {
      const res = await fetch(url, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      const json = await res.json();
      if (json.error) {
        console.log(`  RPC error from ${url}: ${json.error.message}`);
        continue;
      }
      return { ok: true, result: json.result, endpoint: url };
    } catch (e) {
      console.log(`  RPC failed ${url}: ${e.message}`);
      if (url === RPC_FALLBACK) return { ok: false, result: null, error: e.message };
    }
  }
  return { ok: false, result: null, error: "All endpoints failed" };
}

// ─── Load compilation artifacts ──────────────────────────────────────────────

console.log("Phase 13 - Step 3: Constructor & Deployment Parameters Verification");
console.log("=".repeat(70));

console.log("\n[1/9] Loading compilation artifacts...");
const compilation = JSON.parse(readFileSync("compilation-result.json", "utf8"));

const bytecode         = compilation.bytecode;         // 0x-prefixed creation bytecode
const deployedBytecode = compilation.deployedBytecode; // 0x-prefixed deployed bytecode
const abi              = compilation.abi;
const compilerVersion  = compilation.compilerVersion;
const evmVersion       = compilation.evmVersion;
const optimizer        = compilation.optimizer;
const contractSize     = compilation.contractSize;

console.log(`  ✓ compilation-result.json loaded`);
console.log(`  Compiler:  ${compilerVersion}`);
console.log(`  EVM:       ${evmVersion}`);
console.log(`  Optimizer: enabled=${optimizer.enabled}, runs=${optimizer.runs}`);
console.log(`  Creation bytecode length:  ${bytecode.length} chars`);
console.log(`  Deployed bytecode length:  ${deployedBytecode.length} chars`);
console.log(`  Contract size (deployed):  ${contractSize} bytes`);

// ─── Inspect constructor ABI ──────────────────────────────────────────────────

console.log("\n[2/9] Inspecting constructor ABI...");
const constructorAbi = abi.find(e => e.type === "constructor");
if (!constructorAbi) {
  console.log("  ✗ FAIL: No constructor found in ABI");
  process.exit(1);
}

console.log(`  ✓ Constructor found`);
console.log(`  Inputs: ${constructorAbi.inputs.length}`);
constructorAbi.inputs.forEach((inp, i) => {
  console.log(`    [${i}] name: ${inp.name}, type: ${inp.type}, internalType: ${inp.internalType}`);
});
console.log(`  stateMutability: ${constructorAbi.stateMutability}`);

// ─── Owner address validation ─────────────────────────────────────────────────

console.log("\n[3/9] Owner address requirements...");
console.log("  ⚠ NO owner address has been provided yet.");
console.log("  The owner address must be supplied by the user.");
console.log("");
console.log("  Validation rules (will be applied when address is provided):");
console.log("    1. Must start with 0x");
console.log("    2. Must be exactly 42 characters (0x + 40 hex chars)");
console.log("    3. Must NOT be 0x0000000000000000000000000000000000000000");
console.log("    4. Must be a checksummed or lowercase valid address");
console.log("    5. User must control the private key for this address");
console.log("    6. Address must be connected to MetaMask on Chain ID 19480");

// ─── Live Chain ID check ──────────────────────────────────────────────────────

console.log("\n[4/9] Verifying Chain ID via live RPC...");
const chainIdRes = await rpcCall("eth_chainId", [], 1);
let chainIdHex    = null;
let chainIdDec    = null;
let chainIdMatch  = false;

if (chainIdRes.ok) {
  chainIdHex   = chainIdRes.result;
  chainIdDec   = parseInt(chainIdHex, 16);
  chainIdMatch = chainIdDec === EXPECTED_CHAIN_ID;
  console.log(`  ✓ RPC responded (endpoint: ${chainIdRes.endpoint})`);
  console.log(`  Raw result:   ${chainIdHex}`);
  console.log(`  Decimal:      ${chainIdDec}`);
  console.log(`  Expected:     ${EXPECTED_CHAIN_ID}`);
  console.log(`  Match:        ${chainIdMatch ? "✓ YES" : "✗ NO"}`);
} else {
  console.log(`  ✗ Chain ID RPC call failed: ${chainIdRes.error}`);
}

// ─── Live block number ────────────────────────────────────────────────────────

console.log("\n[5/9] Fetching current block number...");
const blockRes = await rpcCall("eth_blockNumber", [], 2);
let blockHex = null;
let blockDec = null;

if (blockRes.ok) {
  blockHex = blockRes.result;
  blockDec = parseInt(blockHex, 16);
  console.log(`  ✓ Block number: ${blockHex} = ${blockDec.toLocaleString()} (network is active)`);
} else {
  console.log(`  ✗ Block number RPC call failed: ${blockRes.error}`);
}

// ─── Live gas price ───────────────────────────────────────────────────────────

console.log("\n[6/9] Fetching live gas price...");
const gasPriceRes = await rpcCall("eth_gasPrice", [], 3);
let gasPriceHex  = null;
let gasPriceWei  = null;
let gasPriceGwei = null;

if (gasPriceRes.ok) {
  gasPriceHex  = gasPriceRes.result;
  gasPriceWei  = BigInt(gasPriceHex);
  gasPriceGwei = Number(gasPriceWei) / 1e9;
  console.log(`  ✓ Gas price (hex):  ${gasPriceHex}`);
  console.log(`  Gas price (Wei):    ${gasPriceWei.toString()}`);
  console.log(`  Gas price (Gwei):   ${gasPriceGwei.toFixed(4)}`);
} else {
  console.log(`  ✗ Gas price RPC call failed: ${gasPriceRes.error}`);
}

// ─── ABI-encode constructor argument ─────────────────────────────────────────

console.log("\n[7/9] ABI encoding constructor argument...");
console.log("  Constructor input: address _owner");
console.log("  ABI type: address (20 bytes, left-padded to 32 bytes)");
console.log("");
console.log("  Encoding scheme:");
console.log("    - Strip 0x prefix from address");
console.log("    - Left-pad with zeros to 64 hex characters (32 bytes)");
console.log("    - Prefix with 0x");
console.log("");

// Demonstrate encoding with a placeholder to show the method is correct
// The actual owner address will be substituted at deployment time
const PLACEHOLDER = "OWNER_ADDRESS_40_HEX_CHARS_HERE__________";
console.log(`  Formula:  '0x' + '0'.repeat(24) + ownerAddress.slice(2)`);
console.log(`  Example encoding for a valid address:`);
console.log(`    Input:   0xABCD...1234 (20 bytes)`);
console.log(`    Encoded: 0x000000000000000000000000ABCD...1234 (32 bytes)`);
console.log("");
console.log("  ⚠ Owner address not provided — encoding cannot be finalized.");
console.log("    Deployment data = creation bytecode + encoded owner address");

// ─── Deployment data length ───────────────────────────────────────────────────

console.log("\n[8/9] Calculating deployment transaction data length...");
const bytecodeHexLen    = bytecode.length - 2; // strip 0x
const bytecodeBytes     = bytecodeHexLen / 2;
const constructorArgLen = 64;  // 32 bytes = 64 hex chars
const constructorArgBytes = 32;
const totalHexLen       = bytecodeHexLen + constructorArgLen;
const totalBytes        = bytecodeBytes + constructorArgBytes;

console.log(`  Creation bytecode:        ${bytecodeHexLen} hex chars = ${bytecodeBytes} bytes`);
console.log(`  Constructor argument:     ${constructorArgLen} hex chars = ${constructorArgBytes} bytes (address padded to 32 bytes)`);
console.log(`  Total deployment data:    ${totalHexLen} hex chars = ${totalBytes} bytes`);
console.log(`  Total (with 0x prefix):   ${totalHexLen + 2} chars`);

// ─── eth_estimateGas with placeholder ────────────────────────────────────────

console.log("\n[9/9] Running eth_estimateGas (placeholder owner for structure test)...");
// We use a known non-zero valid address for gas estimation
// This is NOT a deployment - it's a gas estimate only
const ESTIMATE_PLACEHOLDER = "0000000000000000000000000000000000000001";
const encodedPlaceholder   = "0".repeat(24) + ESTIMATE_PLACEHOLDER;
const deploymentData       = bytecode + encodedPlaceholder;

console.log(`  Using placeholder owner:  0x${ESTIMATE_PLACEHOLDER} (non-zero, for estimate only)`);
console.log(`  Deployment data length:   ${deploymentData.length} chars`);

const gasEstimateRes = await rpcCall("eth_estimateGas", [{
  from: "0x0000000000000000000000000000000000000001",
  data: deploymentData,
}], 4);

let gasEstimateHex  = null;
let gasEstimateDec  = null;
let gasWith50Pct    = null;
let estimatedCost   = null;

if (gasEstimateRes.ok) {
  gasEstimateHex = gasEstimateRes.result;
  gasEstimateDec = parseInt(gasEstimateHex, 16);
  gasWith50Pct   = Math.ceil(gasEstimateDec * 1.5);

  if (gasPriceWei) {
    const costWei  = BigInt(gasWith50Pct) * gasPriceWei;
    const costGwei = Number(costWei) / 1e9;
    const costQms  = costGwei / 1e9;
    estimatedCost  = { wei: costWei.toString(), gwei: costGwei.toFixed(6), qms: costQms.toFixed(8) };
  }

  console.log(`  ✓ Gas estimate (hex):     ${gasEstimateHex}`);
  console.log(`  Gas estimate (dec):       ${gasEstimateDec.toLocaleString()} gas`);
  console.log(`  With 50% safety margin:   ${gasWith50Pct.toLocaleString()} gas (0x${gasWith50Pct.toString(16).toUpperCase()})`);
  if (estimatedCost) {
    console.log(`  Estimated cost:`);
    console.log(`    Wei:  ${estimatedCost.wei}`);
    console.log(`    Gwei: ${estimatedCost.gwei}`);
    console.log(`    QMS:  ${estimatedCost.qms}`);
  }
} else {
  console.log(`  ✗ Gas estimation failed: ${gasEstimateRes.error}`);
}

// ─── Wallet balance check note ────────────────────────────────────────────────

console.log("\n[+] Wallet balance check (eth_getBalance)...");
console.log("  ⚠ Owner address not provided — cannot call eth_getBalance yet.");
console.log("  Once owner address is supplied, balance will be checked against:");
if (estimatedCost) {
  console.log(`    Required minimum: ~${estimatedCost.qms} QMS (deployment cost with margin)`);
  console.log(`    Recommended:      0.001 QMS`);
}

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log("\n" + "=".repeat(70));
console.log("STEP 3 RPC RESULTS SUMMARY");
console.log("=".repeat(70));

const summary = {
  timestamp:   new Date().toISOString(),
  rpc: {
    chainId: {
      raw:      chainIdHex,
      decimal:  chainIdDec,
      expected: EXPECTED_CHAIN_ID,
      match:    chainIdMatch,
      status:   chainIdRes.ok ? (chainIdMatch ? "VERIFIED" : "WRONG_CHAIN") : "RPC_FAILED",
    },
    blockNumber: {
      raw:     blockHex,
      decimal: blockDec,
      status:  blockRes.ok ? "VERIFIED" : "RPC_FAILED",
    },
    gasPrice: {
      raw:    gasPriceHex,
      wei:    gasPriceWei?.toString() ?? null,
      gwei:   gasPriceGwei ?? null,
      status: gasPriceRes.ok ? "VERIFIED" : "RPC_FAILED",
    },
    gasEstimate: {
      raw:            gasEstimateHex,
      decimal:        gasEstimateDec,
      with50PctHex:   gasWith50Pct ? "0x" + gasWith50Pct.toString(16).toUpperCase() : null,
      with50PctDec:   gasWith50Pct,
      estimatedCost:  estimatedCost,
      status:         gasEstimateRes.ok ? "VERIFIED" : "RPC_FAILED",
    },
  },
  compilation: {
    bytecodeLength:         bytecode.length,
    deployedBytecodeLength: deployedBytecode.length,
    contractSizeBytes:      contractSize,
    sizePercentage:         compilation.sizePercentage,
  },
  deployment: {
    bytecodeHexChars:       bytecodeHexLen,
    constructorArgHexChars: constructorArgLen,
    totalHexChars:          totalHexLen,
    totalBytes:             totalBytes,
  },
  constructor: {
    found:        true,
    inputCount:   constructorAbi.inputs.length,
    inputs:       constructorAbi.inputs,
    ownerAddress: null,  // NOT PROVIDED - must come from user
    ownerStatus:  "PENDING_USER_INPUT",
  },
  balanceCheck: {
    status:  "PENDING_OWNER_ADDRESS",
    minRequired: estimatedCost?.qms ?? null,
    recommended: "0.001",
  },
  checks: {
    compilationLoaded:    true,
    constructorFound:     true,
    chainIdVerified:      chainIdRes.ok && chainIdMatch,
    networkActive:        blockRes.ok && blockDec > 0,
    gasPriceFetched:      gasPriceRes.ok,
    gasEstimated:         gasEstimateRes.ok,
    ownerAddressProvided: false,
    balanceChecked:       false,
  },
};

const criticalChecks = [
  summary.checks.compilationLoaded,
  summary.checks.constructorFound,
  summary.checks.chainIdVerified,
  summary.checks.networkActive,
  summary.checks.gasPriceFetched,
  summary.checks.gasEstimated,
];
const allCriticalPass = criticalChecks.every(v => v);
const ownerPending    = !summary.checks.ownerAddressProvided;

summary.status = allCriticalPass && !ownerPending ? "PASS"
               : allCriticalPass && ownerPending   ? "PASS_WITH_WARNINGS"
               : "FAIL";

console.log(`\n  Chain ID:        ${summary.rpc.chainId.status} (${chainIdDec ?? "N/A"})`);
console.log(`  Network Active:  ${summary.checks.networkActive ? "YES" : "NO"} (block ${blockDec?.toLocaleString() ?? "N/A"})`);
console.log(`  Gas Price:       ${summary.rpc.gasPrice.status} (${gasPriceGwei?.toFixed(4) ?? "N/A"} Gwei)`);
console.log(`  Gas Estimate:    ${summary.rpc.gasEstimate.status} (${gasEstimateDec?.toLocaleString() ?? "N/A"} gas)`);
console.log(`  Owner Address:   PENDING USER INPUT`);
console.log(`  Balance Check:   PENDING OWNER ADDRESS`);
console.log(`\n  Overall Status:  ${summary.status}`);

writeFileSync("phase13-step3-results.json", JSON.stringify(summary, null, 2));
console.log("\n  ✓ Results saved to phase13-step3-results.json");
console.log("=".repeat(70));
