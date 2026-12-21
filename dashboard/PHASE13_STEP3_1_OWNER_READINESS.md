# Phase 13 — Step 3.1: Owner Address & Final Readiness Check

**Date:** 2024-12-16  
**Network:** QMS Testnet 2  
**RPC:** https://rpc.testnet.qms.finance  
**Explorer:** https://testnet.qmsscan.io  
**Safety Mode:** Read-only. No transactions broadcast. No private keys requested. No MetaMask triggered.

---

## ⚠️ SAFETY CONFIRMATION

| Constraint | Observed |
|---|---|
| Contracts deployed | ❌ NO |
| Transactions broadcast | ❌ NO |
| Private keys or seed phrases requested | ❌ NO |
| MetaMask signing triggered | ❌ NO |
| Owner address assumed or fabricated | ❌ NO — supplied explicitly by user |
| Source files or compilation artifacts modified | ❌ NO |

---

## 1. OWNER ADDRESS VALIDATION

**Supplied by user:** `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3`  
**Source:** Explicitly provided in Phase 13 Step 3.1 prompt

### 1.1 Format Checks

| Check | Expected | Result | Status |
|---|---|---|---|
| Starts with `0x` | Yes | Yes | ✅ PASS |
| Total length | 42 characters | 42 | ✅ PASS |
| Hex characters only (after 0x) | 40 hex chars | ✅ | ✅ PASS |
| Non-zero address | Not `0x000...000` | Confirmed | ✅ PASS |
| EIP-55 checksum | Valid mixed-case | VALID | ✅ PASS |

**EIP-55 verification method:** `viem.getAddress()` — recomputes the keccak256-based checksum and confirmed the supplied casing matches exactly.

**Address format: ✅ FULLY VALID**

### 1.2 MetaMask Ownership

> ⚠️ **NOT INDEPENDENTLY VERIFIABLE from this environment.**  
> MetaMask's `eth_accounts` RPC method is only accessible from a browser context. This server-side environment cannot query which account is currently connected.

**User assertion required:** Please confirm that `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` is the account currently shown as active in your MetaMask wallet, connected to **QMS Testnet 2 (Chain ID 19480)**.

This check is **non-blocking** — the address format and on-chain data are fully verified.

---

## 2. LIVE RPC VERIFICATION

All calls executed via `curl --data-binary @file` with ascii-encoded JSON request bodies.  
**Endpoint:** `https://rpc.testnet.qms.finance`

### 2.1 eth_chainId

```
Request:  {"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}
Response: {"id":1,"jsonrpc":"2.0","result":"0x4c18"}
```

| Field | Value | Expected | Match |
|---|---|---|---|
| Hex | `0x4c18` | `0x4c18` | ✅ |
| Decimal | **19480** | 19480 | ✅ |
| Network | QMS Testnet 2 | QMS Testnet 2 | ✅ |

**Status: ✅ VERIFIED**

---

### 2.2 eth_getBalance

```
Request:  {"jsonrpc":"2.0","method":"eth_getBalance",
           "params":["0x575D7EF206B5649b1185034C74f9fBE61b0B00B3","latest"],"id":3}
Response: {"id":3,"jsonrpc":"2.0","result":"0x8ac7230489e80000"}
```

| Field | Value |
|---|---|
| Raw hex | `0x8ac7230489e80000` |
| Wei | 10,000,000,000,000,000,000 |
| **QMS** | **10.0 QMS** |

**Status: ✅ VERIFIED — balance confirmed on-chain**

---

### 2.3 eth_getTransactionCount

```
Request:  {"jsonrpc":"2.0","method":"eth_getTransactionCount",
           "params":["0x575D7EF206B5649b1185034C74f9fBE61b0B00B3","latest"],"id":4}
Response: {"id":4,"jsonrpc":"2.0","result":"0x0"}
```

| Field | Value |
|---|---|
| Raw hex | `0x0` |
| Decimal | **0** |
| Meaning | Account has never sent a transaction |
| Deployment nonce | **0x0** (this will be the nonce for the deployment tx) |

**Status: ✅ VERIFIED**

---

### 2.4 eth_gasPrice

```
Request:  {"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":2}
Response: {"id":2,"jsonrpc":"2.0","result":"0x5f5e10e"}
```

| Field | Value |
|---|---|
| Raw hex | `0x5f5e10e` |
| Wei | 100,000,014 |
| **Gwei** | **0.1000 Gwei** |

**Status: ✅ VERIFIED**

---

## 3. DEPLOYMENT COST CALCULATION

Based on live RPC data fetched above and the gas estimate from Phase 13 Step 3.

| Item | Value |
|---|---|
| Base gas estimate | 494,821 gas (from `eth_estimateGas`, Step 3) |
| Safety margin | +50% |
| **Gas limit** | **742,232 gas (`0xB5358`)** |
| Gas price | 100,000,014 Wei (0.1 Gwei) |
| **Total cost (Wei)** | **74,223,210,391,248** |
| **Total cost (Gwei)** | **~74,223 Gwei** |
| **Total cost (QMS)** | **~0.0000742 QMS** |
| Wallet balance | **10.0 QMS** |
| Minimum recommended | 0.001 QMS |
| Balance sufficient | ✅ **YES** |
| Safety headroom | **~134,728× over estimated cost** |

**Cost check: ✅ PASS — balance is vastly sufficient**

---

## 4. CONSTRUCTOR ABI ENCODING

### 4.1 Constructor Definition (from compilation-result.json)
```json
{
  "type": "constructor",
  "stateMutability": "nonpayable",
  "inputs": [
    { "name": "_owner", "type": "address", "internalType": "address" }
  ]
}
```

### 4.2 ABI Encoding

**Type:** `address` → ABI-encoded as a 32-byte left-padded word

```
Owner address:    0x575D7EF206B5649b1185034C74f9fBE61b0B00B3
Strip 0x:            575d7ef206b5649b1185034c74f9fbe61b0b00b3  (40 chars)
Left-pad to 64:  000000000000000000000000575d7ef206b5649b1185034c74f9fbe61b0b00b3
                 ├── 24 zero chars (12 zero bytes) ──┤├── 40 hex chars (20 bytes) ──┤
```

**Encoded argument:**
```
000000000000000000000000575d7ef206b5649b1185034c74f9fbe61b0b00b3
```

**Length:** 64 hex chars = 32 bytes ✅

### 4.3 Deployment Data Construction

```
tx.data = 0x  +  [creation bytecode]  +  [ABI-encoded owner]
        = 0x  +  4216 hex chars        +  64 hex chars
        = 4282 chars total
        = 2140 bytes
```

**Tail verification** (last 64 chars of `tx.data`):
```
Actual:   000000000000000000000000575d7ef206b5649b1185034c74f9fbe61b0b00b3
Expected: 000000000000000000000000575d7ef206b5649b1185034c74f9fbe61b0b00b3
Match:    ✅ YES
```

**ABI encoding: ✅ VERIFIED — appended correctly to creation bytecode**

---

## 5. COMPLETE TRANSACTION FIELDS

The transaction that will be **prepared and shown for approval, but NOT broadcast** until explicit user confirmation:

| Field | Value | Notes |
|---|---|---|
| `from` | `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` | Owner EOA |
| `to` | *(omitted)* | Contract creation — no recipient |
| `data` | `0x60a06040...` + `000...575d...00b3` | Bytecode (2108 B) + constructor arg (32 B) |
| `gas` | `0xB5358` (742,232) | Base 494,821 + 50% margin |
| `gasPrice` | `0x5f5e10e` (0.1 Gwei) | Live from RPC |
| `value` | `0x0` | No QMS sent with deployment |
| `chainId` | `0x4C18` (19480) | QMS Testnet 2 — verified |
| `nonce` | `0x0` | Confirmed via `eth_getTransactionCount` |

**Transaction structure: ✅ COMPLETE AND VERIFIED**

---

## 6. VERIFICATION MATRIX

| # | Check | Method | Result | Status |
|---|---|---|---|---|
| 1 | Address starts with 0x | String check | ✅ | ✅ PASS |
| 2 | Address length = 42 chars | String check | 42 | ✅ PASS |
| 3 | Address is valid hex | Regex | ✅ | ✅ PASS |
| 4 | Address is non-zero | Equality check | ✅ | ✅ PASS |
| 5 | EIP-55 checksum valid | viem.getAddress | ✅ VALID | ✅ PASS |
| 6 | Chain ID = 19480 | eth_chainId (live) | 19480 | ✅ PASS |
| 7 | Balance fetched | eth_getBalance (live) | 10.0 QMS | ✅ PASS |
| 8 | Balance ≥ 0.001 QMS | Comparison | 10.0 ≥ 0.001 | ✅ PASS |
| 9 | Nonce fetched | eth_getTransactionCount (live) | 0 | ✅ PASS |
| 10 | Gas price fetched | eth_gasPrice (live) | 0.1 Gwei | ✅ PASS |
| 11 | Deployment cost calculated | Arithmetic | 0.0000742 QMS | ✅ PASS |
| 12 | ABI encoding correct | Manual + tail check | 64-char padded word | ✅ PASS |
| 13 | Encoding appended to bytecode | Tail verification | Exact match | ✅ PASS |
| 14 | tx.data total length | Calculation | 4282 chars / 2140 B | ✅ PASS |
| 15 | All tx fields defined | Field audit | 8 fields complete | ✅ PASS |
| 16 | No transaction broadcast | Audit | ✅ Confirmed | ✅ PASS |
| 17 | No private key requested | Audit | ✅ Confirmed | ✅ PASS |
| 18 | MetaMask ownership verified | eth_accounts | **NOT VERIFIABLE** | ⚠️ UNRESOLVABLE |

**Passed:** 17 / 18  
**Unresolvable:** 1 / 18 (MetaMask browser-only — non-blocking)  
**Failed:** 0 / 18

---

## 7. UNRESOLVED CHECKS

| ID | Check | Reason | Blocking? |
|---|---|---|---|
| `METAMASK_OWNERSHIP` | Confirm address matches connected MetaMask account | `eth_accounts` only accessible in browser context | **NO** |

**Action required from user:**  
Open MetaMask → confirm the active account is `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` → confirm it is connected to **QMS Testnet 2** (Chain ID 19480).

---

## 8. ML-DSA AUTHORIZATION REMINDER

> ⚠️ The deployed contract does **NOT** verify ML-DSA-44 signatures on-chain.  
>
> - **On-chain (ECDSA):** Only `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` can call `execute()`, `registerPublicKey()`, and `transferOwnership()`. This is enforced via the `onlyOwner` modifier (`msg.sender == owner`).  
> - **Browser-side (ML-DSA-44):** Signatures are verified using `@noble/post-quantum` before the transaction is submitted. The contract stores `keccak256(mlDsaSig)` in the `OperationExecuted` event for independent off-chain audit.  
> - **Gas limit:** A pure-Solidity ML-DSA-44 verifier requires 50–200M gas; QMS Testnet block limit is 36M gas.

---

## FINAL STATUS

**Step 3.1 Verdict: ✅ PASS WITH ONE UNRESOLVABLE CHECK**

| Category | Result |
|---|---|
| Owner address format | ✅ PASS |
| EIP-55 checksum | ✅ PASS |
| Chain ID (live) | ✅ PASS — 19480 |
| Balance (live) | ✅ PASS — 10.0 QMS |
| Nonce (live) | ✅ PASS — 0 |
| Gas price (live) | ✅ PASS — 0.1 Gwei |
| Deployment cost | ✅ PASS — ~0.0000742 QMS |
| Constructor ABI encoding | ✅ PASS — verified |
| Transaction fields | ✅ PASS — all 8 fields defined |
| MetaMask ownership | ⚠️ UNRESOLVABLE — user must confirm visually |

---

## WHAT HAPPENS NEXT

**Deployment is ready to proceed, but is BLOCKED pending your explicit approval.**

Before approving, please confirm:

1. ✅ `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` is your MetaMask account
2. ✅ MetaMask is connected to QMS Testnet 2 (Chain ID 19480)
3. ✅ You understand this address will be the sole owner of the deployed contract
4. ✅ You understand ML-DSA verification is browser-side only
5. ✅ You understand this is an **EXPERIMENTAL** testnet deployment

**To proceed to Step 4 (transaction preparation and deployment), reply:**  
> *"Approved. Deploy the contract."*

No transaction will be broadcast until that explicit approval is given.

---

*Phase 13 Step 3.1 | QMS Finance Hybrid Post-Quantum Wallet | Read-only verification*
