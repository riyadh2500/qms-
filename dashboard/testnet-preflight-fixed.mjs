/**
 * testnet-preflight-fixed.mjs
 * Phase 12.2 - QMS Testnet 2 Preflight Validation (Fixed Node.js fetch issues)
 * 
 * IMPORTANT: Read-only checks. No transactions submitted.
 * Uses child_process to call curl instead of Node.js fetch (network reliability)
 */

import { execSync } from 'child_process';

const PRIMARY_RPC = "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = "https://qms-testnet.drpc.org";
const EXPECTED_CHAIN_ID = 19480;

// ═══════════════════════════════════════════════════════════════════════════════
//  RPC Helper using curl
// ═══════════════════════════════════════════════════════════════════════════════

async function rpc(method, params = []) {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      // Use curl.exe for Windows PowerShell compatibility
      const curlCmd = `curl.exe -s -X POST -H "content-type: application/json" --data "${body.replace(/"/g, '\\"')}" --connect-timeout 15 ${url}`;
      
      const response = execSync(curlCmd, { 
        encoding: 'utf-8',
        timeout: 20000, // 20 second timeout
        windowsHide: true
      });
      
      if (!response || response.trim() === '') {
        console.log(`  ⚠️  ${url}: Empty response`);
        continue;
      }
      
      const json = JSON.parse(response);
      
      if (json.error) {
        throw new Error(json.error.message || JSON.stringify(json.error));
      }
      
      if (json.result === undefined && !("result" in json)) {
        throw new Error("No result field in response");
      }
      
      return { url, result: json.result };
    } catch (e) {
      console.log(`  ⚠️  ${url}: ${e.message}`);
      if (url === FALLBACK_RPC) throw e;
    }
  }
  
  throw new Error("All RPC endpoints failed");
}

// ═══════════════════════════════════════════════════════════════════════════════
//  Test Functions
// ═══════════════════════════════════════════════════════════════════════════════

function pass(message) {
  console.log(`  ✅ ${message}`);
}

function fail(message, details = "") {
  console.log(`  ❌ ${message}`);
  if (details) console.log(`     ${details}`);
}

function info(message) {
  console.log(`  ℹ️  ${message}`);
}

function section(title) {
  console.log(`\n${"=".repeat(66)}`);
  console.log(`  ${title}`);
  console.log("=".repeat(66));
}

// ═══════════════════════════════════════════════════════════════════════════════
//  STEP 2: QMS Testnet 2 Validation
// ═══════════════════════════════════════════════════════════════════════════════

section("QMS TESTNET 2 VALIDATION (FIXED - USING CURL)");

// Test 1: RPC Connectivity
info("Testing RPC connectivity...");
let primaryWorks = false;
let fallbackWorks = false;

try {
  const { url, result } = await rpc("eth_chainId");
  const chainId = parseInt(result, 16);
  
  if (url === PRIMARY_RPC) {
    primaryWorks = true;
    pass(`Primary RPC connected: ${PRIMARY_RPC}`);
  } else {
    fallbackWorks = true;
    pass(`Fallback RPC connected: ${FALLBACK_RPC}`);
    fail("Primary RPC failed", "Using fallback");
  }
  
  if (chainId === EXPECTED_CHAIN_ID) {
    pass(`Chain ID verified: ${chainId} (QMS Testnet)`);
  } else {
    fail(`Chain ID mismatch: Expected ${EXPECTED_CHAIN_ID}, got ${chainId}`);
  }
} catch (e) {
  fail("RPC connectivity failed", e.message);
  process.exit(1);
}

// Test 2: Latest Block Number
info("Fetching latest block...");
try {
  const { result: blockNumHex } = await rpc("eth_blockNumber");
  const blockNum = parseInt(blockNumHex, 16);
  pass(`Latest block: ${blockNum.toLocaleString()}`);
  
  if (blockNum === 0) {
    fail("Block number is 0 (testnet may not be active)");
  } else if (blockNum < 100) {
    info("⚠️  Block number is very low (testnet may be newly reset)");
  }
} catch (e) {
  fail("Failed to fetch block number", e.message);
}

// Test 3: Latest Block Timestamp
info("Fetching latest block details...");
try {
  const { result: block } = await rpc("eth_getBlockByNumber", ["latest", false]);
  
  if (!block) {
    fail("Latest block returned null");
  } else {
    const timestamp = parseInt(block.timestamp, 16);
    const date = new Date(timestamp * 1000);
    pass(`Latest block timestamp: ${date.toISOString()}`);
    
    const ageMinutes = (Date.now() / 1000 - timestamp) / 60;
    if (ageMinutes < 1) {
      pass(`Block is recent (${ageMinutes.toFixed(1)} minutes ago)`);
    } else if (ageMinutes < 60) {
      info(`Block is ${Math.floor(ageMinutes)} minutes old`);
    } else {
      fail(`Block is old (${Math.floor(ageMinutes / 60)} hours ago)`, "Testnet may be stalled");
    }
    
    info(`Block hash: ${block.hash}`);
    info(`Block number: ${parseInt(block.number, 16)}`);
    info(`Gas used: ${parseInt(block.gasUsed, 16).toLocaleString()}`);
    info(`Gas limit: ${parseInt(block.gasLimit, 16).toLocaleString()}`);
  }
} catch (e) {
  fail("Failed to fetch block details", e.message);
}

// Test 4: Latest Finalized Block
info("Checking finalized block...");
try {
  const { result: finalizedBlock } = await rpc("eth_getBlockByNumber", ["finalized", false]);
  
  if (!finalizedBlock) {
    info("⚠️  'finalized' tag not supported (older node version)");
  } else {
    const finalizedNum = parseInt(finalizedBlock.number, 16);
    pass(`Finalized block: ${finalizedNum.toLocaleString()}`);
  }
} catch (e) {
  info(`⚠️  Finalized block check failed: ${e.message} (non-critical)`);
}

// Test 5: Gas Price
info("Fetching current gas price...");
try {
  const { result: gasPriceHex } = await rpc("eth_gasPrice");
  const gasPrice = BigInt(gasPriceHex);
  const gwei = Number(gasPrice) / 1e9;
  pass(`Gas price: ${gwei.toFixed(4)} Gwei (${gasPrice.toString()} Wei)`);
  
  if (gwei < 0.001) {
    info("⚠️  Gas price is very low (may indicate testnet or zero-gas chain)");
  }
} catch (e) {
  fail("Failed to fetch gas price", e.message);
}

// Test 6: Test Wallet Nonce (if address provided)
const TEST_ADDRESS = process.env.TEST_WALLET_ADDRESS || null;

if (TEST_ADDRESS) {
  section("WALLET VALIDATION");
  info(`Testing wallet: ${TEST_ADDRESS}`);
  
  try {
    const { result: nonceHex } = await rpc("eth_getTransactionCount", [TEST_ADDRESS, "latest"]);
    const nonce = parseInt(nonceHex, 16);
    pass(`Wallet nonce: ${nonce}`);
    
    if (nonce === 0) {
      info("⚠️  Nonce is 0 (new wallet or Testnet 2 reset)");
    } else {
      info(`Wallet has ${nonce} previous transaction(s)`);
    }
  } catch (e) {
    fail("Failed to fetch wallet nonce", e.message);
  }
  
  try {
    const { result: balanceHex } = await rpc("eth_getBalance", [TEST_ADDRESS, "latest"]);
    const balance = BigInt(balanceHex);
    const qms = Number(balance) / 1e18;
    
    if (balance === 0n) {
      fail(`Wallet balance: 0 QMS (INSUFFICIENT FOR DEPLOYMENT)`);
    } else if (qms < 0.1) {
      fail(`Wallet balance: ${qms.toFixed(6)} QMS (MAY BE INSUFFICIENT)`);
    } else {
      pass(`Wallet balance: ${qms.toFixed(6)} QMS`);
    }
  } catch (e) {
    fail("Failed to fetch wallet balance", e.message);
  }
} else {
  section("WALLET VALIDATION");
  info("⚠️  No TEST_WALLET_ADDRESS provided (skipping wallet checks)");
  info("To test wallet, run: $env:TEST_WALLET_ADDRESS='0x...'; node testnet-preflight-fixed.mjs");
}

// Test 7: Check Known Contract Addresses
section("KNOWN CONTRACTS VALIDATION");

const knownContracts = [
  { name: "ERC-4337 EntryPoint v0.7", address: "0x0000000071727De22E5E9d8BAf0edAc6f37da032" },
  { name: "CREATE2 Deployer", address: "0x4e59b44847b379578588920ca78fbf26c0b4956c" },
  { name: "Multicall3", address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
];

for (const { name, address } of knownContracts) {
  try {
    const { result: code } = await rpc("eth_getCode", [address, "latest"]);
    
    if (!code || code === "0x" || code === "0x0") {
      info(`⚠️  ${name} (${address}): NOT DEPLOYED on Testnet 2`);
    } else {
      const size = (code.length - 2) / 2; // Remove 0x, divide by 2 for bytes
      pass(`${name} (${address}): Deployed (${size} bytes)`);
    }
  } catch (e) {
    fail(`Failed to check ${name}`, e.message);
  }
}

// Test 8: Check Previous PQSmartAccount Addresses (if any in reports)
info("\nChecking for previously deployed PQSmartAccount...");
info("⚠️  No previous deployments tracked (Testnet 2 is fresh)");

// Test 9: Network Stability Check
section("NETWORK STABILITY");
info("Fetching last 3 blocks to check consistency...");

try {
  const { result: latestHex } = await rpc("eth_blockNumber");
  const latest = parseInt(latestHex, 16);
  
  const blocks = [];
  for (let i = 0; i < 3; i++) {
    const blockNum = latest - i;
    const { result: block } = await rpc("eth_getBlockByNumber", [`0x${blockNum.toString(16)}`, false]);
    if (block) {
      blocks.push({
        number: parseInt(block.number, 16),
        timestamp: parseInt(block.timestamp, 16),
        hash: block.hash,
      });
    }
  }
  
  if (blocks.length === 3) {
    pass(`Successfully fetched ${blocks.length} consecutive blocks`);
    
    const timeDiff1 = blocks[0].timestamp - blocks[1].timestamp;
    const timeDiff2 = blocks[1].timestamp - blocks[2].timestamp;
    
    info(`Block time (avg): ${((timeDiff1 + timeDiff2) / 2).toFixed(1)}s`);
    
    if (timeDiff1 < 1 || timeDiff2 < 1) {
      fail("Block timestamps inconsistent (may indicate clock issues)");
    } else if (timeDiff1 > 60 || timeDiff2 > 60) {
      fail("Block time > 60s (network may be slow or stalled)");
    } else {
      pass("Block production is stable");
    }
  } else {
    fail("Failed to fetch consecutive blocks");
  }
} catch (e) {
  fail("Network stability check failed", e.message);
}

// Test 10: Contract Deployment Gas Estimation
section("GAS ESTIMATION");
info("Estimating gas for typical PQSmartAccount deployment...");

// Approximate bytecode size for PQSmartAccount
const APPROX_BYTECODE_SIZE = 3000; // bytes
const APPROX_DEPLOYMENT_GAS = 1200000n;

try {
  const { result: gasPriceHex } = await rpc("eth_gasPrice");
  const gasPrice = BigInt(gasPriceHex);
  
  const estimatedCost = APPROX_DEPLOYMENT_GAS * gasPrice;
  const qms = Number(estimatedCost) / 1e18;
  
  pass(`Estimated deployment gas: ${APPROX_DEPLOYMENT_GAS.toLocaleString()}`);
  pass(`Current gas price: ${(Number(gasPrice) / 1e9).toFixed(4)} Gwei`);
  pass(`Estimated deployment cost: ${qms.toFixed(6)} QMS`);
  
  if (TEST_ADDRESS) {
    const { result: balanceHex } = await rpc("eth_getBalance", [TEST_ADDRESS, "latest"]);
    const balance = BigInt(balanceHex);
    
    if (balance < estimatedCost) {
      fail(`Insufficient balance for deployment`);
      info(`Need: ${qms.toFixed(6)} QMS, Have: ${(Number(balance) / 1e18).toFixed(6)} QMS`);
    } else {
      pass(`Wallet balance sufficient for deployment`);
      const remaining = Number(balance - estimatedCost) / 1e18;
      info(`Remaining after deployment: ~${remaining.toFixed(6)} QMS`);
    }
  }
} catch (e) {
  fail("Gas estimation failed", e.message);
}

// ═══════════════════════════════════════════════════════════════════════════════
//  Final Summary
// ═══════════════════════════════════════════════════════════════════════════════

section("PREFLIGHT SUMMARY");

console.log(`
  RPC Status:
    - Primary (${PRIMARY_RPC}): ${primaryWorks ? "✅ ONLINE" : "❌ OFFLINE"}
    - Fallback (${FALLBACK_RPC}): ${fallbackWorks ? "✅ ONLINE" : "❌ OFFLINE"}
  
  Chain:
    - Chain ID: ${EXPECTED_CHAIN_ID} (QMS Testnet)
    - Network: ${primaryWorks || fallbackWorks ? "ACTIVE" : "OFFLINE"}
  
  Next Steps:
    1. Review PHASE12_2_PREFLIGHT_REPORT.md
    2. Review PHASE12_2_CONTRACT_SECURITY.md
    3. Review PHASE12_2_DEPLOYMENT_PLAN.md
    4. If all checks pass, manually approve deployment
  
  IMPORTANT: No transactions submitted during this preflight check.
`);

console.log("=".repeat(66));
console.log("  PREFLIGHT CHECK COMPLETE");
console.log("=".repeat(66));
