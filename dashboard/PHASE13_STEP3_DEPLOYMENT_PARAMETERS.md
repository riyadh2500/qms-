# Phase 13 — Step 3: Constructor & Deployment Parameters Verification

**Date:** 2024-12-16  
**Network:** QMS Testnet 2  
**Purpose:** Verify all deployment parameters before preparing the transaction  
**Safety Mode:** Read-only. No transactions broadcast. No private keys requested.

---

## ⚠️ SAFETY CONFIRMATION

| Constraint | Status |
|---|---|
| Contracts deployed | ❌ NO |
| Transactions broadcast | ❌ NO |
| Private keys or seed phrases requested | ❌ NO |
| MetaMask signing triggered | ❌ NO |
| Owner address assumed or fabricated | ❌ NO |
| Source files or artifacts modified | ❌ NO |

---

## 1. COMPILATION ARTIFACTS

**Source:** `compilation-result.json`

| Field | Value | Status |
|---|---|---|
| Compiler | 0.8.26+commit.8a97fa7a.Emscripten.clang | ✅ VERIFIED |
| EVM version | shanghai | ✅ VERIFIED |
| Optimizer | enabled, 200 runs | ✅ VERIFIED |
| Creation bytecode | 4,218 chars (2,108 bytes) | ✅ VERIFIED |
| Deployed bytecode | 3,816 chars (1,907 bytes) | ✅ VERIFIED |
| Contract size | 1,907 bytes = 7.8% of 24KB limit | ✅ VERIFIED |

---

## 2. CONSTRUCTOR ABI INSPECTION

**Raw ABI entry:**
```json
{
  "type": "constructor",
  "stateMutability": "nonpayable",
  "inputs": [
    {
      "name": "_owner",
      "type": "address",
      "internalType": "address"
    }
  ]
}
```

| Field | Value | Status |
|---|---|---|
| Type | constructor | ✅ |
| Inputs | 1 | ✅ |
| Input name | `_owner` | ✅ |
| Input type | `address` (20 bytes) | ✅ |
| stateMutability | nonpayable (no ETH required) | ✅ |

**Zero-address guard in source:**
```solidity
constructor(address _owner) {
    if (_owner == address(0)) revert ZeroAddress();
    owner = _owner;
    chainId = block.chainid;
}
```
Attempting to deploy with `0x0000...0000` will revert on-chain. ✅

---

## 3. OWNER ADDRESS

> ⚠️ **REQUIRED — NOT YET PROVIDED**

The owner address is a mandatory constructor argument. It has not been set. It will not be assumed, generated, or fabricated.

**Validation rules (applied when address is provided):**

| Rule | Requirement |
|---|---|
| Format | Must start with `0x` |
| Length | Exactly 42 characters (`0x` + 40 hex chars) |
| Non-zero | Must NOT be `0x0000000000000000000000000000000000000000` |
| Checksum | Accepts EIP-55 checksummed or lowercase form |
| Key access | User must hold the private key for this address |
| Network | Must be connected to MetaMask on Chain ID 19480 |
| Balance | Must hold ≥ 0.001 QMS |

**MetaMask verification step** (when address is provided):  
The supplied address will be compared against the account reported by `eth_accounts` from the connected wallet. This is a **read-only** check — no signing or transaction will be triggered.

---

## 4. LIVE RPC VERIFICATION

All calls executed via `curl` with file-based JSON bodies (ascii encoding).  
**Endpoint:** `https://rpc.testnet.qms.finance`

### 4.1 eth_chainId

```
Request:  {"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}
Response: {"id":1,"jsonrpc":"2.0","result":"0x4c18"}
```

| Field | Value | Expected | Match |
|---|---|---|---|
| Hex result | `0x4c18` | `0x4c18` | ✅ |
| Decimal | 19480 | 19480 | ✅ |
| Network | QMS Testnet 2 | QMS Testnet 2 | ✅ |

**Status:** ✅ VERIFIED

### 4.2 eth_blockNumber

```
Request:  {"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":2}
Response: {"id":2,"jsonrpc":"2.0","result":"0x225a2"}
```

| Field | Value |
|---|---|
| Hex result | `0x225a2` |
| Decimal | 140,706 |
| Network state | Active — blocks are being produced |

**Status:** ✅ VERIFIED — network is live

### 4.3 eth_gasPrice

```
Request:  {"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":3}
Response: {"id":3,"jsonrpc":"2.0","result":"0x5f5e10e"}
```

| Field | Value |
|---|---|
| Hex result | `0x5f5e10e` |
| Wei | 100,000,014 |
| Gwei | 0.1000 Gwei |

**Status:** ✅ VERIFIED

### 4.4 eth_estimateGas

Estimation used a non-zero placeholder owner (`0x0000...0001`) to exercise the full constructor path without reverting on the zero-address check. This is a **gas estimate only** — no deployment occurred.

```
Request:
  method: eth_estimateGas
  from:   0x0000000000000000000000000000000000000001
  data:   0x[CREATION_BYTECODE_2108_BYTES][PLACEHOLDER_0x...0001_PADDED_32_BYTES]

Response: {"id":4,"jsonrpc":"2.0","result":"0x78ce5"}
```

| Field | Value |
|---|---|
| Hex result | `0x78ce5` |
| Decimal | 494,821 gas |
| With 50% safety margin | 742,232 gas |
| Gas limit hex (for tx) | `0xB5358` |

**Status:** ✅ VERIFIED — gas estimate obtained from live network

---

## 5. ABI ENCODING OF CONSTRUCTOR ARGUMENT

**Input type:** `address` (Solidity) → ABI-encodes as a 32-byte word (left-padded)

**Encoding scheme:**
```
Encoding = 0x + "00" * 12 + ownerAddress[2:]
         = 0x + 24 zero characters + 40 hex chars of owner address
         = 0x + 64 hex chars total (32 bytes)
```

**Example (illustrative only — not the actual owner address):**
```
Owner input:  0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb
ABI-encoded:  0x000000000000000000000000742d35Cc6634C0532925a3b844Bc9e7595f0bEb
```

**Deployment `data` field construction:**
```
tx.data = creation_bytecode + abi_encoded_owner
        = 4,216 hex chars    + 64 hex chars
        = 4,280 hex chars (2,140 bytes)
        = "0x" + 4,280 chars  → 4,282 chars total in the field
```

| Component | Hex chars | Bytes |
|---|---|---|
| Creation bytecode | 4,216 | 2,108 |
| Constructor argument | 64 | 32 |
| **Total** | **4,280** | **2,140** |

**Status:** ✅ STRUCTURE VERIFIED — awaiting actual owner address to finalize

---

## 6. DEPLOYMENT COST ESTIMATE

Based on live RPC data fetched in Step 3.

| Item | Value |
|---|---|
| Base gas estimate | 494,821 gas |
| Safety margin | +50% |
| Gas limit (tx field) | 742,232 gas (`0xB5358`) |
| Gas price | 100,000,014 Wei (0.1 Gwei) |
| **Total cost (Wei)** | **74,223,210,391,248 Wei** |
| **Total cost (Gwei)** | **74,223.21 Gwei** |
| **Total cost (QMS)** | **~0.0000742 QMS** |
| Recommended minimum balance | **0.001 QMS** |

> 0.001 QMS provides ~13× headroom above the estimated cost. Any standard testnet faucet allocation will be sufficient.

---

## 7. WALLET BALANCE CHECK

**Status:** ⚠️ PENDING OWNER ADDRESS

`eth_getBalance` will be called as follows once the owner address is supplied:

```json
{
  "jsonrpc": "2.0",
  "method":  "eth_getBalance",
  "params":  ["[OWNER_ADDRESS]", "latest"],
  "id":      5
}
```

The result will be compared against the minimum required balance of `0.000074 QMS` and the recommended balance of `0.001 QMS`. If balance is insufficient, deployment will be blocked until the wallet is funded.

---

## 8. FULL TRANSACTION STRUCTURE

The deployment transaction that will be **prepared but NOT broadcast** until explicit user approval:

```json
{
  "from":     "[USER_EOA_ADDRESS — required]",
  "to":       null,
  "data":     "0x[CREATION_BYTECODE_4216][ENCODED_OWNER_64]",
  "gas":      "0xB5358",
  "gasPrice": "0x5f5e10e",
  "value":    "0x0",
  "chainId":  "0x4C18",
  "nonce":    "[eth_getTransactionCount at deployment time]"
}
```

| Field | Value | Notes |
|---|---|---|
| `from` | Pending user input | Must match MetaMask connected account |
| `to` | `null` | Contract creation — no recipient |
| `data` | bytecode + encoded owner | 4,282 chars total |
| `gas` | `0xB5358` = 742,232 | 50% over estimate |
| `gasPrice` | `0x5f5e10e` = 0.1 Gwei | Live value from RPC |
| `value` | `0x0` | No QMS sent with deployment |
| `chainId` | `0x4C18` = 19480 | QMS Testnet 2 — verified |
| `nonce` | Fetched at deploy time | `eth_getTransactionCount(owner, "latest")` |

---

## 9. VERIFICATION MATRIX

| # | Check | Method | Result | Status |
|---|---|---|---|---|
| 1 | Compilation artifacts loaded | File read | ✅ Valid | ✅ PASS |
| 2 | Compiler version = 0.8.26 | JSON parse | 0.8.26 | ✅ PASS |
| 3 | EVM version = shanghai | JSON parse | shanghai | ✅ PASS |
| 4 | Optimizer enabled, 200 runs | JSON parse | true, 200 | ✅ PASS |
| 5 | Constructor found in ABI | ABI search | Found | ✅ PASS |
| 6 | Constructor has 1 address input | ABI parse | 1 input, type=address | ✅ PASS |
| 7 | Zero-address guard in source | Source grep | `revert ZeroAddress()` | ✅ PASS |
| 8 | Chain ID verified via RPC | eth_chainId | 19480 ✅ | ✅ PASS |
| 9 | Network is active (blocks) | eth_blockNumber | 140,706 | ✅ PASS |
| 10 | Gas price fetched | eth_gasPrice | 0.1 Gwei | ✅ PASS |
| 11 | Gas estimate obtained | eth_estimateGas | 494,821 | ✅ PASS |
| 12 | Deployment data structure correct | Calculation | 4,280 hex = 2,140 bytes | ✅ PASS |
| 13 | No library placeholders in bytecode | Search | None found | ✅ PASS |
| 14 | Contract size within EVM limit | Comparison | 1,907 B < 24,576 B | ✅ PASS |
| 15 | Owner address provided | User input | **NOT PROVIDED** | ⚠️ PENDING |
| 16 | Owner address format valid | Regex check | Pending | ⚠️ PENDING |
| 17 | Owner address non-zero | Equality check | Pending | ⚠️ PENDING |
| 18 | Wallet balance checked | eth_getBalance | Pending | ⚠️ PENDING |
| 19 | Balance ≥ 0.001 QMS | Comparison | Pending | ⚠️ PENDING |
| 20 | No transaction broadcast | Audit | ✅ Confirmed | ✅ PASS |
| 21 | No private key requested | Audit | ✅ Confirmed | ✅ PASS |

**Passed:** 16 / 21  
**Pending (user action):** 5 / 21  
**Failed:** 0 / 21

---

## 10. LIMITATIONS & NOTES

### MetaMask Verification
The owner address cannot be verified against a connected MetaMask wallet from this environment — MetaMask runs exclusively in the browser. When you provide the owner address, you are confirming it is the account currently connected in MetaMask on QMS Testnet 2 (Chain ID 19480).

### ML-DSA Authorization Model (reminder)
> ⚠️ **The deployed contract does NOT verify ML-DSA-44 signatures on-chain.**  
> On-chain ECDSA authorization (MetaMask, `msg.sender == owner`) controls execution.  
> ML-DSA-44 signatures are verified **browser-side** using `@noble/post-quantum`.  
> The keccak256 hash of each ML-DSA signature is stored on-chain via `OperationExecuted` events for independent off-chain audit.

---

## FINAL STATUS

**Step 3 Verdict: ✅ PASS WITH WARNINGS**

| Category | Result |
|---|---|
| Network connectivity | ✅ PASS — QMS Testnet 2 live (block 140,706) |
| Chain ID | ✅ PASS — 19480 confirmed |
| Gas price | ✅ PASS — 0.1 Gwei |
| Gas estimate | ✅ PASS — 494,821 gas (742,232 with margin) |
| Deployment cost | ✅ PASS — ~0.0000742 QMS |
| Deployment data structure | ✅ PASS — 4,280 hex chars (2,140 bytes) |
| Security constraints | ✅ PASS — no keys, no tx, no signing |
| Owner address | ⚠️ PENDING — must be provided by user |
| Wallet balance | ⚠️ PENDING — requires owner address first |

**Deployment is BLOCKED until:**

1. ⚠️ **You provide your owner EOA address** (the MetaMask account you will use to control this contract)
2. ⚠️ **Wallet balance is verified** ≥ 0.001 QMS via `eth_getBalance`
3. ⚠️ **You give explicit deployment approval**

No transaction will be prepared, signed, or broadcast until all three conditions are met.

---

*Phase 13 Step 3 | QMS Finance Hybrid Post-Quantum Wallet | Read-only verification*
