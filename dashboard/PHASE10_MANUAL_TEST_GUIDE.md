# Phase 10 Manual Testing Guide
## Post-Quantum Wallet Live Deployment & Validation

**Prerequisites:**
- ✅ MetaMask browser extension installed
- ✅ QMS Testnet configured in MetaMask (Chain ID: 19480)
- ✅ Wallet funded with ~0.5 QMS testnet tokens minimum
- ✅ Dev server running: `npm run dev` → http://localhost:3000

---

## Test Scenario 1: Key Generation & Management

### 1.1 Generate ML-DSA-44 Key Pair

**Steps:**
1. Navigate to http://localhost:3000
2. Click "PQ Wallet" in sidebar (DEVELOPER section)
3. Verify EXPERIMENTAL banner is displayed
4. Go to "Key Management" tab
5. Click "Generate ML-DSA-44 Keys"

**Expected Results:**
- ✅ Key generation completes in < 2 seconds
- ✅ Green "Keys Generated" indicator appears
- ✅ Public key hash (66 hex chars starting with 0x) is displayed
- ✅ Public key preview (first 32 bytes) is shown
- ✅ Secret key preview (first 16 bytes, red border) is shown
- ✅ Copy buttons work for public key and hash
- ✅ Algorithm info shows: ML-DSA-44, 1312B public key, 2420B signature

**Verification:**
- [ ] Key generation succeeds
- [ ] Public key hash matches format: `0x[64 hex chars]`
- [ ] Public key starts with valid hex (1312 bytes = 2624 hex chars)
- [ ] Copy to clipboard works

**Notes:**
_Record any errors or unexpected behavior_

---

### 1.2 Regenerate Keys

**Steps:**
1. Click "Regenerate Keys" button
2. Confirm keys change

**Expected Results:**
- ✅ New keys generated in < 2 seconds
- ✅ Public key hash changes (different from previous)
- ✅ Timestamp updates

**Verification:**
- [ ] New keys are different from previous
- [ ] No errors occur

---

### 1.3 Clear & Zeroize

**Steps:**
1. Click "Clear & Zeroize" button
2. Verify keys are removed

**Expected Results:**
- ✅ Keys panel disappears
- ✅ "Generate ML-DSA-44 Keys" button reappears
- ✅ No residual key data visible

**Verification:**
- [ ] Keys successfully cleared
- [ ] Can regenerate new keys

---

### 1.4 Import Public Key (Read-Only)

**Steps:**
1. Copy the public key hex from a generated key pair
2. Click "Clear & Zeroize"
3. Scroll to "Import Public Key" section
4. Paste the public key hex
5. Click "Compute Hash"

**Expected Results:**
- ✅ Hash computation succeeds
- ✅ Computed hash matches the original hash
- ✅ No signing ability (read-only mode)

**Verification:**
- [ ] Import succeeds for valid 1312-byte (2624 hex char) public key
- [ ] Error shown for invalid length
- [ ] Error shown for non-hex characters
- [ ] Computed hash matches original

---

## Test Scenario 2: Wallet Connection

### 2.1 Connect MetaMask

**Steps:**
1. Ensure MetaMask is NOT connected
2. View "Overview" tab
3. Check "Wallet Connection" panel
4. Click MetaMask extension → Connect to localhost:3000

**Expected Results:**
- ✅ Connection status shows "Connected"
- ✅ Wallet address displayed (0x... 42 chars)
- ✅ Network shows "QMS Testnet (19480)"

**Verification:**
- [ ] Connection succeeds
- [ ] Correct network detected
- [ ] Address matches MetaMask

---

### 2.2 Wrong Network Detection

**Steps:**
1. Switch MetaMask to Ethereum Mainnet (Chain ID 1)
2. Check "Overview" tab

**Expected Results:**
- ✅ Network shows "Wrong network" (not "QMS Testnet")
- ✅ Security status item #4 shows red dot
- ✅ Deployment buttons disabled or show error

**Verification:**
- [ ] Wrong network detected correctly
- [ ] Clear error message shown
- [ ] Cannot proceed with deployment

**Recovery:**
- Switch back to QMS Testnet in MetaMask

---

## Test Scenario 3: Smart Contract Deployment

### 3.1 Deploy PQSmartAccount

**Steps:**
1. Ensure ML-DSA-44 keys are generated
2. Ensure MetaMask connected to QMS Testnet
3. Go to "Smart Account" tab
4. Click "Deploy New Smart Account"
5. Confirm transaction in MetaMask popup

**Expected Results:**
- ✅ MetaMask popup shows transaction details
- ✅ Estimated gas: ~1,200,000
- ✅ Transaction submits successfully
- ✅ Confirmation appears in ~15-30 seconds
- ✅ Contract address displayed (0x... 42 chars)
- ✅ Success message shows tx hash
- ✅ "History" tab shows deploy record

**Verification:**
- [ ] Deployment transaction submitted
- [ ] Transaction confirmed on-chain
- [ ] Contract address received
- [ ] Contract address visible on QMSScan: https://qmsscan.com/address/0x...

**Record:**
- Contract Address: `0x_______________________________________________`
- Deployment Tx Hash: `0x_______________________________________________`
- Block Number: `_______________`
- Gas Used: `_______________`

---

### 3.2 Verify Deployed Contract State

**Steps:**
1. After deployment, click "Refresh State" button
2. Check "Live Contract State" panel

**Expected Results:**
- ✅ Owner: matches your MetaMask address
- ✅ PubKeyHash: `0x0000000000000000000000000000000000000000000000000000000000000000` (not registered yet)
- ✅ Nonce: `0`
- ✅ Chain ID: `19480`

**Verification:**
- [ ] State reads correctly
- [ ] Owner matches deployer address
- [ ] PubKeyHash is zero (not registered)
- [ ] Nonce is 0

---

### 3.3 View Solidity Source

**Steps:**
1. In "Smart Account" tab, expand "View Solidity Source"
2. Review contract code

**Expected Results:**
- ✅ Full Solidity source displayed
- ✅ Contains `contract PQSmartAccount`
- ✅ Contains `registerPublicKey`, `execute`, `getOperationHash` functions
- ✅ Contains security checks: `NonceMismatch`, `DeadlineExpired`, `WrongChain`

**Verification:**
- [ ] Source code readable
- [ ] All expected functions present

---

## Test Scenario 4: Public Key Registration

### 4.1 Register ML-DSA-44 Public Key

**Steps:**
1. Ensure contract is deployed
2. Ensure ML-DSA-44 key pair is generated
3. Click "Register ML-DSA-44 Public Key"
4. Confirm transaction in MetaMask

**Expected Results:**
- ✅ MetaMask popup shows transaction
- ✅ Estimated gas: ~50,000
- ✅ Transaction confirms in ~15-30 seconds
- ✅ Success message shows tx hash
- ✅ "Registered on-chain" status updates
- ✅ "History" tab shows register record

**Verification:**
- [ ] Registration transaction submitted
- [ ] Transaction confirmed
- [ ] PubKeyHash updates in contract state
- [ ] Event `PublicKeyRegistered` emitted (check QMSScan)

**Record:**
- Registration Tx Hash: `0x_______________________________________________`
- Block Number: `_______________`
- Gas Used: `_______________`

---

### 4.2 Verify Updated Contract State

**Steps:**
1. Click "Refresh State" after registration
2. Check "Live Contract State" panel

**Expected Results:**
- ✅ PubKeyHash: matches the hash shown in Key Management tab (not zero anymore)
- ✅ Nonce: still `0` (no operations executed yet)

**Verification:**
- [ ] PubKeyHash updated correctly
- [ ] Hash matches local public key hash
- [ ] Can verify on QMSScan event logs

---

## Test Scenario 5: Sign & Execute Operations

### 5.1 Sign Test Operation (Self-Transfer 0 QMS)

**Steps:**
1. Go to "Sign & Execute" tab
2. Under "Quick Test", click "Self-Transfer 0 QMS"
3. Click "Sign Operation"

**Expected Results:**
- ✅ Operation hash computed instantly
- ✅ Deadline set to current time + 1 hour
- ✅ ML-DSA-44 signature generated in < 1 second
- ✅ Signature verification shows "✅ Valid"
- ✅ Signature hash (keccak256) displayed
- ✅ All fields populated: nonce, deadline, target, calldata, signature

**Verification:**
- [ ] Operation hash matches expected format (66 hex chars)
- [ ] Signature is 2420 bytes (4840 hex chars)
- [ ] Browser verification succeeds
- [ ] Signature hash is deterministic (sign again, should get same hash)

---

### 5.2 Execute Signed Operation

**Steps:**
1. After signing, click "Submit Transaction"
2. Confirm in MetaMask

**Expected Results:**
- ✅ MetaMask popup shows transaction
- ✅ Estimated gas: ~100-150k (first execution may be higher)
- ✅ Transaction confirms in ~15-30 seconds
- ✅ Success message shows tx hash
- ✅ "History" tab shows execute record
- ✅ Nonce increments to `1`

**Verification:**
- [ ] Execute transaction submitted
- [ ] Transaction confirmed
- [ ] Event `OperationExecuted` emitted
- [ ] Event contains correct nonce, target, sigHash
- [ ] Nonce incremented to 1

**Record:**
- Execute Tx Hash: `0x_______________________________________________`
- Block Number: `_______________`
- Gas Used: `_______________`
- Event sigHash: `0x_______________________________________________`

---

### 5.3 Verify Operation Event on QMSScan

**Steps:**
1. Open https://qmsscan.com/tx/0x[execute-tx-hash]
2. Go to "Logs" tab
3. Find `OperationExecuted` event

**Expected Results:**
- ✅ Event signature matches contract ABI
- ✅ `nonce`: 0 (first operation)
- ✅ `target`: matches the target address used
- ✅ `success`: true
- ✅ `sigHash`: matches the signature hash from UI
- ✅ `at`: unix timestamp

**Verification:**
- [ ] Event found in logs
- [ ] All parameters match expected values
- [ ] sigHash matches local computation

---

### 5.4 Independent Signature Verification (Off-Chain Audit)

**Steps:**
1. Copy operation hash from UI
2. Copy ML-DSA-44 signature (hex) from UI
3. Copy public key from Key Management tab
4. Use external ML-DSA-44 verifier (or the Import Public Key feature)
5. Verify signature independently

**Expected Results:**
- ✅ Signature verifies correctly with matching public key
- ✅ Signature FAILS with wrong public key
- ✅ Signature FAILS with tampered message

**Verification:**
- [ ] Independent verification succeeds
- [ ] Wrong key detection works
- [ ] Tampered data detection works

---

## Test Scenario 6: Security Tests

### 6.1 Replay Attack (Same Nonce)

**Steps:**
1. After executing one operation (nonce now = 1)
2. Try to submit the SAME operation again (without incrementing nonce)

**Expected Results:**
- ✅ Transaction reverts
- ✅ Error: `NonceMismatch(1, 0)` (expected 1, got 0)
- ✅ No state change

**Verification:**
- [ ] Replay blocked by nonce check
- [ ] Clear error message
- [ ] Nonce unchanged

---

### 6.2 Expired Deadline

**Steps:**
1. Sign an operation with a past deadline (e.g., 1 hour ago)
2. Submit transaction

**Expected Results:**
- ✅ Transaction reverts
- ✅ Error: `DeadlineExpired()`
- ✅ No state change

**Verification:**
- [ ] Expired operation blocked
- [ ] Clear error message

---

### 6.3 Wrong Caller (Non-Owner)

**Steps:**
1. Switch MetaMask to a different account (not the owner)
2. Try to call `execute()` or `registerPublicKey()`

**Expected Results:**
- ✅ Transaction reverts
- ✅ Error: `NotOwner()`
- ✅ No state change

**Verification:**
- [ ] Non-owner blocked
- [ ] Clear error message

**Recovery:**
- Switch back to owner account in MetaMask

---

### 6.4 Tampered Signature

**Steps:**
1. Sign a valid operation
2. Manually flip one bit in the signature hex (edit in browser console or UI if editable)
3. Try to submit

**Expected Results:**
- ✅ Browser verification fails (before on-chain submission)
- ✅ Error shown: "Signature verification failed"
- ✅ Transaction not submitted

**Verification:**
- [ ] Tampered signature detected
- [ ] Browser-side verification catches error
- [ ] No on-chain transaction attempted

---

### 6.5 Wrong Public Key

**Steps:**
1. Generate keys (key pair A)
2. Deploy contract and register key pair A's public key
3. Clear & Zeroize keys
4. Generate NEW keys (key pair B)
5. Sign operation with key pair B's secret key
6. Try to submit (contract has key pair A's hash registered)

**Expected Results:**
- ✅ Browser verification succeeds (key pair B's sig is valid for key pair B)
- ✅ **On-chain verification would fail** (pubKeyHash mismatch)
- ✅ In this hybrid model: transaction executes (ECDSA owner authorized), but auditors can detect mismatch by re-verifying signature with registered pubkey

**Verification:**
- [ ] Wrong key scenario understood
- [ ] Auditors can detect key mismatch by fetching registered pubKeyHash and re-verifying

**Note:** This is a known limitation of the hybrid model — ECDSA owner can submit any signature, but independent auditors can verify correctness off-chain using event logs.

---

### 6.6 Cross-Chain Replay (Wrong Chain ID)

**Steps:**
1. Sign operation on QMS Testnet (chainId 19480)
2. Manually edit chainId in operation hash to 1 (Ethereum Mainnet)
3. Try to submit

**Expected Results:**
- ✅ Browser-computed operation hash changes (different chainId)
- ✅ Signature no longer matches the new hash
- ✅ Browser verification fails

**Verification:**
- [ ] Cross-chain replay blocked by domain separation
- [ ] Different chainId → different opHash → signature invalid

---

## Test Scenario 7: Transaction History

### 7.1 View Transaction History

**Steps:**
1. Go to "History" tab
2. Review all recorded transactions

**Expected Results:**
- ✅ Deploy transaction shown
- ✅ Register transaction shown
- ✅ Execute transaction(s) shown
- ✅ Each record has: timestamp, tx hash, success status
- ✅ Execute records show nonce, target, sigHash

**Verification:**
- [ ] All transactions recorded
- [ ] Timestamps correct
- [ ] Tx hashes match QMSScan

---

### 7.2 Clear History

**Steps:**
1. Click "Clear History" (if button exists)
2. Verify localStorage cleared

**Expected Results:**
- ✅ History cleared
- ✅ localStorage key `qms_pq_tx_history` empty

**Verification:**
- [ ] History successfully cleared
- [ ] Can re-populate with new transactions

---

## Test Scenario 8: Browser Storage Security

### 8.1 Inspect localStorage

**Steps:**
1. Open browser DevTools (F12)
2. Go to Application → Local Storage → http://localhost:3000
3. Find key `qms_pq_wallet`
4. Inspect value

**Expected Results:**
- ✅ Contains: `contractAddress`, `ownerEoa`, `mlDsaPubKeyHex`, `mlDsaPubKeyHash`, `registeredOnChain`, `deployedAt`, `chainId`, `label`
- ✅ **DOES NOT contain**: `secretKey`, `secretKeyHex`, or any private key material

**Verification:**
- [ ] No secret keys in localStorage
- [ ] Only public data stored
- [ ] Public key hash matches UI

---

### 8.2 Inspect Session Storage & Cookies

**Steps:**
1. Check DevTools → Application → Session Storage
2. Check DevTools → Application → Cookies

**Expected Results:**
- ✅ No PQ wallet secret keys in session storage
- ✅ No PQ wallet secret keys in cookies

**Verification:**
- [ ] No secret keys leaked to persistent storage

---

### 8.3 Inspect Network Traffic

**Steps:**
1. Open DevTools → Network tab
2. Perform key generation, deployment, and execution
3. Review all network requests

**Expected Results:**
- ✅ RPC requests to QMS Testnet (eth_sendTransaction, eth_call)
- ✅ **NO** secret key transmitted in any request
- ✅ Only public data (signatures, public keys, hashes) sent

**Verification:**
- [ ] No secret keys in network traffic
- [ ] Only expected RPC calls made

---

## Test Scenario 9: Component Unmount & Memory Cleanup

### 9.1 Zeroization on Navigation

**Steps:**
1. Generate ML-DSA-44 keys
2. Navigate away from PQ Wallet (e.g., click "Overview" in sidebar)
3. Return to PQ Wallet

**Expected Results:**
- ✅ Keys are cleared (component unmounted)
- ✅ Must regenerate keys

**Verification:**
- [ ] Keys not persisted in memory
- [ ] Re-navigation requires new key generation

---

### 9.2 Browser Tab Close

**Steps:**
1. Generate ML-DSA-44 keys
2. Close browser tab
3. Reopen http://localhost:3000
4. Go to PQ Wallet

**Expected Results:**
- ✅ Keys are NOT available (never persisted)
- ✅ Must regenerate keys
- ✅ Deployed contract address still available (from localStorage)

**Verification:**
- [ ] Secret keys wiped on tab close
- [ ] Public wallet data restored from localStorage

---

## Test Scenario 10: Performance & UX

### 10.1 Key Generation Speed

**Record:**
- Key generation time: `_____ ms` (should be < 2000ms)

**Verification:**
- [ ] Generation completes in reasonable time
- [ ] No UI freeze

---

### 10.2 Signing Speed

**Record:**
- Signing time: `_____ ms` (should be < 1000ms)

**Verification:**
- [ ] Signing is instant
- [ ] No noticeable delay

---

### 10.3 Transaction Confirmation Time

**Record:**
- Deploy tx confirmation: `_____ seconds`
- Register tx confirmation: `_____ seconds`
- Execute tx confirmation: `_____ seconds`

**Verification:**
- [ ] Transactions confirm in reasonable time (~15-30s)

---

## Test Results Summary

### Overall Status

| Category | Tests Planned | Tests Passed | Tests Failed | Blocked |
|----------|---------------|--------------|--------------|---------|
| Key Management | 4 | ___ | ___ | ___ |
| Wallet Connection | 2 | ___ | ___ | ___ |
| Contract Deployment | 3 | ___ | ___ | ___ |
| Public Key Registration | 2 | ___ | ___ | ___ |
| Sign & Execute | 5 | ___ | ___ | ___ |
| Security Tests | 6 | ___ | ___ | ___ |
| Transaction History | 2 | ___ | ___ | ___ |
| Storage Security | 3 | ___ | ___ | ___ |
| Memory Cleanup | 2 | ___ | ___ | ___ |
| Performance | 3 | ___ | ___ | ___ |
| **TOTAL** | **32** | **___** | **___** | **___** |

---

## Deployment Record

**Contract Address:** `0x_______________________________________________`

**Transaction Hashes:**
- Deploy: `0x_______________________________________________`
- Register: `0x_______________________________________________`
- Execute (1st): `0x_______________________________________________`
- Execute (2nd): `0x_______________________________________________`

**QMSScan Links:**
- Contract: https://qmsscan.com/address/0x...
- Deploy Tx: https://qmsscan.com/tx/0x...
- Register Tx: https://qmsscan.com/tx/0x...
- Execute Tx: https://qmsscan.com/tx/0x...

**Public Key Hash (Registered):** `0x_______________________________________________`

**Gas Usage Summary:**
- Deploy: `_______________ gas`
- Register: `_______________ gas`
- Execute (1st): `_______________ gas`
- Execute (subsequent): `_______________ gas`

**Total Cost:** `_______________ QMS`

---

## Issues Encountered

_Document any bugs, errors, or unexpected behavior:_

1. 
2. 
3. 

---

## Tester Information

**Tester Name:** ___________________________  
**Test Date:** ___________________________  
**Browser:** ___________________________ (version _______)  
**MetaMask:** Version _____  
**QMS Testnet RPC:** https://rpc.testnet.qms.finance  
**Chain ID:** 19480  

**Signature:** ___________________________

---

**Manual Test Guide Version:** 1.0  
**Last Updated:** 2025-01-29  
**Corresponds to:** Phase 10 Report
