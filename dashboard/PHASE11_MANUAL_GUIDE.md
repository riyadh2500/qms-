# Phase 11: Manual Testing Guide
## On-Chain Validation & Security Verification

**Prerequisites:**
- ✅ MetaMask browser extension installed
- ✅ QMS Testnet configured (Chain ID: 19480, RPC: https://rpc.testnet.qms.finance)
- ✅ Wallet funded with ~0.5 QMS testnet tokens
- ✅ Dev server running: `npm run dev` → http://localhost:3000

---

## Test Session Overview

**Estimated Time:** 30-45 minutes  
**Required QMS Tokens:** ~0.15 QMS (for deployment + 2-3 test transactions)  
**Test Scenarios:** 15 manual tests  
**Risk Level:** LOW (testnet only, no real funds)

---

## Pre-Test Checklist

### Environment Setup

- [ ] MetaMask installed and unlocked
- [ ] QMS Testnet configured in MetaMask
  - Network Name: `QMS Testnet`
  - RPC URL: `https://rpc.testnet.qms.finance`
  - Chain ID: `19480`
  - Currency Symbol: `QMS`
  - Block Explorer: `https://qmsscan.com`
- [ ] Wallet funded (check balance in MetaMask)
- [ ] Dev server running (`npm run dev`)
- [ ] Browser console open (F12 → Console tab, for debugging if needed)

### Record Sheet Preparation

Create a test record document with these fields:

```
TEST SESSION RECORD
═══════════════════════════════════════════════════════════════

Tester: ___________________________
Date: ___________________________
MetaMask Address: 0x_______________________________________________
Starting QMS Balance: _______________ QMS

CONTRACT DEPLOYMENT
─────────────────────────────────────────────────────────────
Contract Address: 0x_______________________________________________
Deployment Tx Hash: 0x_______________________________________________
Deployment Gas Used: _______________ gas
Deployment Cost: _______________ QMS
Block Number: _______________

PUBLIC KEY REGISTRATION
─────────────────────────────────────────────────────────────
Public Key Hash: 0x_______________________________________________
Registration Tx Hash: 0x_______________________________________________
Registration Gas Used: _______________ gas
Registration Cost: _______________ QMS
Block Number: _______________

EXECUTION TEST 1
─────────────────────────────────────────────────────────────
Nonce: _______________
Target: 0x_______________________________________________
Execution Tx Hash: 0x_______________________________________________
Execution Gas Used: _______________ gas
Execution Cost: _______________ QMS
Block Number: _______________
Signature Hash (from event): 0x_______________________________________________

EXECUTION TEST 2
─────────────────────────────────────────────────────────────
[Same structure as Test 1]

TOTAL COST: _______________ QMS
Ending QMS Balance: _______________ QMS
═══════════════════════════════════════════════════════════════
```

---

## SECTION 1: ML-DSA-44 Key Generation

### Test 1.1: Generate ML-DSA-44 Key Pair

**Steps:**
1. Navigate to http://localhost:3000
2. Click "PQ Wallet" in the sidebar (DEVELOPER section)
3. Verify the EXPERIMENTAL banner is displayed (orange background)
4. Go to "Key Management" tab
5. Click "Generate ML-DSA-44 Keys" button
6. Wait for key generation (~1-2 seconds)

**Expected Results:**
- ✅ Green "Keys Generated" indicator appears
- ✅ Public key hash displayed (66 hex chars starting with 0x)
- ✅ Public key preview shown (first 32 bytes of 1312 total)
- ✅ Secret key preview shown (first 16 bytes, red border warning)
- ✅ Algorithm info: ML-DSA-44, 1312B public key, 2420B signature
- ✅ Copy buttons functional

**Verification:**
- [ ] Key generation completed in < 2 seconds
- [ ] Public key hash format: `0x[64 hex characters]`
- [ ] Public key preview shows valid hex
- [ ] Secret key preview shows "…" (truncated)
- [ ] Copy to clipboard works

**Record:**
- Generated timestamp: ___________________________
- Public key hash: `0x_______________________________________________`

**⚠️ CRITICAL:** Do NOT close this tab or navigate away. The secret key is held in memory only. If you lose it, you'll need to regenerate and redeploy.

---

### Test 1.2: Verify Key Properties

**Steps:**
1. In the same Key Management tab, review the displayed key information
2. Check the algorithm specifications panel

**Expected Results:**
- ✅ Algorithm: ML-DSA-44
- ✅ Standard: FIPS 204
- ✅ Security Level: NIST Level 2 (128-bit post-quantum)
- ✅ Public Key: 1312 bytes
- ✅ Signature: 2420 bytes

**Verification:**
- [ ] All specifications match expected values
- [ ] No errors or warnings displayed

---

## SECTION 2: Wallet Connection

### Test 2.1: Connect MetaMask

**Steps:**
1. Ensure MetaMask is NOT yet connected to localhost:3000
2. Click the MetaMask extension icon
3. If prompted, approve connection to localhost:3000
4. Select your funded account
5. Approve the connection

**Expected Results:**
- ✅ MetaMask shows "Connected" with green dot
- ✅ Your address displayed in MetaMask popup
- ✅ Site permissions granted to localhost:3000

**Verification:**
- [ ] MetaMask connected successfully
- [ ] Correct account selected
- [ ] Site can read account address

---

### Test 2.2: Verify Network and Balance

**Steps:**
1. In PQ Wallet, go to "Overview" tab
2. Check the "Wallet Connection" panel

**Expected Results:**
- ✅ Status: "Connected"
- ✅ Address: Your MetaMask address (0x... 42 chars)
- ✅ Network: "QMS Testnet (19480)"
- ✅ Balance shown in MetaMask: at least 0.5 QMS

**Verification:**
- [ ] Connection status correct
- [ ] Address matches MetaMask
- [ ] Network is QMS Testnet (not Ethereum or other network)
- [ ] Sufficient balance for testing

**Record:**
- Wallet address: `0x_______________________________________________`
- Starting balance: `_______________ QMS`

---

## SECTION 3: Smart Contract Deployment

### Test 3.1: Review Contract Source

**Steps:**
1. Go to "Smart Account" tab
2. Scroll down to "View Solidity Source" and expand it
3. Review the contract code

**Expected Results:**
- ✅ Full Solidity source displayed
- ✅ Contains `contract PQSmartAccount`
- ✅ Contains constructor with `address _owner` parameter
- ✅ Contains `registerPublicKey` function
- ✅ Contains `execute` function with 5 parameters
- ✅ Contains `getOperationHash` function
- ✅ Contains security checks: `onlyOwner`, `NonceMismatch`, `DeadlineExpired`, `WrongChain`

**Verification:**
- [ ] Contract source readable and complete
- [ ] All security modifiers present
- [ ] No suspicious or unexpected code

---

### Test 3.2: Deploy PQSmartAccount Contract

**Steps:**
1. In "Smart Account" tab, ensure ML-DSA-44 keys are still generated
   - If not, go back to Key Management and regenerate
2. Verify MetaMask is connected and on QMS Testnet
3. Click "Deploy New Smart Account" button
4. **MetaMask popup appears** — REVIEW CAREFULLY:
   - From: Your wallet address
   - To: (Contract Creation)
   - Estimated Gas: ~1,200,000 (may vary)
   - Gas Price: ~0.1 Gwei
   - Total: ~0.12 QMS
5. Click "Confirm" in MetaMask
6. Wait for transaction confirmation (15-30 seconds)
   - Watch for "Transaction confirmed" notification in MetaMask
   - Or monitor in the History tab

**Expected Results:**
- ✅ MetaMask transaction prompt appears
- ✅ Transaction submits successfully
- ✅ Confirmation within 30 seconds
- ✅ Success message displayed with contract address
- ✅ Contract address shown in UI: `0x...` (42 characters)
- ✅ Transaction hash shown: `0x...` (66 characters)
- ✅ History tab shows "deploy" record

**Verification:**
- [ ] Transaction confirmed on-chain
- [ ] Contract address received and displayed
- [ ] No errors or reverts

**Record:**
- Contract address: `0x_______________________________________________`
- Deployment tx hash: `0x_______________________________________________`
- Gas used: `_______________ gas`
- Cost: `_______________ QMS`
- Block number: `_______________`

**QMSScan Verification:**
1. Copy the contract address
2. Open: https://qmsscan.com/address/[contract-address]
3. Verify contract exists and shows recent creation

**Verification:**
- [ ] Contract visible on QMSScan
- [ ] Creation transaction shown
- [ ] Balance is 0 (newly created)

---

### Test 3.3: Verify Deployed Contract State

**Steps:**
1. In "Smart Account" tab, click "Refresh State" button
2. Review the "Live Contract State" panel

**Expected Results:**
- ✅ Owner: matches your MetaMask address
- ✅ PubKeyHash: `0x0000...` (all zeros, not registered yet)
- ✅ Nonce: `0`
- ✅ Chain ID: `19480`

**Verification:**
- [ ] Owner address matches your wallet
- [ ] PubKeyHash is zero (expected before registration)
- [ ] Nonce is 0 (no operations executed yet)
- [ ] Chain ID is 19480 (QMS Testnet)

**Record:**
- Owner (from contract): `0x_______________________________________________`
- Initial nonce: `_______________`

---

## SECTION 4: Public Key Registration

### Test 4.1: Register ML-DSA-44 Public Key

**Steps:**
1. Ensure ML-DSA-44 keys are still generated (check Key Management tab)
2. Ensure contract is deployed (check Smart Account tab)
3. In "Smart Account" tab, click "Register ML-DSA-44 Public Key"
4. **MetaMask popup appears** — REVIEW:
   - To: Your contract address
   - Function: registerPublicKey(bytes32)
   - Estimated Gas: ~50,000
   - Gas Price: ~0.1 Gwei
   - Total: ~0.005 QMS
5. Click "Confirm" in MetaMask
6. Wait for confirmation (15-30 seconds)

**Expected Results:**
- ✅ MetaMask transaction prompt appears
- ✅ Transaction submits successfully
- ✅ Confirmation within 30 seconds
- ✅ Success message with transaction hash
- ✅ "Registered on-chain" status updates to true
- ✅ History tab shows "register" record

**Verification:**
- [ ] Transaction confirmed
- [ ] No errors or reverts
- [ ] Success message displayed

**Record:**
- Registration tx hash: `0x_______________________________________________`
- Gas used: `_______________ gas`
- Cost: `_______________ QMS`
- Block number: `_______________`

---

### Test 4.2: Verify Registration On-Chain

**Steps:**
1. Click "Refresh State" in Smart Account tab
2. Check the "Live Contract State" panel

**Expected Results:**
- ✅ PubKeyHash: NOW shows your public key hash (not zero)
- ✅ PubKeyHash matches the hash from Key Management tab
- ✅ Nonce: still `0` (no operations executed yet)

**Verification:**
- [ ] PubKeyHash is no longer all zeros
- [ ] PubKeyHash matches local hash (compare with Key Management tab)
- [ ] Nonce unchanged

**Record:**
- On-chain pubKeyHash: `0x_______________________________________________`
- Local pubKeyHash (from Key Mgmt): `0x_______________________________________________`
- Match: [ ] Yes [ ] No

**QMSScan Event Verification:**
1. Open: https://qmsscan.com/tx/[registration-tx-hash]
2. Click "Logs" tab
3. Find `PublicKeyRegistered` event

**Expected:**
- ✅ Event name: `PublicKeyRegistered`
- ✅ Parameter `pubKeyHash`: matches your hash
- ✅ Parameter `at`: unix timestamp

**Verification:**
- [ ] Event found in logs
- [ ] pubKeyHash matches

---

## SECTION 5: Transaction Execution

### Test 5.1: Sign Test Operation (Self-Transfer 0 QMS)

**Steps:**
1. Go to "Sign & Execute" tab
2. Under "Quick Test" section, click "Self-Transfer 0 QMS"
   - This auto-fills: Target = your address, Calldata = empty, Amount = 0
3. Review the operation details:
   - Nonce: should be 0
   - Deadline: should be ~1 hour from now
   - Target: your wallet address
   - Calldata: 0x (empty)
4. Click "Sign Operation" button
5. Wait for signature generation (~1 second)

**Expected Results:**
- ✅ Operation details filled automatically
- ✅ Nonce: 0 (current contract nonce)
- ✅ Deadline: future timestamp (not expired)
- ✅ Signature generated instantly (< 1 second)
- ✅ Signature verification shows "✅ Valid"
- ✅ Operation hash displayed (66 hex chars)
- ✅ Signature displayed (4840 hex chars = 2420 bytes)
- ✅ Signature hash displayed (66 hex chars, for event log)

**Verification:**
- [ ] All fields populated correctly
- [ ] Signature generated
- [ ] Browser verification passed (green checkmark)
- [ ] No errors

**Record:**
- Operation hash: `0x_______________________________________________`
- Signature hash: `0x_______________________________________________`
- Deadline: `_______________ (unix timestamp)`

---

### Test 5.2: Execute Signed Operation

**Steps:**
1. After signing (from Test 5.1), click "Submit Transaction" button
2. **MetaMask popup appears** — REVIEW:
   - To: Your contract address
   - Function: execute(uint256,uint256,address,bytes,bytes)
   - Estimated Gas: ~100-150k
   - Gas Price: ~0.1 Gwei
   - Total: ~0.01-0.015 QMS
   - Data includes your 2420-byte ML-DSA signature
3. Click "Confirm" in MetaMask
4. Wait for confirmation (15-30 seconds)

**Expected Results:**
- ✅ MetaMask transaction prompt appears
- ✅ Transaction submits successfully
- ✅ Confirmation within 30 seconds
- ✅ Success message with transaction hash
- ✅ History tab shows "execute" record
- ✅ Nonce increments to 1

**Verification:**
- [ ] Transaction confirmed
- [ ] No errors or reverts
- [ ] Success message displayed

**Record:**
- Execution tx hash: `0x_______________________________________________`
- Gas used: `_______________ gas`
- Cost: `_______________ QMS`
- Block number: `_______________`

---

### Test 5.3: Verify Execution On-Chain

**Steps:**
1. Click "Refresh State" in Smart Account tab
2. Check nonce

**Expected Results:**
- ✅ Nonce: NOW shows `1` (incremented from 0)

**Verification:**
- [ ] Nonce incremented to 1

**QMSScan Event Verification:**
1. Open: https://qmsscan.com/tx/[execution-tx-hash]
2. Click "Logs" tab
3. Find `OperationExecuted` event

**Expected:**
- ✅ Event name: `OperationExecuted`
- ✅ Parameter `nonce`: 0 (the operation that was executed)
- ✅ Parameter `target`: your wallet address
- ✅ Parameter `success`: true
- ✅ Parameter `sigHash`: matches the signature hash from signing
- ✅ Parameter `at`: unix timestamp

**Verification:**
- [ ] Event found in logs
- [ ] All parameters correct
- [ ] sigHash matches local signature hash

**Record:**
- Event nonce: `_______________`
- Event target: `0x_______________________________________________`
- Event success: `_______________`
- Event sigHash: `0x_______________________________________________`

---

### Test 5.4: Execute Second Operation (Verify Nonce Increment)

**Steps:**
1. Go back to "Sign & Execute" tab
2. Click "Self-Transfer 0 QMS" again (or enter different target/calldata)
3. Click "Sign Operation"
4. Verify nonce is NOW 1 (not 0)
5. Click "Submit Transaction"
6. Confirm in MetaMask
7. Wait for confirmation

**Expected Results:**
- ✅ Nonce auto-updated to 1
- ✅ Transaction confirms successfully
- ✅ Nonce increments to 2 after confirmation

**Verification:**
- [ ] Second transaction successful
- [ ] Nonce now 2

**Record:**
- Second execution tx hash: `0x_______________________________________________`
- Final nonce: `_______________`

---

## SECTION 6: Security Testing

### Test 6.1: Replay Attack (Same Nonce)

**Purpose:** Verify that replaying an old operation (same nonce) is rejected

**Steps:**
1. Try to submit the FIRST operation again (nonce=0, but contract nonce is now 2)
2. Option A: If you saved the first signature, manually re-submit it
3. Option B: Create a new operation with nonce=0 manually

**Expected Results:**
- ✅ Transaction reverts
- ✅ Error message contains "NonceMismatch" or similar
- ✅ Nonce remains 2 (unchanged)

**Verification:**
- [ ] Replay blocked by contract
- [ ] Error message clear
- [ ] Nonce unchanged

**Result:** [ ] PASS [ ] FAIL

---

### Test 6.2: Expired Deadline

**Purpose:** Verify that operations with expired deadlines are rejected

**Steps:**
1. In "Sign & Execute" tab, manually set deadline to a past timestamp
   - Example: Current time - 1 hour
2. Sign the operation
3. Try to submit

**Expected Results:**
- ✅ Browser verification may still pass (signature valid for that hash)
- ✅ **On-chain transaction reverts** with "DeadlineExpired" error
- ✅ Nonce unchanged

**Verification:**
- [ ] Expired operation rejected on-chain
- [ ] Error message mentions deadline
- [ ] Nonce unchanged

**Result:** [ ] PASS [ ] FAIL

---

### Test 6.3: Wrong Caller (Non-Owner)

**Purpose:** Verify that only the owner can execute operations

**Steps:**
1. In MetaMask, switch to a DIFFERENT account (not the owner)
2. Try to call `registerPublicKey()` or `execute()`

**Expected Results:**
- ✅ Transaction reverts
- ✅ Error: "NotOwner" or "execution reverted"
- ✅ State unchanged

**Verification:**
- [ ] Non-owner blocked
- [ ] Error clear

**Recovery:** Switch back to owner account in MetaMask

**Result:** [ ] PASS [ ] FAIL

---

### Test 6.4: Tampered Signature

**Purpose:** Verify that modified signatures are rejected

**Steps:**
1. Sign a valid operation
2. Before submitting, open browser console (F12)
3. If signature is editable in UI, manually flip one bit
   - Otherwise, note that browser verification should catch this
4. Try to submit

**Expected Results:**
- ✅ **Browser-side verification fails** (before on-chain submission)
- ✅ Error: "Signature verification failed" or similar
- ✅ Transaction not submitted to blockchain

**Verification:**
- [ ] Tampered signature caught by browser
- [ ] No on-chain transaction attempted

**Result:** [ ] PASS [ ] FAIL

---

### Test 6.5: Wrong Public Key

**Purpose:** Verify that signatures from a different key pair don't work

**Steps:**
1. In Key Management tab, click "Clear & Zeroize"
2. Click "Generate ML-DSA-44 Keys" (generates NEW key pair)
3. Go to Sign & Execute
4. Sign an operation (this uses the NEW secret key)
5. Try to submit

**Expected Results:**
- ✅ Browser verification passes (signature is valid for the new key)
- ✅ **However:** On-chain pubKeyHash is still the OLD key's hash
- ✅ In this hybrid model: Transaction executes (ECDSA owner authorized)
- ✅ **But:** Independent auditors can detect the mismatch by re-verifying with registered pubKeyHash

**Verification:**
- [ ] Transaction executes (ECDSA authorization)
- [ ] Auditor verification would fail (pubKeyHash mismatch)

**Note:** This test demonstrates the hybrid model limitation. The ECDSA owner can submit any signature, but independent auditors can verify correctness off-chain.

**Recovery:** 
1. Clear & Zeroize
2. Regenerate the ORIGINAL key pair (or register the new one)

**Result:** [ ] UNDERSTOOD [ ] Need clarification

---

## SECTION 7: History & Audit

### Test 7.1: Review Transaction History

**Steps:**
1. Go to "History" tab
2. Review all recorded transactions

**Expected Results:**
- ✅ Deploy transaction shown (kind: "deploy")
- ✅ Register transaction shown (kind: "register")
- ✅ Execute transactions shown (kind: "execute", one per execution)
- ✅ Each record shows:
  - Timestamp
  - Transaction hash
  - Success status
  - For execute: nonce, target, sigHash

**Verification:**
- [ ] All transactions recorded
- [ ] Timestamps correct
- [ ] Transaction hashes match MetaMask/QMSScan
- [ ] Success statuses correct

---

### Test 7.2: Browser Storage Inspection

**Purpose:** Verify no secret keys leaked to persistent storage

**Steps:**
1. Open browser DevTools (F12)
2. Go to "Application" tab (Chrome) or "Storage" tab (Firefox)
3. Expand "Local Storage" → "http://localhost:3000"
4. Find and click on `qms_pq_wallet` key
5. Review the JSON value

**Expected Results:**
- ✅ Contains: `contractAddress`, `ownerEoa`, `mlDsaPubKeyHex`, `mlDsaPubKeyHash`
- ✅ **DOES NOT contain**: `secretKey`, `secretKeyHex`, `privateKey`, or any secret key material
- ✅ Only public data stored

**Verification:**
- [ ] No secret keys in localStorage
- [ ] Only public data present

**⚠️ CRITICAL:** If you find any secret key data in localStorage, **IMMEDIATELY**:
1. Clear localStorage
2. Report the issue
3. Do NOT use this implementation in production

**Result:** [ ] SECURE (no secrets) [ ] ⚠️ ALERT (secrets found)

---

## Test Session Summary

### Completion Checklist

- [ ] All 15 manual tests completed
- [ ] Contract deployed and verified
- [ ] Public key registered and verified
- [ ] At least 2 operations executed successfully
- [ ] Security tests performed (5 tests)
- [ ] History reviewed and correct
- [ ] Storage security verified

### Cost Summary

| Item | Gas Used | Cost (QMS) |
|------|----------|------------|
| Deployment | ___________ | ___________ |
| Registration | ___________ | ___________ |
| Execute (1st) | ___________ | ___________ |
| Execute (2nd) | ___________ | ___________ |
| **TOTAL** | ___________ | **___________** |

**Expected Total:** ~0.14-0.16 QMS

### Results Summary

| Test | Result | Notes |
|------|--------|-------|
| 1.1 Key Generation | [ ] PASS [ ] FAIL | |
| 1.2 Key Properties | [ ] PASS [ ] FAIL | |
| 2.1 Connect MetaMask | [ ] PASS [ ] FAIL | |
| 2.2 Network Verification | [ ] PASS [ ] FAIL | |
| 3.1 Review Contract | [ ] PASS [ ] FAIL | |
| 3.2 Deploy Contract | [ ] PASS [ ] FAIL | |
| 3.3 Verify Deployment | [ ] PASS [ ] FAIL | |
| 4.1 Register Public Key | [ ] PASS [ ] FAIL | |
| 4.2 Verify Registration | [ ] PASS [ ] FAIL | |
| 5.1 Sign Operation | [ ] PASS [ ] FAIL | |
| 5.2 Execute Operation | [ ] PASS [ ] FAIL | |
| 5.3 Verify Execution | [ ] PASS [ ] FAIL | |
| 5.4 Second Execution | [ ] PASS [ ] FAIL | |
| 6.1 Replay Attack | [ ] PASS [ ] FAIL | |
| 6.2 Expired Deadline | [ ] PASS [ ] FAIL | |
| 6.3 Wrong Caller | [ ] PASS [ ] FAIL | |
| 6.4 Tampered Signature | [ ] PASS [ ] FAIL | |
| 6.5 Wrong Public Key | [ ] PASS [ ] FAIL | |
| 7.1 Review History | [ ] PASS [ ] FAIL | |
| 7.2 Storage Security | [ ] PASS [ ] FAIL | |

### Overall Status

- [ ] ✅ ALL TESTS PASSED
- [ ] ⚠️ SOME TESTS FAILED (list below)
- [ ] ❌ CRITICAL FAILURE (describe below)

**Failed Tests:**
_______________________________________________________________________
_______________________________________________________________________

**Issues Encountered:**
_______________________________________________________________________
_______________________________________________________________________

**Recommendations:**
_______________________________________________________________________
_______________________________________________________________________

---

## Post-Test Actions

### Update Documentation

1. Update `PHASE11_REPORT.md` with:
   - Live contract address
   - Transaction hashes
   - Actual gas costs
   - QMSScan links

2. Update `PHASE11_TEST_RESULTS.md` with:
   - Full test mode results (READ-ONLY and WRITE)
   - On-chain verification data

### Archive Deployment Record

Save this completed manual guide as:
```
PHASE11_DEPLOYMENT_RECORD_[DATE].md
```

Include:
- All contract addresses
- All transaction hashes
- All gas costs
- Test results summary
- Screenshots (optional but recommended)

---

**Manual Guide Version:** 1.0  
**Last Updated:** 2025-01-29  
**Corresponds to:** Phase 11 Report v1.0
