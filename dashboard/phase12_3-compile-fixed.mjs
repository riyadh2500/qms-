/**
 * phase12_3-compile-fixed.mjs
 * Fixed compilation with cleaned contract source
 */

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('\n?? Loading and cleaning contract source...');

const pqWalletPath = join(__dirname, 'lib', 'pqWalletService.ts');
const pqWalletContent = readFileSync(pqWalletPath, 'utf-8');

const sourceMatch = pqWalletContent.match(/export const PQ_ACCOUNT_SOURCE = `([\s\S]*?)`;/);
if (!sourceMatch) {
  console.error('? PQ_ACCOUNT_SOURCE not found');
  process.exit(1);
}

let solSource = sourceMatch[1];

// Clean up documentation comments that cause issues
solSource = solSource.replace(/@noble\/post-quantum/g, 'noble post-quantum library');

console.log(`? Contract source cleaned: ${solSource.split('\n').length} lines`);

// Load solc
const solcModule = await import('solc');
const solc = solcModule.default;
console.log(`? Compiler loaded: ${solc.version()}`);

console.log('\n?? Compiling contract...');

const input = {
  language: 'Solidity',
  sources: {
    'PQSmartAccount.sol': {
      content: solSource
    }
  },
  settings: {
    outputSelection: {
      '*': {
        '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode', 'evm.methodIdentifiers', 'metadata']
      }
    },
    optimizer: {
      enabled: true,
      runs: 200
    },
    evmVersion: 'shanghai'
  }
};

try {
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  
  if (output.errors) {
    const errors = output.errors.filter(e => e.severity === 'error');
    const warnings = output.errors.filter(e => e.severity === 'warning');
    
    if (errors.length > 0) {
      console.error('\n? Compilation errors:');
      errors.forEach(e => console.error(e.formattedMessage));
      process.exit(1);
    }
    
    if (warnings.length > 0) {
      console.log('\n??  Compilation warnings:');
      warnings.forEach(w => console.log(`   ${w.message}`));
    }
  }
  
  const contract = output.contracts['PQSmartAccount.sol']['PQSmartAccount'];
  
  if (!contract) {
    console.error('? Contract not found in compilation output');
    process.exit(1);
  }
  
  const bytecode = contract.evm.bytecode.object;
  const deployedBytecode = contract.evm.deployedBytecode.object;
  const abi = contract.abi;
  const methodIds = contract.evm.methodIdentifiers;
  
  console.log('\n? COMPILATION SUCCESSFUL');
  console.log(`   Compiler: ${solc.version()}`);
  console.log(`   EVM Version: shanghai`);
  console.log(`   Optimizer: enabled (200 runs)`);
  console.log(`   Creation bytecode: ${(bytecode.length / 2).toLocaleString()} bytes`);
  console.log(`   Deployed bytecode: ${(deployedBytecode.length / 2).toLocaleString()} bytes`);
  console.log(`   ABI entries: ${abi.length}`);
  console.log(`   Functions: ${Object.keys(methodIds).length}`);
  
  // Check EVM deployment limits
  const MAX_CONTRACT_SIZE = 24576; // 24 KB (EIP-170)
  const deployedSize = deployedBytecode.length / 2;
  const percentOfLimit = ((deployedSize / MAX_CONTRACT_SIZE) * 100).toFixed(1);
  
  if (deployedSize > MAX_CONTRACT_SIZE) {
    console.error(`\n? Contract exceeds EVM limit: ${deployedSize} bytes (max: ${MAX_CONTRACT_SIZE})`);
    process.exit(1);
  } else {
    console.log(`\n? Contract size within limits: ${deployedSize} bytes (${percentOfLimit}% of 24 KB max)`);
  }
  
  // Constructor ABI
  const constructor = abi.find(item => item.type === 'constructor');
  if (constructor) {
    console.log(`\n?? Constructor:`);
    console.log(`   Parameters: ${constructor.inputs.length}`);
    constructor.inputs.forEach(input => {
      console.log(`   - ${input.name}: ${input.type}`);
    });
  }
  
  // Function selectors
  console.log(`\n?? Function Selectors:`);
  Object.entries(methodIds).forEach(([sig, selector]) => {
    console.log(`   ${selector}: ${sig}`);
  });
  
  // Save compilation result
  const result = {
    success: true,
    bytecode: '0x' + bytecode,
    deployedBytecode: '0x' + deployedBytecode,
    abi: abi,
    methodIdentifiers: methodIds,
    metadata: JSON.parse(contract.metadata),
    compilerVersion: solc.version(),
    evmVersion: 'shanghai',
    optimizer: { enabled: true, runs: 200 },
    contractSize: deployedSize,
    sizePercentage: parseFloat(percentOfLimit)
  };
  
  writeFileSync('compilation-result.json', JSON.stringify(result, null, 2));
  console.log(`\n? Compilation result saved to compilation-result.json`);
  
  console.log('\n???????????????????????????????????????????????');
  console.log('? STEP 2 COMPLETE - COMPILATION SUCCESSFUL');
  console.log('???????????????????????????????????????????????\n');
  
} catch (e) {
  console.error('\n? Compilation error:', e.message);
  console.error(e.stack);
  process.exit(1);
}
