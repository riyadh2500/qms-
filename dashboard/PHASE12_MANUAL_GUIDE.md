# Phase 12 Manual Testing Guide
## Hybrid Post-Quantum Smart Wallet - Production Readiness Validation

**Version**: 1.0.0  
**Date**: 2024  
**Prerequisites**: ~0.5 QMS testnet tokens, MetaMask configured for QMS Testnet  
**RPC**: https://rpc.testnet.qms.finance  
**Chain ID**: 19480

---

## Overview

This guide combines Phase 11 (security hardening) and Phase 12 (production features) manual testing scenarios. Complete these tests sequentially to validate the production-ready Hybrid Post-Quantum Smart Wallet.

**Estimated Time**: 60-90 minutes  
**Test Sections**: 8 modules, 25 scenarios

---

## Pre-Flight Checklist

### 1. Environment Setup
- [ ] QMS Testnet RPC configured in MetaMask
- [ ] Wallet funded with ~0.5 QMS tokens
- [ ] Browser DevTools console open (F12)
- [ ] Network tab monitoring RPC calls
- [ ] Dashboard running on localhost

### 2. Initial State Verification
```bash
# Start dashboard
cd c:\Users\AJmul\Desktop\q\dashboard
npm run dev
```

- [ ] Navigate to PQ Wallet tab
- [ ] Confirm "No smart account deployed" message
- [ ] Check console for any initialization errors

### 3. Test Data Preparation
Create a test tracking sheet with columns:
- Test ID
- Scenario
- Expected Result
- Actual Result
- Status (✅/❌)
- Notes

---

## Module 1: Key Generation & Backup

### Test 1.1: Generate ML-DSA-44 Key Pair
**Objective**: Validate quantum-resistant key generation

**Steps**:
1. Click "Generate New ML-DSA-44 Key Pair"
2. Wait for generation progress indicator
3. Observe key pair display

**Expected Results**:
- Generation completes in 1-3 seconds
- Public key: 1312 bytes displayed
- Private key: Hidden with "●●●●●●●●" masking
- Success message appears
- Console shows: `ML-DSA-44 key pair generated successfully`

**Security Checks**:
- [ ] Private key never visible in UI
- [ ] No secret key in localStorage (check DevTools → Application → Local Storage)
- [ ] No private key in network requests (check Network tab)

---

### Test 1.2: Create Encrypted Key Backup
**Objective**: Validate AES-GCM encrypted backup creation

**Steps**:
1. After generating key pair, click "Backup Keys"
2. Enter backup label: `Test-Backup-1`
3. Enter strong password: `TestPass123!@#Strong`
4. Confirm password
5. Click "Create Backup"

**Expected Results**:
- Backup file downloads as `pq-wallet-backup-[timestamp].json`
- File size: ~3-4 KB
- Success notification: "Key backup created successfully"
- Console shows encryption metadata (IV, salt, iterations)

**File Structure Validation**:
```json
{
  "version": "1.0.0",
  "timestamp": 1234567890,
  "label": "Test-Backup-1",
  "encryptedData": "...",
  "iv": "...",
  "salt": "...",
  "keyDerivation": {
    "algorithm": "PBKDF2",
    "iterations": 100000,
    "hash": "SHA-256"
  }
}
```

**Security Checks**:
- [ ] `encryptedData` is base64, not readable plaintext
- [ ] Password not stored anywhere
- [ ] Backup file contains no unencrypted key material

---

### Test 1.3: Key Recovery from Backup
**Objective**: Validate backup decryption and key restoration

**Steps**:
1. Clear current key pair (refresh page or click "Clear")
2. Click "Recover from Backup"
3. Upload the `pq-wallet-backup-[timestamp].json` file
4. Enter password: `TestPass123!@#Strong`
5. Click "Recover Keys"

**Expected Results**:
- Decryption completes in <1 second
- Recovered public key matches original (1312 bytes)
- Private key restored (verify by signing)
- Success message: "Keys recovered successfully"
- Original backup label displayed: `Test-Backup-1`

**Validation**:
- [ ] Public key hash matches pre-backup value
- [ ] Can proceed with deployment using recovered keys

---

### Test 1.4: Invalid Password Recovery Attempt
**Objective**: Validate backup security against wrong passwords

**Steps**:
1. Click "Recover from Backup"
2. Upload valid backup file
3. Enter wrong password: `WrongPassword123`
4. Click "Recover Keys"

**Expected Results**:
- Decryption fails
- Error message: "Invalid password or corrupted backup"
- No keys loaded
- No console exceptions (graceful error handling)

**Security Checks**:
- [ ] No timing attack vulnerability (consistent error timing)
- [ ] No partial key material leaked

---

### Test 1.5: Corrupted Backup Rejection
**Objective**: Validate backup integrity checks

**Steps**:
1. Create a copy of backup file
2. Edit `encryptedData` field (change a few characters)
3. Attempt recovery with correct password

**Expected Results**:
- Decryption fails
- Error: "Backup file corrupted or tampered"
- No keys loaded

**Additional Tests**:
- [ ] Missing `iv` field → Error caught
- [ ] Wrong `version` → Warning or rejection
- [ ] Invalid JSON structure → Parse error handled

---

## Module 2: Smart Account Deployment

### Test 2.1: First-Time Contract Deployment
**Objective**: Deploy PQSmartAccount to QMS Testnet

**Steps**:
1. With valid key pair loaded, click "Deploy Smart Account"
2. Review deployment parameters:
   - Owner: Your MetaMask address
   - PQ Public Key: First 32 bytes displayed
   - Initial Nonce: 0
3. Confirm MetaMask transaction
4. Wait for deployment (15-30 seconds)

**Expected Results**:
- MetaMask popup shows gas estimate (0.01-0.05 QMS)
- Deployment tx submitted
- Contract address displayed: `0x...` (42 characters)
- Success message with block number
- Contract state shown: `nonce: 0, owner: 0x...`

**Record**:
- Contract Address: `___________________________`
- Deployment Tx Hash: `___________________________`
- Gas Used: `___________________________`
- Block Number: `___________________________`

**On-Chain Verification**:
```javascript
// In browser console
const contractAddress = "0x..."; // Your deployed address
const provider = new ethers.JsonRpcProvider("https://rpc.testnet.qms.finance");
const code = await provider.getCode(contractAddress);
console.log("Contract bytecode length:", code.length); // Should be >100
```

---

### Test 2.2: Duplicate Deployment Prevention
**Objective**: Ensure only one contract per key pair

**Steps**:
1. With deployed contract, click "Deploy Smart Account" again

**Expected Results**:
- UI shows "Already Deployed" state
- Deploy button disabled or shows "Redeploy" warning
- Existing contract address displayed
- No new transaction created

---

### Test 2.3: Contract State Synchronization
**Objective**: Validate real-time state updates

**Steps**:
1. After deployment, observe contract state display
2. Refresh page
3. Check if state persists

**Expected Results**:
- Nonce: 0
- Owner address matches MetaMask
- PQ Public Key Hash displayed
- State loads from localStorage + RPC verification

**RPC Validation**:
```javascript
// Should match UI
const nonce = await contract.nonce();
const owner = await contract.owner();
const pqKeyHash = await contract.pqPublicKeyHash();
```

---

## Module 3: Transaction Simulation

### Test 3.1: Valid Transaction Simulation
**Objective**: Pre-flight validation before submission

**Steps**:
1. After deployment, click "Execute Operation"
2. Enter operation details:
   - Target: Contract address itself (`0x...`)
   - Value: `0`
   - Data: `0x` (empty)
3. Click "Simulate Transaction" (before signing)

**Expected Results**:
- Simulation runs locally (no tx submitted)
- Result display:
  ```
  ✅ Simulation Passed
  - Gas Estimate: ~100,000
  - Nonce Valid: 0
  - Deadline Valid: [timestamp]
  - Signature Size: 2420 bytes
  - Chain ID: 19480
  ```
- Console shows detailed simulation report

**Validation**:
- [ ] No RPC call to `eth_sendTransaction`
- [ ] Only `eth_call` or `eth_estimateGas` used

---

### Test 3.2: Invalid Nonce Detection
**Objective**: Catch replay attacks before submission

**Steps**:
1. Create transaction with current nonce (e.g., 0)
2. Manually increment contract nonce (execute any tx)
3. Try to simulate/submit the old transaction

**Expected Results**:
- Simulation fails
- Error: "Nonce mismatch - expected 1, got 0"
- Warning icon displayed
- Transaction blocked from submission

---

### Test 3.3: Expired Deadline Detection
**Objective**: Prevent stale transaction submission

**Steps**:
1. Create transaction with deadline = `now + 60 seconds`
2. Wait 61 seconds (or manually set deadline to past timestamp)
3. Attempt simulation

**Expected Results**:
- Simulation fails
- Error: "Transaction deadline expired"
- Current time vs. deadline shown
- Cannot proceed with submission

---

### Test 3.4: Gas Estimation Accuracy
**Objective**: Validate simulation gas estimates

**Steps**:
1. Simulate a transaction
2. Record gas estimate: `_______________`
3. Submit the transaction
4. Compare actual gas used vs. estimate

**Expected Results**:
- Actual gas within ±10% of estimate
- No out-of-gas errors
- Conservative buffer applied to estimate

---

## Module 4: Transaction Execution

### Test 4.1: First Transaction with ML-DSA Signature
**Objective**: Execute on-chain PQ-signed transaction

**Steps**:
1. Click "Execute Operation"
2. Configure:
   - Target: `0x0000000000000000000000000000000000000001` (burn address)
   - Value: `1000` (0.000000000001 QMS)
   - Data: `0x`
3. Run simulation (should pass)
4. Click "Sign with ML-DSA-44"
5. Review signature (2420 bytes)
6. Click "Submit Transaction"
7. Confirm MetaMask

**Expected Results**:
- Signature generation: ~100-500ms
- Transaction submitted
- Tx hash displayed
- Status: "Pending" → "Confirmed" (15-30 sec)
- Contract nonce increments: 0 → 1
- Event emitted: `OperationExecuted`

**Record**:
- Tx Hash: `___________________________`
- Gas Used: `___________________________`
- Signature Size: `2420 bytes` ✅
- New Nonce: `1` ✅

**On-Chain Verification**:
```javascript
const receipt = await provider.getTransactionReceipt(txHash);
console.log("Status:", receipt.status); // 1 = success
console.log("Logs:", receipt.logs); // Check OperationExecuted event
```

---

### Test 4.2: Sequential Transactions
**Objective**: Validate nonce auto-increment

**Steps**:
1. Execute transaction (nonce 1 → 2)
2. Immediately execute another (nonce 2 → 3)
3. Execute third transaction (nonce 3 → 4)

**Expected Results**:
- Each transaction uses correct sequential nonce
- No nonce conflicts
- All transactions confirm successfully
- UI shows current nonce after each tx

**Nonce Tracking**:
| Tx # | Expected Nonce | Actual Nonce | Status |
|------|----------------|--------------|--------|
| 1    | 1              |              |        |
| 2    | 2              |              |        |
| 3    | 3              |              |        |

---

### Test 4.3: Concurrent Transaction Prevention
**Objective**: Prevent double-spending via replay protection

**Steps**:
1. Create and sign transaction (don't submit yet)
2. Copy signature and parameters
3. Submit transaction
4. While pending, attempt to submit identical transaction

**Expected Results**:
- Second submission blocked
- UI shows: "Transaction with this nonce already pending"
- Replay protection layer prevents duplicate
- Only one transaction confirms on-chain

---

### Test 4.4: Post-Confirmation Replay Attempt
**Objective**: Validate used-nonce tracking

**Steps**:
1. Execute and confirm transaction (nonce N)
2. Attempt to resubmit same signed transaction

**Expected Results**:
- UI blocks submission: "Nonce already used"
- If bypassed and submitted, contract reverts with "Invalid nonce"
- No state change on-chain
- Gas wasted only if contract-level validation reached

---

## Module 5: Replay Protection System

### Test 5.1: Three-Layer Protection Validation
**Objective**: Test defense-in-depth replay protection

**Layers**:
1. **UI Layer**: Prevent submission of used/pending nonces
2. **Service Layer**: Track pending transactions in memory
3. **Contract Layer**: On-chain nonce validation

**Steps**:
1. Execute transaction with nonce 5
2. Test UI blocking (try resubmit via UI)
3. Test service layer (try via console direct call)
4. Test contract layer (try via ethers.js direct call)

**Expected Results**:
- Layer 1: UI button disabled for used nonces
- Layer 2: Service throws error before RPC call
- Layer 3: Contract reverts with "Invalid nonce"

**Validation Console Commands**:
```javascript
// Layer 2 bypass attempt
import { pqTransactionService } from './lib/pqTransactionService';
const usedNonce = 5n;
const result = await pqTransactionService.checkReplayProtection(
  { nonce: usedNonce, ... },
  history,
  contractState
);
console.log(result.isProtected); // Should be true
console.log(result.reason); // "Nonce already used"
```

---

### Test 5.2: Pending Transaction Tracking
**Objective**: Validate in-flight transaction management

**Steps**:
1. Submit transaction (nonce 10) - don't wait for confirmation
2. Immediately check pending transactions list
3. Try to submit another tx with nonce 10
4. Wait for confirmation
5. Check pending list clears

**Expected Results**:
- Pending list shows tx while unconfirmed
- Second submission blocked: "Nonce 10 pending"
- After confirmation, pending list clears
- Next available nonce: 11

---

### Test 5.3: Transaction History Persistence
**Objective**: Validate cross-session history tracking

**Steps**:
1. Execute 3 transactions
2. Refresh browser page
3. Check transaction history

**Expected Results**:
- All 3 transactions visible
- Tx hashes, nonces, timestamps preserved
- Status correctly reflects confirmed state
- History stored in localStorage (check DevTools)

**localStorage Verification**:
```javascript
const history = JSON.parse(localStorage.getItem('pq-tx-history'));
console.log(history.length); // Should be 3
console.log(history[0].nonce); // First tx nonce
```

---

## Module 6: Transaction History Analytics

### Test 6.1: History Dashboard
**Objective**: Validate analytics and insights

**Steps**:
1. After executing 5+ transactions, click "View Analytics"
2. Review dashboard

**Expected Metrics**:
- Total transactions: 5+
- Success rate: ~100% (or actual rate)
- Average gas used: ~100k-200k
- Total gas spent: Sum of all tx gas
- Date range: First tx to latest tx
- Nonce range: 0 to current-1

---

### Test 6.2: Failed Transaction Tracking
**Objective**: Validate error analytics

**Steps**:
1. Create intentionally failing transaction:
   - Target: Invalid address
   - Or: Insufficient gas limit
2. Submit and let it fail
3. Check history

**Expected Results**:
- Failed tx appears in history with status: "Failed"
- Error reason captured
- Gas still deducted (actual on-chain behavior)
- Success rate percentage updates

---

### Test 6.3: History Export
**Objective**: Validate data portability

**Steps**:
1. Click "Export History" button
2. Download CSV/JSON file

**Expected File Content**:
```csv
Timestamp,Nonce,TxHash,Status,GasUsed,Value
2024-01-15T10:30:00Z,0,0xabc...,Confirmed,105000,0
2024-01-15T10:31:00Z,1,0xdef...,Confirmed,98000,1000
...
```

**Validation**:
- [ ] All transactions present
- [ ] Data accurate vs. on-chain
- [ ] File format valid (opens in Excel/JSON viewer)

---

### Test 6.4: History Filtering
**Objective**: Validate search and filter functionality

**Steps**:
1. With 10+ transactions, use filters:
   - Status: "Confirmed" only
   - Date range: Last 24 hours
   - Nonce range: 5-10
2. Apply each filter separately

**Expected Results**:
- Filter logic correctly applied
- Result count updates
- UI shows filtered subset
- "Clear filters" restores full view

---

## Module 7: Key Rotation (Advanced)

### Test 7.1: PQ Key Rotation
**Objective**: Update quantum-resistant key while preserving account

**Steps**:
1. With deployed contract, click "Rotate PQ Key"
2. Generate new ML-DSA-44 key pair
3. Create rotation transaction
4. Submit with current key signature

**Expected Results**:
- New public key hash stored on-chain
- Old signatures no longer valid
- New signatures verified successfully
- Contract address unchanged
- Transaction history preserved

**Security Note**: This requires contract function `updatePQPublicKeyHash(bytes32 newHash, bytes signature)` - verify it exists in your contract.

---

### Test 7.2: Post-Rotation Transaction
**Objective**: Validate new key functionality

**Steps**:
1. After key rotation, execute standard transaction
2. Sign with NEW key pair

**Expected Results**:
- Signature verifies on-chain
- Transaction executes successfully
- No revert errors
- Nonce continues incrementing

---

### Test 7.3: Old Key Rejection
**Objective**: Confirm rotated key invalidation

**Steps**:
1. After rotation, attempt transaction with OLD key signature

**Expected Results**:
- Contract reverts: "Invalid PQ signature"
- Transaction fails
- Nonce unchanged
- UI shows error: "Signature verification failed"

---

## Module 8: Edge Cases & Security

### Test 8.1: Maximum Deadline Value
**Objective**: Validate timestamp bounds

**Steps**:
1. Create transaction with deadline: `type(uint256).max`
2. Submit

**Expected Results**:
- If contract allows: Transaction succeeds
- If contract restricts: Reverts with "Deadline too far in future"
- Document behavior for user guidance

---

### Test 8.2: Zero-Value Transaction
**Objective**: Validate edge case handling

**Steps**:
1. Execute operation with value: `0`
2. Target: Burn address
3. Data: `0x`

**Expected Results**:
- Transaction succeeds
- Gas still consumed
- Nonce increments
- Event emitted

---

### Test 8.3: Large Data Payload
**Objective**: Validate signature over large calldata

**Steps**:
1. Create transaction with data: `0x` + "a".repeat(10000) (5KB data)
2. Sign and submit

**Expected Results**:
- ML-DSA signature succeeds (signs hash, not full data)
- Transaction submits
- Gas cost higher (~300k-500k)
- No signature size issues (always 2420 bytes)

---

### Test 8.4: Network Interruption Recovery
**Objective**: Validate resilience to connectivity issues

**Steps**:
1. Submit transaction
2. Immediately disable network (Airplane mode or DevTools offline)
3. Wait 10 seconds
4. Re-enable network

**Expected Results**:
- UI shows "Network error" or "Pending" state
- After reconnection, status updates correctly
- If tx confirmed: Shows confirmed status
- If tx dropped: Shows failed/dropped
- No duplicate submission

---

### Test 8.5: Contract Self-Destruct Recovery
**Objective**: Document behavior if contract destroyed (rare)

**Steps**:
1. If contract has `selfdestruct` function (or via ownership):
   - Deploy new contract
   - Call selfdestruct
2. Attempt transaction on destroyed contract

**Expected Results**:
- RPC returns error: "Contract not found"
- UI shows error state
- User guided to redeploy
- Private key still secure (can redeploy)

**Note**: Most modern contracts don't have selfdestruct. This is a theoretical edge case.

---

## Module 9: Performance Benchmarking

### Benchmark 9.1: Key Generation Performance
**Objective**: Measure ML-DSA-44 key generation speed

**Procedure**:
```javascript
const iterations = 10;
const times = [];
for (let i = 0; i < iterations; i++) {
  const start = performance.now();
  const keyPair = await mldsaService.generateKeyPair();
  const end = performance.now();
  times.push(end - start);
}
const avg = times.reduce((a, b) => a + b) / times.length;
console.log(`Average: ${avg.toFixed(2)}ms`);
console.log(`Min: ${Math.min(...times).toFixed(2)}ms`);
console.log(`Max: ${Math.max(...times).toFixed(2)}ms`);
```

**Expected Range**: 100-500ms per generation

---

### Benchmark 9.2: Signature Generation Performance
**Objective**: Measure signing speed

**Procedure**:
```javascript
const message = new TextEncoder().encode("Test operation");
const iterations = 20;
const times = [];
for (let i = 0; i < iterations; i++) {
  const start = performance.now();
  const signature = await mldsaService.sign(keyPair.secretKey, message);
  const end = performance.now();
  times.push(end - start);
}
const avg = times.reduce((a, b) => a + b) / times.length;
console.log(`Average signature time: ${avg.toFixed(2)}ms`);
```

**Expected Range**: 50-300ms per signature

---

### Benchmark 9.3: Backup Encryption Performance
**Objective**: Measure AES-GCM + PBKDF2 encryption speed

**Procedure**:
```javascript
const password = "TestPassword123!";
const start = performance.now();
const backup = await pqKeyManagement.createKeyBackup(keyPair, password, "Bench");
const end = performance.now();
console.log(`Backup creation time: ${(end - start).toFixed(2)}ms`);
```

**Expected Range**: 500-2000ms (PBKDF2 100k iterations intentionally slow)

---

### Benchmark 9.4: Transaction Simulation Performance
**Objective**: Measure pre-flight check speed

**Procedure**:
```javascript
const operation = { target: "0x...", value: 0n, data: "0x", nonce: 5n, deadline: Date.now() + 60000 };
const start = performance.now();
const sim = await pqTransactionService.simulateTransaction(operation, contractState, 19480);
const end = performance.now();
console.log(`Simulation time: ${(end - start).toFixed(2)}ms`);
```

**Expected Range**: 50-200ms (mostly RPC latency)

---

## Module 10: Documentation Validation

### Test 10.1: Error Message Clarity
**Objective**: Ensure user-friendly error handling

**Review Checklist**:
- [ ] All errors have human-readable messages
- [ ] Technical errors include actionable guidance
- [ ] No raw exception stack traces shown to users
- [ ] Errors logged to console for debugging

**Example Good Error**:
> ❌ Transaction failed: Insufficient balance (need 0.05 QMS, have 0.02 QMS). Please add funds and try again.

**Example Bad Error**:
> ❌ Error: execution reverted

---

### Test 10.2: UI/UX Consistency
**Objective**: Validate interface polish

**Checklist**:
- [ ] Loading spinners during async operations
- [ ] Success/error notifications appear and auto-dismiss
- [ ] Button states (disabled/enabled) reflect system state
- [ ] Tooltips on complex fields
- [ ] Responsive design (test at 1920px, 1366px, mobile)

---

### Test 10.3: Console Logging Audit
**Objective**: Validate debug information availability

**Review Console Output**:
- [ ] Key generation logged (without secret key)
- [ ] Deployment tx hash logged
- [ ] Signature verification results logged
- [ ] RPC errors clearly displayed
- [ ] No excessive logging (< 10 lines per operation)

---

## Post-Testing Checklist

### Data Collection
- [ ] All test results recorded in tracking sheet
- [ ] Contract address saved
- [ ] Transaction hashes documented
- [ ] Gas costs recorded
- [ ] Performance benchmarks captured
- [ ] Screenshots of key states saved

### Cleanup
- [ ] Test backups deleted (if containing real keys)
- [ ] Test transactions exported to CSV
- [ ] Contract address saved to config
- [ ] Testing notes compiled

### Reporting
- [ ] Create PHASE12_MANUAL_RESULTS.md with findings
- [ ] Update PHASE12_REPORT.md with live data
- [ ] Log any bugs found in GitHub Issues
- [ ] Document performance vs. expected ranges
- [ ] Note any unexpected behavior

---

## Success Criteria

**Phase 12 is validated when**:
✅ All 25 manual test scenarios pass  
✅ Zero high-severity bugs found  
✅ Performance within expected ranges  
✅ Security properties verified  
✅ User experience smooth and intuitive  
✅ Documentation accurate  

---

## Appendix A: Troubleshooting

### Issue: MetaMask Not Prompting
**Solution**:
1. Check MetaMask is unlocked
2. Verify correct network selected (QMS Testnet)
3. Clear pending transactions in MetaMask
4. Refresh page and retry

### Issue: Transaction Stuck Pending
**Solution**:
1. Wait 60 seconds (QMS Testnet block time)
2. Check block explorer: https://explorer.testnet.qms.finance (if exists)
3. Query RPC directly:
```javascript
const receipt = await provider.getTransactionReceipt(txHash);
```
4. If truly stuck, increment nonce and submit new tx

### Issue: "Invalid Signature" Error
**Solution**:
1. Verify public key hash matches contract storage
2. Check nonce is correct
3. Confirm deadline not expired
4. Regenerate signature with fresh data
5. If persists, check contract `verifyMLDSA` function logs

### Issue: Backup Recovery Fails with Correct Password
**Solution**:
1. Check backup file not corrupted (validate JSON)
2. Verify file downloaded completely (size ~3-4KB)
3. Try re-creating backup with same password
4. Check browser crypto.subtle API support

### Issue: Simulation Passes but Transaction Reverts
**Solution**:
1. Check if contract state changed between simulation and submission
2. Verify gas limit not set too low
3. Check if another tx with same nonce confirmed first
4. Review revert reason in transaction receipt

---

## Appendix B: RPC Commands Reference

### Check Contract Deployment
```javascript
const provider = new ethers.JsonRpcProvider("https://rpc.testnet.qms.finance");
const code = await provider.getCode("0xYourContractAddress");
console.log(code !== "0x" ? "Deployed" : "Not deployed");
```

### Read Contract State
```javascript
const abi = ["function nonce() view returns (uint256)", "function owner() view returns (address)"];
const contract = new ethers.Contract("0xYourContractAddress", abi, provider);
const nonce = await contract.nonce();
const owner = await contract.owner();
console.log({ nonce: nonce.toString(), owner });
```

### Monitor Pending Transactions
```javascript
provider.on("pending", (txHash) => {
  console.log("Pending tx:", txHash);
});
```

### Get Transaction Receipt
```javascript
const receipt = await provider.getTransactionReceipt("0xYourTxHash");
console.log("Status:", receipt.status === 1 ? "Success" : "Failed");
console.log("Gas used:", receipt.gasUsed.toString());
console.log("Logs:", receipt.logs);
```

---

## Appendix C: Test Data Templates

### Sample Operation 1: Simple Transfer
```json
{
  "target": "0x0000000000000000000000000000000000000001",
  "value": "1000",
  "data": "0x",
  "nonce": "0",
  "deadline": 1700000000000
}
```

### Sample Operation 2: Contract Interaction
```json
{
  "target": "0xYourContractAddress",
  "value": "0",
  "data": "0x06fdde03",
  "nonce": "1",
  "deadline": 1700000060000
}
```

### Sample Operation 3: Batch Call (if supported)
```json
{
  "target": "0xMulticallAddress",
  "value": "0",
  "data": "0x...",
  "nonce": "2",
  "deadline": 1700000120000
}
```

---

## Appendix D: Security Audit Checklist

### Cryptographic Security
- [ ] ML-DSA-44 keys generated using secure randomness (crypto.getRandomValues)
- [ ] No secret keys stored in localStorage
- [ ] No secret keys transmitted over network
- [ ] AES-GCM encryption uses unique IVs (never reused)
- [ ] PBKDF2 iterations ≥ 100,000
- [ ] All signatures 2420 bytes (no truncation)

### Smart Contract Security
- [ ] Only owner can execute operations
- [ ] Nonce strictly incrementing (no gaps or reuse)
- [ ] Deadlines enforced on-chain
- [ ] Public key hash immutable or rotation access-controlled
- [ ] No reentrancy vulnerabilities
- [ ] No integer overflow/underflow (Solidity 0.8+)

### Application Security
- [ ] Input validation on all user inputs
- [ ] Sanitized display of addresses (no XSS)
- [ ] Rate limiting on key generation (prevent DoS)
- [ ] Secure password handling (never logged)
- [ ] HTTPS enforced for RPC calls
- [ ] CSP headers configured (if deployed)

### Operational Security
- [ ] Private keys never accessible to code outside core services
- [ ] Backup files encrypted before download
- [ ] Transaction history sanitized of sensitive metadata
- [ ] Error messages don't leak secret key info
- [ ] Audit logs generated for key operations

---

## Appendix E: Performance Baselines

| Operation | Expected Time | Max Acceptable |
|-----------|---------------|----------------|
| Key Generation | 100-500ms | 1000ms |
| Signature Generation | 50-300ms | 500ms |
| Signature Verification | 100-500ms | 1000ms |
| Backup Encryption | 500-2000ms | 3000ms |
| Backup Decryption | 500-2000ms | 3000ms |
| Transaction Simulation | 50-200ms | 500ms |
| Contract Deployment | 15-30s | 60s |
| Transaction Confirmation | 15-30s | 60s |

---

## Contact & Support

**Issues Found?**
1. Document exact steps to reproduce
2. Include console logs and error messages
3. Note browser/OS version
4. Create GitHub issue with label `phase-12-manual-testing`

**Questions?**
- Refer to `PHASE12_REPORT.md` for technical details
- Check `lib/pqKeyManagement.ts` and `lib/pqTransactionService.ts` for implementation
- Review Phase 10 & 11 reports for background

---

**Manual Testing Guide Version**: 1.0.0  
**Last Updated**: Phase 12 Completion  
**Next Review**: After manual testing results compiled
