/**
 * phase12_3-compile-test.mjs
 * Test contract compilation for deployment preparation
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('\n?? Loading contract source...');

// Read pqWalletService.ts
const pqWalletPath = join(__dirname, 'lib', 'pqWalletService.ts');
const pqWalletContent = readFileSync(pqWalletPath, 'utf-8');

// Extract PQ_ACCOUNT_SOURCE
const sourceMatch = pqWalletContent.match(/export const PQ_ACCOUNT_SOURCE = `([\s\S]*?)`;/);
if (!sourceMatch) {
  console.error('? PQ_ACCOUNT_SOURCE not found');
  process.exit(1);
}

const solSource = sourceMatch[1];
console.log(`? Contract source extracted: ${solSource.split('\n').length} lines`);

// Try to load solc (if available)
let solc;
try {
  const solcModule = await import('solc');
  solc = solcModule.default;
  console.log('? solc-js available');
} catch (e) {
  console.log('??  solc-js not found in dependencies');
  console.log('   Installing solc would enable browser-based compilation');
  console.log('   For now, we will prepare deployment parameters without compilation');
}

if (solc) {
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
          '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode', 'metadata']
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
        console.error('? Compilation errors:');
        errors.forEach(e => console.error(`   ${e.formattedMessage}`));
        process.exit(1);
      }
      
      if (warnings.length > 0) {
        console.log('??  Warnings:');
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
    
    console.log('? Compilation successful');
    console.log(`   Bytecode size: ${bytecode.length / 2} bytes`);
    console.log(`   Deployed bytecode: ${deployedBytecode.length / 2} bytes`);
    console.log(`   ABI entries: ${abi.length}`);
    
    // Check EVM deployment limits
    const MAX_CONTRACT_SIZE = 24576; // 24 KB (EIP-170)
    const deployedSize = deployedBytecode.length / 2;
    
    if (deployedSize > MAX_CONTRACT_SIZE) {
      console.error(`? Contract too large: ${deployedSize} bytes (max: ${MAX_CONTRACT_SIZE})`);
      process.exit(1);
    } else {
      console.log(`? Contract size OK: ${deployedSize} bytes (${((deployedSize/MAX_CONTRACT_SIZE)*100).toFixed(1)}% of limit)`);
    }
    
    // Save compilation result
    const result = {
      success: true,
      bytecode: '0x' + bytecode,
      deployedBytecode: '0x' + deployedBytecode,
      abi: abi,
      metadata: JSON.parse(contract.metadata),
      compilerVersion: solc.version(),
      evmVersion: 'shanghai',
      optimizer: { enabled: true, runs: 200 }
    };
    
    const { writeFileSync } = await import('fs');
    writeFileSync('compilation-result.json', JSON.stringify(result, null, 2));
    console.log('? Compilation result saved to compilation-result.json');
    
  } catch (e) {
    console.error('? Compilation error:', e.message);
    process.exit(1);
  }
} else {
  console.log('\n??  Skipping compilation (solc not available)');
  console.log('   Contract will be compiled in browser using existing service');
}

console.log('\n? STEP 2 COMPLETE');
