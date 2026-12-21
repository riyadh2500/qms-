# Phase 12.2 — Deployment Plan
## PQSmartAccount QMS Testnet 2 Deployment Procedure

**Date:** 2025-01-15  
**Target:** QMS Testnet 2 (Chain ID: 19480)  
**Contract:** PQSmartAccount (Hybrid PQ Smart Account)  
**Status:** ⛔ **ON HOLD — RPC UNREACHABLE**

---

## Executive Summary

Comprehensive step-by-step deployment plan for PQSmartAccount contract to QMS Testnet 2. Includes pre-deployment checks, deployment execution, verification, and post-deployment validation.

**Current Blocker:** ⛔ RPC endpoints unreachable. Plan is **ready to execute** once network connectivity is restored.

---

## Prerequisites

### Must Be Complete Before Deployment

- ✅ Code implementation ready (Phase 12 complete)
- ✅ Security audit passed (Phase 12.1 + 12.2)
- ✅ TypeScript compilation successful (0 errors)
- ✅ Production build successful
- ✅ Manual testing guide prepared
- ⛔ **RPC connectivity** (PRIMARY BLOCKER)
- ⚠️ **Wallet has ≥0.5 QMS balance** (cannot verify until RPC up)
- ⚠️ **MetaMask connected to QMS Testnet** (requires RPC)

---

## Phase 1: Pre-Deployment Validation

### Step 1.1: Verify Network Status

**Command:**
```bash
node testnet-preflight-check.mjs
```

**Expected Output:**
```
✅ Primary RPC connected: https://rpc.testnet.qms.finance
✅ Chain ID verified: 19480 (QMS Testnet)
✅ Latest block: [NUMBER]
✅ Block is recent ([TIME] minutes ago)
✅ Gas price: [PRICE] Gwei
```

**Current Output:**
```
❌ RPC connectivity failed: fetch failed
```

**Action:** ⛔ **WAIT** until RPC endpoints are restored.

**Validation Checklist:**
- [ ] Primary RPC online
- [ ] Chain ID = 19480
- [ ] Latest block < 5 minutes old
- [ ] Gas price < 100 Gwei
- [ ] Network stable (3 consecutive blocks fetched)

### Step 1.2: Verify Wallet Status

**Prerequisites:**
- MetaMask installed
- Wallet imported/created
- QMS Testnet network added to MetaMask

**MetaMask Network Configuration:**
```
Network Name: QMS Testnet
RPC URL: https://rpc.testnet.qms.finance
Chain ID: 19480
Currency Symbol: QMS
Block Explorer: [TBD if available]
```

**Validation Checklist:**
- [ ] MetaMask unlocked
- [ ] QMS Testnet network active
- [ ] Wallet address displayed
- [ ] Balance ≥0.5 QMS

**If Balance = 0:**
1. Locate QMS Testnet faucet
2. Submit wallet address
3. Wait for faucet transaction
4. Verify balance updated

### Step 1.3: Review Contract Source

**Location:** `lib/pqWalletService.ts` → `PQ_ACCOUNT_SOURCE`

**Checklist:**
- [ ] Source code matches security-audited version
- [ ] No modifications since Phase 12.2 security review
- [ ] Comments accurately describe hybrid model
- [ ] Constructor parameter: `address _owner`

**Source Hash (for audit trail):**
```bash
# Run after RPC restored
node -e "
const src = require('./lib/pqWalletService').PQ_ACCOUNT_SOURCE;
const crypto = require('crypto');
console.log('SHA-256:', crypto.createHash('sha256').update(src).digest('hex'));
"
```

**Expected:** `[HASH_TBD]` (record for deployment log)

### Step 1.4: Estimate Deployment Cost

**Theoretical Estimates (pending live RPC):**
- Gas limit: 1,200,000 (with 20% buffer = 1,440,000)
- Gas price: TBD (fetch from RPC)
- Estimated cost: TBD QMS

**Command (once RPC up):**
```bash
node -e "
const { estimateGas } = require('./lib/contractService');
// Estimate deployment gas
// (requires browser environment, run via test script)
"
```

**Safety Check:**
- Wallet balance > estimated cost + 0.1 QMS buffer

---

## Phase 2: Deployment Execution

### Step 2.1: Open Dashboard

**Command:**
```bash
npm run dev
```

**Expected:** Dashboard running on http://localhost:3000

**Navigate to:** PQ Wallet tab

**Verification:**
- [ ] Dashboard loads without errors
- [ ] MetaMask connection prompt appears
- [ ] Wallet address displayed after connection

### Step 2.2: Connect MetaMask

**UI Action:** Click "Connect Wallet" button

**MetaMask Flow:**
1. MetaMask popup appears
2. Select QMS Testnet account
3. Click "Connect"
4. Dashboard shows connected address

**Verification:**
- [ ] Address matches MetaMask
- [ ] Network shows "QMS Testnet (19480)"
- [ ] Balance displayed

### Step 2.3: Generate ML-DSA-44 Key Pair

**UI Action:** Click "Generate New ML-DSA-44 Key Pair"

**Expected Behavior:**
1. Progress indicator appears
2. Key generation completes in 1-5 seconds
3. Public key displayed (1312 bytes, truncated in UI)
4. Private key hidden (●●●●●●●●)
5. Public key hash computed and displayed

**Verification:**
- [ ] Public key size = 1312 bytes
- [ ] Public key hash is 0x-prefixed 32-byte hex
- [ ] No errors in browser console
- [ ] Private key NEVER displayed in full

**Security Check:**
- Open browser DevTools → Application → Local Storage
- Verify: NO `secretKey` or `privateKey` fields stored

### Step 2.4: Review Deployment Parameters

**Before Clicking Deploy:**

**Contract Details:**
- Name: PQSmartAccount
- Constructor: `address _owner`
- Owner: [Your MetaMask address]
- Initial nonce: 0
- Chain ID: 19480 (immutable)
- ML-DSA key: [Public key hash — not yet registered]

**Verification:**
- [ ] Owner address matches your MetaMask
- [ ] Chain ID = 19480
- [ ] No pre-existing deployment for this key

### Step 2.5: Compile Contract

**UI Action:** Dashboard automatically compiles on "Deploy" click

**Expected:**
1. Solidity compiler loads (browser-based)
2. Compilation completes in ~5 seconds
3. Bytecode generated
4. ABI extracted

**Verification:**
- [ ] No compilation errors
- [ ] Bytecode size ~3,000-3,500 bytes
- [ ] ABI has 29 elements

**Record for Audit:**
```
Compiler Version: 0.8.26
Optimizer: Enabled (200 runs)
Bytecode Size: [SIZE] bytes
Bytecode Hash: [HASH]
```

### Step 2.6: Initiate Deployment

**UI Action:** Click "Deploy Smart Account"

**Expected MetaMask Flow:**
1. MetaMask popup appears
2. Transaction details displayed:
   - Type: Contract Deployment
   - From: [Your address]
   - Gas Limit: ~1,440,000
   - Gas Price: [Current price]
   - Estimated Cost: [QMS amount]
3. Contract bytecode visible (truncated)

**⚠️ CRITICAL REVIEW BEFORE CONFIRMING:**
- [ ] Network = QMS Testnet (19480)
- [ ] Gas price reasonable (< 100 Gwei)
- [ ] Estimated cost < wallet balance
- [ ] NO MAINNET WARNING

### Step 2.7: Confirm Deployment Transaction

**MetaMask Action:** Click "Confirm"

**Expected Behavior:**
1. Transaction submitted to network
2. Dashboard shows "Pending Deployment..." status
3. Transaction hash displayed immediately
4. Waiting for confirmation (~15-30 seconds)

**Record Immediately:**
```
Deployment TX Hash: [HASH]
Timestamp: [TIMESTAMP]
Gas Price: [PRICE] Gwei
```

**⚠️ DO NOT CLOSE BROWSER** during confirmation wait.

### Step 2.8: Wait for Confirmation

**Expected Timeline:**
- QMS Testnet block time: ~2-5 seconds
- Confirmation time: 1 block (~15-30 seconds including network propagation)

**UI Indicators:**
- Progress spinner active
- "Waiting for confirmation..." message
- Transaction hash clickable (links to block explorer if available)

**Troubleshooting:**
- If > 60 seconds: Check MetaMask activity tab
- If transaction dropped: Re-submit with higher gas
- If network error: Check RPC connectivity

### Step 2.9: Deployment Success

**Expected UI:**
```
✅ Smart Account Deployed Successfully!
Contract Address: 0x[ADDRESS]
Transaction Hash: 0x[HASH]
Gas Used: [AMOUNT]
Block Number: [NUMBER]
```

**Record for Audit:**
```
Contract Address: 0x[ADDRESS]
Deployment TX: 0x[HASH]
Block Number: [NUMBER]
Gas Used: [AMOUNT]
Actual Cost: [QMS]
Deployer: [YOUR_ADDRESS]
Timestamp: [ISO_8601]
```

**Verification:**
- [ ] Contract address is 42 characters (0x + 40 hex)
- [ ] Transaction hash is 66 characters (0x + 64 hex)
- [ ] Dashboard shows contract address
- [ ] No error messages

---

## Phase 3: Post-Deployment Verification

### Step 3.1: Verify Contract Bytecode

**Method 1: RPC Call**
```javascript
// In browser console
const provider = new ethers.JsonRpcProvider("https://rpc.testnet.qms.finance");
const code = await provider.getCode("0x[CONTRACT_ADDRESS]");
console.log("Bytecode deployed:", code.length > 2 ? "YES" : "NO");
console.log("Size:", (code.length - 2) / 2, "bytes");
```

**Expected:**
- Bytecode exists (not "0x")
- Size: 2,500-3,000 bytes

**Verification:**
- [ ] Contract bytecode deployed
- [ ] Size matches expected range

### Step 3.2: Verify Contract State

**Read Contract Variables:**
```javascript
const abi = PQ_ACCOUNT_ABI;  // From lib/pqWalletService.ts
const contract = new ethers.Contract("0x[ADDRESS]", abi, provider);

const owner = await contract.owner();
const pubKeyHash = await contract.mlDsa44PubKeyHash();
const nonce = await contract.nonce();
const chainId = await contract.chainId();

console.log({
  owner,          // Should match your MetaMask address
  pubKeyHash,     // Should be 0x000...000 (not registered yet)
  nonce,          // Should be 0
  chainId,        // Should be 19480
});
```

**Verification:**
- [ ] owner = your MetaMask address
- [ ] pubKeyHash = `0x0000000000000000000000000000000000000000000000000000000000000000`
- [ ] nonce = 0
- [ ] chainId = 19480

### Step 3.3: Save Contract to Library

**UI Action:** Dashboard automatically saves to localStorage

**Verify:**
```javascript
// Browser console
const lib = JSON.parse(localStorage.getItem('qms_contract_library'));
console.log(lib);
```

**Expected:**
```json
[
  {
    "id": "qms_[TIMESTAMP]_[RANDOM]",
    "name": "PQSmartAccount",
    "address": "0x[ADDRESS]",
    "chainId": 19480,
    "abi": [...],
    "txHash": "0x[HASH]",
    "deployedAt": [TIMESTAMP],
    "notes": "Hybrid PQ Smart Account"
  }
]
```

### Step 3.4: Update Documentation

**Files to Update:**
- PHASE12_2_DEPLOYMENT_PLAN.md (this file — add actual values)
- PHASE12_2_PREFLIGHT_REPORT.md (update with live data)
- PHASE12_MANUAL_GUIDE.md (insert contract address)

**Deployment Record Template:**
```markdown
## Deployment Record

**Date:** [ISO 8601]
**Deployer:** [ADDRESS]
**Contract Address:** [ADDRESS]
**Transaction Hash:** [HASH]
**Block Number:** [NUMBER]
**Gas Used:** [AMOUNT]
**Cost:** [QMS]
**Network:** QMS Testnet (19480)

**Compiler:**
- Version: 0.8.26
- Optimizer: Enabled (200 runs)
- Bytecode Hash: [HASH]
```

---

## Phase 4: Public Key Registration

### Step 4.1: Register ML-DSA Public Key

**UI Action:** Click "Register Public Key" button

**Expected:**
1. UI computes `keccak256(publicKey)` = public key hash
2. Transaction prepared: `registerPublicKey(bytes32 pubKeyHash)`
3. MetaMask popup appears

**MetaMask Review:**
- Function: registerPublicKey
- Argument: 0x[32_BYTE_HASH]
- Gas: ~30,000-50,000
- Cost: ~0.003-0.005 QMS

**Verification Before Confirm:**
- [ ] Function name = registerPublicKey
- [ ] Single bytes32 argument displayed
- [ ] Gas price reasonable

**Action:** Click "Confirm" in MetaMask

### Step 4.2: Wait for Registration Confirmation

**Expected:**
- Transaction hash appears
- Confirmation in ~15-30 seconds
- UI shows "Public Key Registered" status

**Record:**
```
Registration TX: 0x[HASH]
Block Number: [NUMBER]
Gas Used: [AMOUNT]
Public Key Hash: 0x[HASH]
```

### Step 4.3: Verify Registration On-Chain

**Read Contract:**
```javascript
const pubKeyHash = await contract.mlDsa44PubKeyHash();
console.log("Registered:", pubKeyHash !== "0x0000000000000000000000000000000000000000000000000000000000000000");
console.log("Hash:", pubKeyHash);
```

**Verification:**
- [ ] pubKeyHash is non-zero
- [ ] Matches local computation of keccak256(publicKey)

### Step 4.4: Check Event Logs

**Query Events:**
```javascript
const filter = contract.filters.PublicKeyRegistered();
const events = await contract.queryFilter(filter);
console.log("Registration Events:", events);
```

**Expected:**
```json
{
  "event": "PublicKeyRegistered",
  "args": {
    "pubKeyHash": "0x[HASH]",
    "at": [TIMESTAMP]
  },
  "transactionHash": "0x[HASH]",
  "blockNumber": [NUMBER]
}
```

**Verification:**
- [ ] Event emitted with correct pubKeyHash
- [ ] Timestamp reasonable

---

## Phase 5: First Transaction Execution

### Step 5.1: Prepare Test Operation

**UI Configuration:**
- Target: `0x0000000000000000000000000000000000000001` (burn address)
- Value: `1000` (0.000000000001 QMS)
- Data: `0x` (empty calldata)
- Deadline: `now + 300 seconds` (5 minutes)

**Verification:**
- [ ] Target is valid address
- [ ] Value is small test amount
- [ ] Deadline is in future

### Step 5.2: Simulate Transaction (Optional)

**UI Action:** Click "Simulate Transaction"

**Expected Results:**
```
✅ Simulation Passed
- Gas Estimate: ~120,000
- Nonce Valid: 0
- Deadline Valid: [TIME_REMAINING]
- Signature Size: Will be 2420 bytes
- Chain ID: 19480
```

**Verification:**
- [ ] No simulation errors
- [ ] Nonce = 0 (first operation)
- [ ] Deadline in future

### Step 5.3: Sign Operation with ML-DSA

**UI Action:** Click "Sign with ML-DSA-44"

**Expected:**
1. Browser computes operation hash
2. ML-DSA signing (~100-500ms)
3. Signature displayed: 2420 bytes

**Record:**
```
Operation Hash: 0x[HASH]
Signature: 0x[2420_BYTES]
Signature Hash: 0x[KECCAK256_OF_SIG]
```

**Verification:**
- [ ] Signature size = 2420 bytes
- [ ] No errors during signing
- [ ] Operation hash displayed

### Step 5.4: Submit Transaction

**UI Action:** Click "Submit Transaction"

**MetaMask Review:**
- Function: execute
- Arguments:
  - _nonce: 0
  - _deadline: [TIMESTAMP]
  - _target: 0x0000000000000000000000000000000000000001
  - _calldata: 0x
  - _mlDsaSig: 0x[2420_BYTES]
- Gas: ~120,000-150,000
- Cost: ~0.012-0.015 QMS

**⚠️ CRITICAL REVIEW:**
- [ ] Nonce = 0 (correct for first tx)
- [ ] Deadline is future timestamp
- [ ] Target matches intended
- [ ] Signature size = 2420 bytes

**Action:** Click "Confirm" in MetaMask

### Step 5.5: Wait for Execution Confirmation

**Expected:**
- Transaction hash appears
- Confirmation in ~15-30 seconds
- UI updates: Nonce 0 → 1

**Record:**
```
Execution TX: 0x[HASH]
Block Number: [NUMBER]
Gas Used: [AMOUNT]
Operation Success: true/false
New Nonce: 1
```

### Step 5.6: Verify Execution Event

**Query Events:**
```javascript
const filter = contract.filters.OperationExecuted();
const events = await contract.queryFilter(filter);
const latestEvent = events[events.length - 1];
console.log("Execution Event:", latestEvent.args);
```

**Expected:**
```json
{
  "nonce": 0,
  "target": "0x0000000000000000000000000000000000000001",
  "success": true,
  "sigHash": "0x[KECCAK256_OF_ML_DSA_SIG]",
  "at": [TIMESTAMP]
}
```

**Verification:**
- [ ] Event emitted
- [ ] nonce = 0 (correct)
- [ ] success = true
- [ ] sigHash matches local computation

### Step 5.7: Verify Nonce Increment

**Read Contract:**
```javascript
const newNonce = await contract.nonce();
console.log("Nonce after execution:", newNonce.toString());
```

**Expected:** `1`

**Verification:**
- [ ] Nonce incremented from 0 to 1
- [ ] UI shows updated nonce

---

## Phase 6: Extended Testing

### Step 6.1: Execute Manual Test Scenarios

**Guide:** Follow PHASE12_MANUAL_GUIDE.md

**Key Scenarios:**
1. Sequential transactions (nonce 1, 2, 3...)
2. Replay protection test (try duplicate nonce)
3. Expired deadline test
4. Key backup and recovery
5. Transaction simulation validation

**Record:** Create PHASE12_2_TESTING_LOG.md with results

### Step 6.2: Monitor Gas Costs

**Track for Each Transaction:**
- Gas estimated (simulation)
- Gas actually used (receipt)
- Accuracy: |(estimated - actual)| / actual

**Expected Accuracy:** ±10%

**Create Gas Cost Table:**
| Operation | Estimated | Actual | Difference | Status |
|-----------|-----------|--------|------------|--------|
| Deployment | [EST] | [ACTUAL] | [DIFF] | ✅/❌ |
| Registration | [EST] | [ACTUAL] | [DIFF] | ✅/❌ |
| Execute #1 | [EST] | [ACTUAL] | [DIFF] | ✅/❌ |
| Execute #2 | [EST] | [ACTUAL] | [DIFF] | ✅/❌ |

### Step 6.3: Verify Transaction History

**UI:** Check transaction history panel

**Expected:**
- All transactions listed chronologically
- Transaction hashes correct
- Success/failure status accurate
- Gas costs displayed

**Export History:**
- Click "Export History" button
- Download CSV
- Verify data accuracy

---

## Phase 7: Rollback Procedures

### Scenario 1: Deployment Fails

**Symptoms:**
- MetaMask transaction reverts
- Error message displayed
- No contract address returned

**Diagnosis:**
1. Check error message in MetaMask
2. Common causes:
   - Out of gas (increase limit to 1,440,000)
   - Insufficient balance (add funds)
   - Network congestion (wait and retry)
   - Contract compilation error (check compiler version)

**Action:**
1. Record error message
2. Address root cause
3. Retry deployment
4. Update deployment plan with lessons learned

**No Funds Lost:** Failed deployment only costs gas.

### Scenario 2: Registration Fails

**Symptoms:**
- `registerPublicKey()` transaction reverts
- Error: "NotOwner" or other

**Diagnosis:**
1. Verify MetaMask is connected to correct address
2. Verify network is QMS Testnet
3. Check owner matches deployer

**Action:**
1. Reconnect MetaMask
2. Retry registration
3. If persists, check contract owner via ethers.js

### Scenario 3: First Execution Fails

**Symptoms:**
- `execute()` transaction reverts
- Error message displayed

**Common Errors:**
- `NoPubKeyRegistered()`: Register public key first
- `NonceMismatch(expected, got)`: Use nonce from contract
- `DeadlineExpired()`: Deadline too short, increase to +300s
- `NotOwner()`: Wrong MetaMask account

**Action:**
1. Address specific error
2. Re-sign operation with correct parameters
3. Resubmit transaction

### Scenario 4: Network Interruption

**Symptoms:**
- Transaction pending indefinitely
- RPC errors
- Block explorer unreachable

**Action:**
1. Wait 5 minutes (testnet may be slow)
2. Check transaction status via ethers.js
3. If dropped, resubmit with higher gas
4. If confirmed, UI may not have updated — refresh page

### Scenario 5: Browser Crash During Deployment

**Symptoms:**
- Browser closed unexpectedly
- Dashboard not responding
- Transaction status unknown

**Recovery:**
1. Reopen dashboard
2. Connect MetaMask
3. Check MetaMask activity tab for tx hash
4. Query RPC for transaction receipt:
   ```javascript
   const receipt = await provider.getTransactionReceipt(txHash);
   console.log("Status:", receipt ? receipt.status : "pending");
   ```
5. If confirmed, record contract address
6. If pending, wait for confirmation
7. If dropped, retry deployment

---

## Phase 8: Success Criteria

### Deployment Success

✅ **Criteria:**
- [ ] Contract deployed to QMS Testnet 2
- [ ] Contract address valid (0x + 40 hex chars)
- [ ] Deployment transaction confirmed
- [ ] Bytecode deployed on-chain
- [ ] Owner = deployer address
- [ ] Chain ID = 19480
- [ ] Nonce = 0

### Registration Success

✅ **Criteria:**
- [ ] Public key hash registered
- [ ] pubKeyHash is non-zero
- [ ] PublicKeyRegistered event emitted
- [ ] Hash matches local computation

### Execution Success

✅ **Criteria:**
- [ ] First operation executes successfully
- [ ] OperationExecuted event emitted
- [ ] Nonce increments from 0 to 1
- [ ] Signature hash stored in event
- [ ] Gas cost within expected range

### Overall Success

✅ **Criteria:**
- [ ] All deployment phases complete
- [ ] No critical errors
- [ ] Contract state verified on-chain
- [ ] Transaction history accurate
- [ ] Documentation updated with live data
- [ ] Manual testing guide executed
- [ ] Gas costs recorded

---

## Phase 9: Post-Deployment Checklist

### Immediate Actions

- [ ] Record all transaction hashes and addresses
- [ ] Update PHASE12_2_PREFLIGHT_REPORT.md with actual data
- [ ] Update PHASE12_MANUAL_GUIDE.md with contract address
- [ ] Export transaction history to CSV
- [ ] Take screenshots of key states (optional)

### Documentation

- [ ] Create PHASE12_2_DEPLOYMENT_SUCCESS.md
- [ ] Record actual gas costs vs estimates
- [ ] Document any issues encountered
- [ ] Note any deviations from plan

### Backup

- [ ] Backup wallet seed phrase (keep secure)
- [ ] Backup ML-DSA key pair (encrypted)
- [ ] Backup contract address and ABI
- [ ] Backup transaction history

### Communication

- [ ] Update project status
- [ ] Share contract address with team (if applicable)
- [ ] Report any bugs or unexpected behavior

---

## Phase 10: Next Steps

### Immediate (Phase 12 Completion)

1. Execute all 25 manual test scenarios
2. Record gas costs and performance metrics
3. Create final deployment report
4. Update all documentation with live data

### Short-Term (Phase 13 Preparation)

1. Analyze testnet deployment lessons learned
2. Identify improvements for production
3. Plan additional security features (recovery, multi-sig)
4. Research gas optimizations

### Long-Term (Future Phases)

1. ERC-4337 integration
2. zkSNARK-based on-chain ML-DSA verification
3. Hardware wallet integration
4. Mainnet preparation (external audit)

---

## Appendix A: Deployment Checklist

### Pre-Deployment
- [ ] RPC connectivity verified
- [ ] Wallet balance ≥0.5 QMS
- [ ] MetaMask connected to QMS Testnet
- [ ] Contract source reviewed
- [ ] Security audit passed
- [ ] Gas cost estimated

### Deployment
- [ ] Dashboard running
- [ ] ML-DSA key pair generated
- [ ] Deployment initiated
- [ ] MetaMask transaction reviewed
- [ ] Transaction confirmed
- [ ] Contract address obtained

### Verification
- [ ] Bytecode deployed on-chain
- [ ] Owner address verified
- [ ] Chain ID verified
- [ ] Initial nonce = 0
- [ ] Contract saved to library

### Registration
- [ ] Public key registered
- [ ] Event emitted
- [ ] On-chain hash verified

### Testing
- [ ] First transaction executed
- [ ] Nonce incremented
- [ ] Event emitted
- [ ] Manual scenarios completed

### Documentation
- [ ] Deployment record created
- [ ] Gas costs recorded
- [ ] Transaction hashes saved
- [ ] Final report written

---

## Appendix B: Emergency Contacts

**Network Issues:**
- Check QMS official documentation
- Monitor QMS Discord/Telegram
- Contact QMS team if network down

**Smart Contract Issues:**
- Review PHASE12_2_CONTRACT_SECURITY.md
- Check event logs for errors
- Consult deployment troubleshooting section

**Wallet Issues:**
- MetaMask support documentation
- Backup seed phrase securely
- Never share private keys

---

## Conclusion

This deployment plan provides comprehensive step-by-step instructions for deploying PQSmartAccount to QMS Testnet 2. 

**Current Status:** ⛔ **ON HOLD** — RPC endpoints unreachable

**Ready to Execute:** ✅ YES (once RPC restored)

**Expected Duration:** 1-2 hours (compile, deploy, test)

**Risk Level:** LOW (testnet deployment, reversible)

---

**Plan Status:** ✅ COMPLETE  
**Deployment Status:** ⛔ BLOCKED (network unreachable)  
**Next Action:** Wait for RPC connectivity restoration

---

**END OF DEPLOYMENT PLAN**
