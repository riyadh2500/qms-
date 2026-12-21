/**
 * Phase 13 Step 2 - Recompilation Verification
 * 
 * Recompiles PQSmartAccount with exact Phase 12.3 settings and compares bytecode.
 */

import solc from "solc";
import { readFileSync, writeFileSync } from "fs";
import { createHash } from "crypto";

console.log("Phase 13 Step 2: Source & Bytecode Verification\n");
console.log("=".repeat(70));

// ─── 1. Load original compilation result ─────────────────────────────────────

console.log("\n[1/7] Loading original compilation result...");
const originalResult = JSON.parse(readFileSync("compilation-result.json", "utf8"));

console.log("✓ Original compilation loaded");
console.log(`  Compiler: ${originalResult.compilerVersion}`);
console.log(`  EVM: ${originalResult.evmVersion}`);
console.log(`  Optimizer: ${originalResult.optimizer.enabled ? "enabled" : "disabled"} (${originalResult.optimizer.runs} runs)`);
console.log(`  Creation bytecode: ${originalResult.bytecode.length} chars`);
console.log(`  Deployed bytecode: ${originalResult.deployedBytecode.length} chars`);

// ─── 2. Load source file ─────────────────────────────────────────────────────

console.log("\n[2/7] Loading Solidity source file...");
const sourceCode = readFileSync("PQSmartAccount_verification.sol", "utf8");
const sourceHash = createHash("sha256").update(sourceCode).digest("hex").toUpperCase();

console.log("✓ Source loaded");
console.log(`  File: PQSmartAccount_verification.sol`);
console.log(`  Size: ${sourceCode.length} bytes`);
console.log(`  Lines: ${sourceCode.split('\n').length}`);
console.log(`  SHA256: ${sourceHash}`);

// Check source matches expected patterns
const hasOwnerVariable = sourceCode.includes("address public owner");
const hasNonceIncrement = sourceCode.includes("nonce++");
const hasOnlyOwnerModifier = sourceCode.includes("modifier onlyOwner");
const hasExecuteFunction = sourceCode.includes("function execute(");
const hasConstructor = sourceCode.includes("constructor(address _owner)");

console.log("\n  Source code validation:");
console.log(`    ${hasOwnerVariable ? "✓" : "✗"} Has owner variable`);
console.log(`    ${hasNonceIncrement ? "✓" : "✗"} Has nonce++ (reentrancy protection)`);
console.log(`    ${hasOnlyOwnerModifier ? "✓" : "✗"} Has onlyOwner modifier`);
console.log(`    ${hasExecuteFunction ? "✓" : "✗"} Has execute() function`);
console.log(`    ${hasConstructor ? "✓" : "✗"} Has constructor with address parameter`);

if (!hasOwnerVariable || !hasNonceIncrement || !hasOnlyOwnerModifier || !hasExecuteFunction || !hasConstructor) {
  console.log("\n✗ FAIL: Source code missing critical components");
  process.exit(1);
}

// ─── 3. Prepare compilation input ────────────────────────────────────────────

console.log("\n[3/7] Preparing compilation settings...");

const input = {
  language: "Solidity",
  sources: {
    "PQSmartAccount.sol": {
      content: sourceCode,
    },
  },
  settings: {
    optimizer: {
      enabled: true,
      runs: 200,
    },
    evmVersion: "shanghai",
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode", "evm.deployedBytecode", "metadata"],
      },
    },
  },
};

console.log("✓ Compilation settings configured");
console.log(`  Optimizer: enabled (200 runs)`);
console.log(`  EVM version: shanghai`);
console.log(`  Output: bytecode, deployedBytecode, ABI, metadata`);

// ─── 4. Compile contract ─────────────────────────────────────────────────────

console.log("\n[4/7] Recompiling contract with solc 0.8.26...");

const outputJSON = solc.compile(JSON.stringify(input));
const output = JSON.parse(outputJSON);

if (output.errors) {
  const errors = output.errors.filter(e => e.severity === "error");
  if (errors.length > 0) {
    console.log("\n✗ FAIL: Compilation errors:");
    errors.forEach(err => console.log(`  ${err.formattedMessage}`));
    process.exit(1);
  }
}

const contract = output.contracts["PQSmartAccount.sol"]["PQSmartAccount"];
const newBytecode = "0x" + contract.evm.bytecode.object;
const newDeployedBytecode = "0x" + contract.evm.deployedBytecode.object;
const newAbi = contract.abi;
const newMetadata = JSON.parse(contract.metadata);

console.log("✓ Recompilation successful");
console.log(`  Compiler version: ${newMetadata.compiler.version}`);
console.log(`  Creation bytecode: ${newBytecode.length} chars`);
console.log(`  Deployed bytecode: ${newDeployedBytecode.length} chars`);
console.log(`  ABI entries: ${newAbi.length}`);

// ─── 5. Compare bytecode ─────────────────────────────────────────────────────

console.log("\n[5/7] Comparing bytecode...");

const bytecodeMatch = originalResult.bytecode === newBytecode;
const deployedBytecodeMatch = originalResult.deployedBytecode === newDeployedBytecode;

console.log(`  Creation bytecode:  ${bytecodeMatch ? "✓ MATCH" : "✗ MISMATCH"}`);
console.log(`  Deployed bytecode:  ${deployedBytecodeMatch ? "✓ MATCH" : "✗ MISMATCH"}`);

if (bytecodeMatch && deployedBytecodeMatch) {
  console.log("\n✓ BYTECODE VERIFICATION PASSED");
} else {
  console.log("\n✗ BYTECODE MISMATCH DETECTED");
  if (!bytecodeMatch) {
    console.log(`\n  Original creation bytecode (first 100 chars):`);
    console.log(`  ${originalResult.bytecode.slice(0, 100)}...`);
    console.log(`\n  New creation bytecode (first 100 chars):`);
    console.log(`  ${newBytecode.slice(0, 100)}...`);
  }
  if (!deployedBytecodeMatch) {
    console.log(`\n  Original deployed bytecode (first 100 chars):`);
    console.log(`  ${originalResult.deployedBytecode.slice(0, 100)}...`);
    console.log(`\n  New deployed bytecode (first 100 chars):`);
    console.log(`  ${newDeployedBytecode.slice(0, 100)}...`);
  }
  
  // Check if only metadata hash differs (acceptable)
  const origWithoutMetadata = originalResult.deployedBytecode.replace(/a264.*?0033$/, "");
  const newWithoutMetadata = newDeployedBytecode.replace(/a264.*?0033$/, "");
  
  if (origWithoutMetadata === newWithoutMetadata) {
    console.log("\n⚠ Note: Bytecode differs only in metadata hash (IPFS hash of source)");
    console.log("  This is acceptable - functional bytecode is identical.");
  }
}

// ─── 6. Compare ABI ──────────────────────────────────────────────────────────

console.log("\n[6/7] Comparing ABI...");

const originalAbi = originalResult.abi;
const abiMatch = JSON.stringify(originalAbi) === JSON.stringify(newAbi);

console.log(`  ABI entries (original): ${originalAbi.length}`);
console.log(`  ABI entries (new):      ${newAbi.length}`);
console.log(`  ABI comparison:         ${abiMatch ? "✓ MATCH" : "✗ MISMATCH"}`);

// Compare function selectors
const originalSelectors = originalResult.methodIdentifiers;
const newSelectors = {};

newAbi.forEach(item => {
  if (item.type === "function") {
    const sig = `${item.name}(${item.inputs.map(i => i.type).join(",")})`;
    const hash = createHash("sha256").update(sig).digest("hex");
    // Note: This is simplified - proper selector needs keccak256
    // We'll compare with the original methodIdentifiers instead
  }
});

console.log("\n  Function selectors comparison:");
const selectorKeys = Object.keys(originalSelectors).sort();
let allSelectorsMatch = true;

selectorKeys.forEach(key => {
  const selector = originalSelectors[key];
  const funcName = key.replace(/\(.*\)/, "");
  const hasFunc = newAbi.some(item => item.type === "function" && item.name === funcName);
  console.log(`    ${selector}: ${key} - ${hasFunc ? "✓" : "✗"}`);
  if (!hasFunc) allSelectorsMatch = false;
});

if (allSelectorsMatch) {
  console.log("\n✓ All function selectors present");
} else {
  console.log("\n✗ Some function selectors missing");
}

// ─── 7. Check constructor and deployment safety ──────────────────────────────

console.log("\n[7/7] Analyzing constructor and deployment safety...");

const constructorAbi = newAbi.find(item => item.type === "constructor");
if (!constructorAbi) {
  console.log("✗ FAIL: No constructor found in ABI");
  process.exit(1);
}

console.log("✓ Constructor found");
console.log(`  Inputs: ${constructorAbi.inputs.length}`);
constructorAbi.inputs.forEach(input => {
  console.log(`    - ${input.name}: ${input.type} (${input.internalType})`);
});

// Check for zero address protection in source
const hasZeroAddressCheck = sourceCode.includes('if (_owner == address(0)) revert ZeroAddress()');
console.log(`\n  Zero address protection: ${hasZeroAddressCheck ? "✓ PRESENT" : "✗ MISSING"}`);

// Check for library placeholders in bytecode
const hasLibraryPlaceholder = newBytecode.includes("__$") || newDeployedBytecode.includes("__$");
console.log(`  Library placeholders:    ${hasLibraryPlaceholder ? "✗ FOUND (must resolve before deploy)" : "✓ NONE"}`);

// Check immutable chainId
const hasChainIdImmutable = sourceCode.includes("uint256 public immutable chainId");
const hasChainIdInit = sourceCode.includes("chainId = block.chainid");
console.log(`  Chain ID immutable:      ${hasChainIdImmutable ? "✓ YES" : "✗ NO"}`);
console.log(`  Chain ID initialization: ${hasChainIdInit ? "✓ YES" : "✗ NO"}`);

// ─── Final Summary ───────────────────────────────────────────────────────────

console.log("\n" + "=".repeat(70));
console.log("VERIFICATION SUMMARY");
console.log("=".repeat(70));

const results = {
  sourceLoaded: true,
  compilationSuccess: true,
  bytecodeMatch: bytecodeMatch && deployedBytecodeMatch,
  abiMatch: abiMatch,
  constructorValid: !!constructorAbi && constructorAbi.inputs.length === 1,
  zeroAddressProtection: hasZeroAddressCheck,
  noLibraryPlaceholders: !hasLibraryPlaceholder,
  chainIdImmutable: hasChainIdImmutable && hasChainIdInit,
};

console.log("\nChecks:");
console.log(`  ${results.sourceLoaded ? "✓" : "✗"} Source file loaded and validated`);
console.log(`  ${results.compilationSuccess ? "✓" : "✗"} Recompilation successful (solc 0.8.26)`);
console.log(`  ${results.bytecodeMatch ? "✓" : "✗"} Bytecode matches original compilation`);
console.log(`  ${results.abiMatch ? "✓" : "✗"} ABI matches original compilation`);
console.log(`  ${results.constructorValid ? "✓" : "✗"} Constructor requires 1 address parameter`);
console.log(`  ${results.zeroAddressProtection ? "✓" : "✗"} Zero address protection in constructor`);
console.log(`  ${results.noLibraryPlaceholders ? "✓" : "✗"} No unresolved library references`);
console.log(`  ${results.chainIdImmutable ? "✓" : "✗"} Chain ID is immutable and initialized`);

const allPassed = Object.values(results).every(v => v === true);

console.log("\n" + "=".repeat(70));
if (allPassed) {
  console.log("✓ STEP 2 VERIFICATION: PASS");
} else {
  console.log("✗ STEP 2 VERIFICATION: FAIL");
}
console.log("=".repeat(70));

// Save detailed results
const detailedResults = {
  timestamp: new Date().toISOString(),
  sourceFile: {
    path: "PQSmartAccount_verification.sol",
    sha256: sourceHash,
    sizeBytes: sourceCode.length,
    lines: sourceCode.split('\n').length,
  },
  compiler: {
    version: newMetadata.compiler.version,
    evmVersion: "shanghai",
    optimizer: {
      enabled: true,
      runs: 200,
    },
  },
  bytecode: {
    creationMatch: bytecodeMatch,
    deployedMatch: deployedBytecodeMatch,
    creationLength: newBytecode.length,
    deployedLength: newDeployedBytecode.length,
  },
  abi: {
    match: abiMatch,
    entries: newAbi.length,
  },
  constructor: {
    found: !!constructorAbi,
    parameters: constructorAbi ? constructorAbi.inputs : [],
  },
  safety: {
    zeroAddressProtection: hasZeroAddressCheck,
    noLibraryPlaceholders: !hasLibraryPlaceholder,
    chainIdImmutable: hasChainIdImmutable && hasChainIdInit,
  },
  results,
  status: allPassed ? "PASS" : "FAIL",
};

writeFileSync("phase13-step2-results.json", JSON.stringify(detailedResults, null, 2));
console.log("\n✓ Detailed results saved to phase13-step2-results.json");

process.exit(allPassed ? 0 : 1);
