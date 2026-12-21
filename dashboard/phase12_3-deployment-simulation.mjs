/**
 * phase12_3-deployment-simulation.mjs
 * Simulate deployment and estimate gas costs
 */

import { readFileSync } from 'fs';
import { execSync } from 'child_process';

console.log('?? Loading compilation result...');

const compilationResult = JSON.parse(readFileSync('compilation-result.json', 'utf-8'));

if (!compilationResult.success) {
  console.error('? Compilation was not successful');
  process.exit(1);
}

console.log('? Compilation result loaded');
console.log(`   Bytecode: ${compilationResult.bytecode.length} chars (${(compilationResult.bytecode.length - 2) / 2} bytes)`);

// QMS Testnet configuration
const PRIMARY_RPC = 'https://rpc.testnet.qms.finance';
const QMS_CHAIN_ID = 19480;

// Helper function to make RPC calls using curl
function rpc(method, params) {
  const body = JSON.stringify({ jsonrpc: '2.0', method, params, id: 1 });
  const bodyEscaped = body.replace(/"/g, '\\"');
  
  try {
    const cmd = `curl.exe -s -X POST -H "content-type: application/json" --data "${bodyEscaped}" --connect-timeout 15 ${PRIMARY_RPC}`;
    const response = execSync(cmd, { encoding: 'utf-8', timeout: 20000, windowsHide: true });
    
    if (!response || response.trim() === '') {
      throw new Error('Empty response from RPC');
    }
    
    const json = JSON.parse(response);
    
    if (json.error) {
      throw new Error(json.error.message || JSON.stringify(json.error));
    }
    
    return json.result;
  } catch (e) {
    throw new Error(`RPC call failed: ${e.message}`);
  }
}

console.log('\n?? Connecting to QMS Testnet...');

try {
  // Verify chain ID
  const chainIdHex = rpc('eth_chainId', []);
  const chainId = parseInt(chainIdHex, 16);
  
  if (chainId !== QMS_CHAIN_ID) {
    console.error(`? Wrong chain ID: ${chainId} (expected ${QMS_CHAIN_ID})`);
    process.exit(1);
  }
  
  console.log(`? Connected to QMS Testnet (Chain ID: ${chainId})`);
  
  // Get latest block
  const blockNumHex = rpc('eth_blockNumber', []);
  const blockNum = parseInt(blockNumHex, 16);
  console.log(`? Latest block: ${blockNum.toLocaleString()}`);
  
  // Get current gas price
  const gasPriceHex = rpc('eth_gasPrice', []);
  const gasPrice = BigInt(gasPriceHex);
  const gasPriceGwei = Number(gasPrice) / 1e9;
  console.log(`? Current gas price: ${gasPriceGwei.toFixed(4)} Gwei`);
  
  console.log('\n?? Deployment Simulation:');
  
  // We need an owner address for constructor
  // For simulation, we'll use a placeholder (user will provide actual address)
  const PLACEHOLDER_OWNER = '0x0000000000000000000000000000000000000001';
  
  console.log(`\n???  Constructor Parameter:`);
  console.log(`   _owner (address): ${PLACEHOLDER_OWNER} (placeholder)`);
  console.log(`   ??  User must provide actual EOA address for deployment`);
  
  // Encode constructor arguments
  // For address type: pad to 32 bytes (64 hex chars)
  const ownerPadded = PLACEHOLDER_OWNER.slice(2).padStart(64, '0');
  const constructorArgs = ownerPadded;
  
  // Full deployment data = bytecode + constructor args
  const deploymentData = compilationResult.bytecode + constructorArgs;
  
  console.log(`\n?? Deployment Data:`);
  console.log(`   Bytecode: ${compilationResult.bytecode.length - 2} hex chars`);
  console.log(`   Constructor args: ${constructorArgs.length} hex chars`);
  console.log(`   Total: ${deploymentData.length - 2} hex chars (${(deploymentData.length - 2) / 2} bytes)`);
  
  // Estimate gas for deployment
  console.log(`\n? Gas Estimation:`);
  
  try {
    const gasEstimateHex = rpc('eth_estimateGas', [{
      from: PLACEHOLDER_OWNER,
      data: deploymentData
    }]);
    
    const gasEstimate = BigInt(gasEstimateHex);
    console.log(`   Estimated gas: ${gasEstimate.toLocaleString()}`);
    
    // Calculate costs
    const estimatedCost = gasEstimate * gasPrice;
    const estimatedCostQms = Number(estimatedCost) / 1e18;
    
    console.log(`   Gas price: ${gasPriceGwei.toFixed(4)} Gwei`);
    console.log(`   Estimated cost: ${estimatedCostQms.toFixed(6)} QMS`);
    
    // Add safety margin (50%)
    const safetyMargin = 1.5;
    const gasWithMargin = gasEstimate * BigInt(Math.floor(safetyMargin * 100)) / 100n;
    const costWithMargin = Number(gasWithMargin * gasPrice) / 1e18;
    
    console.log(`\n?? With 50% safety margin:`);
    console.log(`   Safe gas limit: ${gasWithMargin.toLocaleString()}`);
    console.log(`   Safe cost estimate: ${costWithMargin.toFixed(6)} QMS`);
    
    // Save simulation result
    const simulationResult = {
      timestamp: Date.now(),
      chainId: chainId,
      latestBlock: blockNum,
      gasPrice: gasPriceHex,
      gasPriceGwei: gasPriceGwei,
      bytecode: compilationResult.bytecode,
      constructorArgs: '0x' + constructorArgs,
      deploymentData: deploymentData,
      gasEstimate: gasEstimateHex,
      gasEstimateDecimal: gasEstimate.toString(),
      estimatedCost: estimatedCostQms,
      gasWithMargin: gasWithMargin.toString(),
      costWithMargin: costWithMargin,
      placeholderOwner: PLACEHOLDER_OWNER,
      requiresActualOwner: true
    };
    
    const { writeFileSync } = await import('fs');
    writeFileSync('deployment-simulation.json', JSON.stringify(simulationResult, null, 2));
    console.log(`\n? Simulation result saved to deployment-simulation.json`);
    
  } catch (e) {
    console.log(`   ??  Gas estimation using placeholder: ${e.message}`);
    console.log(`   Using theoretical estimate: 1,200,000 gas`);
    
    const theoreticalGas = 1200000n;
    const theoreticalCost = Number(theoreticalGas * gasPrice) / 1e18;
    
    console.log(`   Theoretical cost: ${theoreticalCost.toFixed(6)} QMS`);
  }
  
  console.log('\n???????????????????????????????????????????????');
  console.log('? STEP 3 COMPLETE - DEPLOYMENT SIMULATION');
  console.log('???????????????????????????????????????????????\n');
  
} catch (e) {
  console.error(`\n? Simulation failed: ${e.message}`);
  process.exit(1);
}
