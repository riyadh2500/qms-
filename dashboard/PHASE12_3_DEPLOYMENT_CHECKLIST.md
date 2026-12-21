# Phase 12.3 - Deployment Checklist

**Contract:** PQSmartAccount  
**Network:** QMS Testnet 2  
**Chain ID:** 19480  
**Status:** ✅ Ready for Deployment

---

## Pre-Deployment Checklist

### ✅ Technical Verification (Complete)

- [x] Contract source code verified (146 lines)
- [x] Solidity version ^0.8.20 confirmed
- [x] All security checks passed (10/10)
- [x] Compilation successful (solc 0.8.26)
- [x] Bytecode generated (1,907 bytes deployed)
- [x] Contract size within limits (7.8% of 24 KB)
- [x] ABI generated (20 entries)
- [x] Function selectors verified (8 functions)
- [x] Constructor ABI confirmed (1 parameter: address _owner)

### ✅ Security Validation (Complete)

- [x] Owner authorization verified (3/3 checks)
- [x] Public key registration verified (3/3 checks)
- [x] Replay protection verified (6/6 checks)
- [x] Operation hash construction verified (3/3 checks)
- [x] ECDSA authorization verified (2/2 checks)
- [x] ML-DSA verification model verified (4/4 checks)
- [x] Overall security score: 21/21 (100%)

### ✅ Network Verification (Complete)

- [x] QMS Testnet 2 operational
- [x] Chain ID 19480 verified
- [x] RPC endpoint online (https://rpc.testnet.qms.finance)
- [x] Latest block: 140,330+ (active)
- [x] Block time: ~16.5 seconds (stable)
- [x] Gas price: 0.1 Gwei (stable)

### ✅ Deployment Simulation (Complete)

- [x] Gas estimation completed (494,821 gas base)
- [x] Safety margin calculated (50% → 742,231 gas)
- [x] Deployment cost estimated (0.000074 QMS)
- [x] Constructor argument encoding verified
- [x] Deployment data structure prepared

### ✅ Documentation (Complete)

- [x] PHASE12_3_DEPLOYMENT_REPORT.md created
- [x] PHASE12_3_SECURITY_RESULTS.md created
- [x] PHASE12_3_DEPLOYMENT_CHECKLIST.md created (this file)
- [x] Deployment parameters documented
- [x] Security findings documented
- [x] Post-deployment procedures documented

---

## User Responsibilities

### ⚠️ Critical: Owner Address Configuration

**Status:** ☐ PENDING USER INPUT

**Required Information:**
```
Owner EOA Address: 0x________________________________
                      (42 characters, starts with 0x)

Validation Checklist:
  ☐ Address is 0x-prefixed
  ☐ Address is 42 characters long (40 hex + 0x)
  ☐ Address is controlled by user (MetaMask wallet)
  ☐ Address is NOT 0x0000000000000000000000000000000000000000
  ☐ User has private key / seed phrase access
  ☐ Address will be used for deployment (gas payment)
  ☐ Same address recommended for owner and deployer
```

**How to Get Your Address:**
1. Open MetaMask
2. Click account name at top
3. Click "Copy address"
4. Paste here: ___________________________________________

### ⚠️ Critical: Wallet Balance Verification

**Status:** ☐ PENDING USER VERIFICATION

**Requirements:**
- Minimum Balance: ≥0.001 QMS
- Recommended Balance: ≥0.01 QMS (10x safety margin)
- Current Wallet Balance: ___________ QMS (user to verify)

**How to Check Balance:**
```bash
# Method 1: MetaMask
Open MetaMask → Check QMS balance on QMS Testnet

# Method 2: Block Explorer
Visit: https://testnet.qmsscan.io/address/[YOUR_ADDRESS]

# Method 3: RPC Call
curl -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"eth_getBalance","params":["[YOUR_ADDRESS]","latest"],"id":1}' \
  https://rpc.testnet.qms.finance
```

**If Balance is 0:**
1. Visit: https://faucet.testnet.qms.finance
2. Paste your address
3. Request test QMS
4. Wait for confirmation
5. Verify balance increased

### ⚠️ Critical: Network Configuration

**Status:** ☐ PENDING USER VERIFICATION

**MetaMask Network Settings:**
```
Network Name:       QMS Testnet 2
RPC URL:            https://rpc.testnet.qms.finance
Chain ID:           19480
Currency Symbol:    QMS
Block Explorer:     https://testnet.qmsscan.io
```

**Verification Steps:**
1. Open MetaMask
2. Click network dropdown (top)
3. Verify "QMS Testnet 2" or "QMS Testnet" is selected
4. If not found, add manually using settings above
5. Confirm Chain ID shows 19480

### ⚠️ Critical: User Understanding

**Status:** ☐ PENDING USER ACKNOWLEDGMENT

**User Must Acknowledge:**
```
☐ I understand this is an EXPERIMENTAL hybrid wallet
☐ I understand ML-DSA-44 signatures are verified in browser
☐ I understand the contract does NOT verify ML-DSA on-chain
☐ I understand this is TESTNET ONLY (no real value)
☐ I understand deployment cost is ~0.000074 QMS (~$0.00)
☐ I understand I need to register ML-DSA public key after deployment
☐ I understand I am responsible for private key security
☐ I have reviewed deployment parameters
☐ I have backed up my private key / seed phrase
☐ I explicitly approve this deployment
```

---

## Deployment Execution Checklist

### Step 1: Pre-Flight Verification

**Status:** ☐ Ready to Execute

```
☐ Owner address provided: 0x________________________________
☐ Wallet balance verified: ≥0.001 QMS
☐ MetaMask connected to QMS Testnet 2
☐ Current network Chain ID: 19480
☐ All user acknowledgments checked
☐ Browser on deployment page (localhost:3000)
```

### Step 2: Deployment Transaction

**Status:** ☐ Ready to Broadcast

**Transaction Parameters:**
```
From:        [USER_EOA_ADDRESS]
To:          null (contract creation)
Data:        0x[BYTECODE + CONSTRUCTOR_ARGS]
Gas Limit:   742,231 (0xB52E7)
Gas Price:   [Current network gas price]
Value:       0x0 (no QMS sent)
Chain ID:    0x4C18 (19480)
Nonce:       [Current account nonce]
```

**Execution Method:**
```
☐ Method selected:
   ☐ Browser-based (deployPQAccount function)
   ☐ Direct MetaMask transaction
   ☐ Hardware wallet (Ledger/Trezor)
```

### Step 3: Transaction Approval

**Status:** ☐ Awaiting User Confirmation

**MetaMask Confirmation Screen:**
```
☐ Contract interaction shown as "Contract Deployment"
☐ Gas fee displayed and acceptable
☐ Estimated time shown (~16.5 seconds)
☐ No warnings or errors shown
☐ User clicks "Confirm" button
```

### Step 4: Transaction Broadcast

**Status:** ☐ Waiting for Confirmation

**Expected Timeline:**
```
t=0s:    Transaction broadcast to network
t=1-5s:  Transaction in mempool
t=5-20s: Transaction included in block
t=20s:   Block finalized
```

**Monitoring:**
```
☐ Transaction hash received: 0x________________________________
☐ Check status: https://testnet.qmsscan.io/tx/[TX_HASH]
☐ Wait for 1 confirmation (1 block)
```

### Step 5: Deployment Verification

**Status:** ☐ Awaiting Transaction Receipt

**Transaction Receipt Verification:**
```
☐ Status: 1 (success)
☐ Contract Address: 0x________________________________
☐ Gas Used: ____________ (should be < 742,231)
☐ Block Number: ____________
☐ Block Timestamp: ____________
☐ From Address: Matches owner address
```

---

## Post-Deployment Verification Checklist

### Immediate Verification

**Status:** ☐ Deployment Confirmed

**Contract State Verification:**
```
☐ Read owner():
   Expected: [USER_EOA_ADDRESS]
   Actual:   0x________________________________
   Match:    ☐ Yes ☐ No

☐ Read chainId():
   Expected: 19480
   Actual:   ____________
   Match:    ☐ Yes ☐ No

☐ Read nonce():
   Expected: 0
   Actual:   ____________
   Match:    ☐ Yes ☐ No

☐ Read mlDsa44PubKeyHash():
   Expected: 0x0000000000000000000000000000000000000000000000000000000000000000
   Actual:   0x________________________________________________________________
   Match:    ☐ Yes ☐ No
```

**Block Explorer Verification:**
```
☐ Visit: https://testnet.qmsscan.io/address/[CONTRACT_ADDRESS]
☐ Verify: "Contract" badge visible
☐ Verify: Contract creation transaction visible
☐ Verify: Constructor parameter matches your EOA
☐ Verify: Contract bytecode visible
```

### ML-DSA-44 Public Key Registration

**Status:** ☐ Ready to Register

**Key Generation:**
```
☐ Open PQ Wallet UI (localhost:3000)
☐ Click "Generate ML-DSA-44 Keypair"
☐ Public key generated (1312 bytes)
☐ Public key hash computed (keccak256)
☐ Private key stored securely in browser memory
☐ Backup created (encrypted with password)
```

**Registration Transaction:**
```
☐ Function: registerPublicKey(bytes32 pubKeyHash)
☐ Parameter: 0x________________________________ (keccak256 of public key)
☐ Transaction approved in MetaMask
☐ Transaction confirmed (1 block)
☐ PublicKeyRegistered event emitted
```

**Registration Verification:**
```
☐ Read mlDsa44PubKeyHash():
   Expected: [COMPUTED_PUBKEY_HASH]
   Actual:   0x________________________________
   Match:    ☐ Yes ☐ No

☐ Check event log:
   Event: PublicKeyRegistered
   pubKeyHash: ________________________________
   at (timestamp): ____________
```

### Test Transaction Execution

**Status:** ☐ Ready to Test

**Test Operation:**
```
☐ Create test operation (e.g., self-transfer 0 QMS)
☐ Compute operation hash (browser)
☐ Sign with ML-DSA-44 private key (browser)
☐ Verify signature (browser)
☐ Call execute(nonce, deadline, target, calldata, mlDsaSig)
☐ Transaction approved in MetaMask
☐ Transaction confirmed
☐ OperationExecuted event emitted
```

**Execution Verification:**
```
☐ Check event log:
   Event: OperationExecuted
   nonce: ____________ (should be 0)
   target: ________________________________
   success: ☐ true ☐ false
   sigHash: ________________________________
   at (timestamp): ____________

☐ Read nonce():
   Expected: 1 (incremented after execution)
   Actual:   ____________
   Match:    ☐ Yes ☐ No

☐ Verify sigHash matches keccak256(mlDsaSig)
```

---

## Documentation & Record Keeping

### Deployment Record

**Status:** ☐ To Be Recorded After Deployment

**Deployment Information:**
```
Deployment Date:       ____________________
Deployment Time:       ____________________
Deployer Address:      0x________________________________
Contract Address:      0x________________________________
Transaction Hash:      0x________________________________________________________________
Block Number:          ____________
Gas Used:              ____________
Gas Price:             ____________ Gwei
Deployment Cost:       ____________ QMS
Compiler Version:      0.8.26+commit.8a97fa7a.Emscripten.clang
Bytecode Hash:         0x________________________________________________________________
```

**ML-DSA-44 Key Information:**
```
Public Key (hex):      0x________________________________________________________________
                          ... (1312 bytes total)
Public Key Hash:       0x________________________________________________________________
Registration Tx Hash:  0x________________________________________________________________
Registration Block:    ____________
Key Generated:         ____________________
Backup Created:        ☐ Yes ☐ No
Backup Location:       ____________________
```

**Network Information:**
```
Network:               QMS Testnet 2
Chain ID:              19480
RPC Endpoint:          https://rpc.testnet.qms.finance
Block Explorer:        https://testnet.qmsscan.io
Faucet:                https://faucet.testnet.qms.finance
```

### Configuration File Update

**Status:** ☐ To Be Updated After Deployment

**File:** `localStorage` or `.env.local`
```javascript
{
  "pqWalletAccount": {
    "contractAddress": "0x________________________________",
    "ownerEoa": "0x________________________________",
    "mlDsaPubKeyHex": "0x________________________________...",
    "mlDsaPubKeyHash": "0x________________________________",
    "registeredOnChain": true,
    "deployedAt": ____________,
    "chainId": 19480,
    "label": "My PQ Wallet"
  }
}
```

---

## Troubleshooting Guide

### Issue: Transaction Fails

**Symptoms:** Transaction reverts, status = 0

**Possible Causes:**
1. ☐ Insufficient gas limit
   - Solution: Increase gas limit to 742,231 or use MetaMask estimate

2. ☐ Wrong constructor parameter (address(0))
   - Solution: Verify owner address is not 0x0000...

3. ☐ Insufficient wallet balance
   - Solution: Get more QMS from faucet

4. ☐ Wrong network (not QMS Testnet)
   - Solution: Switch MetaMask to QMS Testnet 2 (Chain ID 19480)

5. ☐ RPC timeout
   - Solution: Retry transaction, check network status

### Issue: Gas Estimation Fails

**Symptoms:** "execution reverted" or "out of gas"

**Possible Causes:**
1. ☐ Bytecode too large (unlikely, 7.8% of limit)
   - Solution: Optimize contract (not needed for current size)

2. ☐ Constructor parameter invalid
   - Solution: Verify owner address format

3. ☐ RPC connection issue
   - Solution: Check https://status.testnet.qms.finance

### Issue: Contract Address Not Received

**Symptoms:** Transaction succeeds but no contract address

**Solution:**
1. Check transaction receipt on block explorer
2. Look for "Contract Address" field
3. If still missing, check transaction logs for "ContractCreated" event

### Issue: Owner Verification Fails

**Symptoms:** owner() returns different address

**Possible Causes:**
1. ☐ Wrong address provided during deployment
   - Solution: Deploy new contract with correct address

2. ☐ Ownership transferred after deployment
   - Solution: Check OwnershipTransferred events

---

## Final Approval

### Deployment Authorization

**I hereby authorize the deployment of PQSmartAccount contract to QMS Testnet 2:**

```
☐ All pre-deployment checks passed
☐ Owner address verified: 0x________________________________
☐ Wallet balance confirmed: ____________ QMS
☐ Network configuration verified (Chain ID 19480)
☐ All user acknowledgments completed
☐ Deployment parameters reviewed and approved
☐ Post-deployment procedures understood
☐ I explicitly approve this deployment

Authorized By: _____________________________
Date: _____________________________
Signature: _____________________________ (Electronic acknowledgment)
```

### Next Action

**Once all checklist items are completed and user approval is given:**

**DEPLOY COMMAND:**
```
User must explicitly state: "I approve deployment of PQSmartAccount"
```

**OR**

```
User provides owner address and says: "Deploy with owner address 0x..."
```

---

**Checklist Version:** 1.0  
**Created:** 2024-12-15  
**Status:** Ready for User Approval  
**Next Step:** Await user's explicit deployment command
