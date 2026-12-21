# Phase 13 — Step 4: Deployment Transaction

**Date:** 2026-12-16  
**Network:** QMS Testnet 2 (Chain ID 19480)  
**Owner:** `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3`  
**Status:** ✅ APPROVED — awaiting MetaMask broadcast

---

## Explicit Approval Record

> *"I confirm that my MetaMask account is 0x575D7EF206B5649b1185034C74f9fBE61b0B00B3 and I am connected to QMS Testnet 2 (Chain ID 19480). I understand this is an experimental testnet deployment. I explicitly approve deploying PQSmartAccount with this owner address."*

---

## Fresh RPC Readings at Deployment Time

| Call | Raw Response | Decoded |
|---|---|---|
| `eth_getTransactionCount` (pending) | `"0x0"` | Nonce = **0** |
| `eth_gasPrice` | `"0x5f5e10e"` | **0.1 Gwei** |
| `eth_blockNumber` | `"0x225d4"` | Block **140,756** |
| `eth_estimateGas` (actual owner) | `"0x78dbf"` | **495,039 gas** |

> Gas estimate used the **actual owner address** `0x575D...00B3`, not the placeholder from Step 3.

---

## Final Transaction Object

```json
{
  "from":     "0x575D7EF206B5649b1185034C74f9fBE61b0B00B3",
  "to":       null,
  "nonce":    "0x0",
  "gasPrice": "0x5f5e10e",
  "gas":      "0xB549F",
  "value":    "0x0",
  "chainId":  "0x4C18",
  "data":     "0x60a0604052...000...575d7ef206b5649b1185034c74f9fbe61b0b00b3"
}
```

| Field | Value | Meaning |
|---|---|---|
| `from` | `0x575D7EF206B5649b1185034C74f9fBE61b0B00B3` | Your MetaMask account |
| `to` | *(omitted)* | Contract creation — no recipient address |
| `nonce` | `0x0` | First transaction from this account |
| `gasPrice` | `0x5f5e10e` = 100,000,014 Wei | 0.1 Gwei — live from RPC |
| `gas` | `0xB549F` = 742,559 | 495,039 × 1.5 safety margin |
| `value` | `0x0` | No QMS sent with deployment |
| `chainId` | `0x4C18` = 19480 | QMS Testnet 2 — verified |
| `data` | 4,282 chars / 2,140 bytes | Bytecode + ABI-encoded owner |

---

## Transaction Data Breakdown

```
tx.data = 0x
        + [creation bytecode]       4,216 hex chars  (2,108 bytes)
        + [ABI-encoded owner]           64 hex chars  (   32 bytes)
        ─────────────────────────────────────────────────────────
        Total:                      4,282 chars       (2,140 bytes)
```

**ABI encoding of `_owner`:**
```
Input:   0x575D7EF206B5649b1185034C74f9fBE61b0B00B3
Encoded: 000000000000000000000000575d7ef206b5649b1185034c74f9fbe61b0b00b3
         ├── 24 zero chars (12 bytes) ──┤├────── 40 hex chars (20 bytes) ──────┤
```

Full data hex is in `deployment-tx-data.txt`.

---

## Deployment Cost

| Item | Value |
|---|---|
| Gas estimate (actual owner) | 495,039 |
| Gas limit (+50%) | **742,559 (`0xB549F`)** |
| Gas price | 0.1 Gwei |
| **Total cost** | **~0.0000743 QMS** |
| Wallet balance | 10.0 QMS |
| Headroom | ~134,682× |

---

## How to Broadcast via MetaMask

This environment cannot sign or broadcast transactions — MetaMask runs exclusively in the browser. Use the **QMS Finance Dashboard** at `http://localhost:3000` which calls `eth_sendTransaction` through the MetaMask provider.

**Steps:**
1. Open `http://localhost:3000` in your browser
2. Connect MetaMask — confirm account `0x575D...00B3` on QMS Testnet 2
3. Click **Deploy PQSmartAccount**
4. MetaMask will show a transaction prompt — verify:
   - **To:** *(blank — contract creation)*
   - **Gas limit:** ~742,559
   - **Value:** 0 QMS
5. Click **Confirm** in MetaMask
6. Wait for 1 block confirmation (~16 seconds)
7. Copy the contract address from the transaction receipt

---

## Post-Deployment Verification Checklist

After MetaMask confirms the transaction, the following checks will be run (Phase 13 Step 5):

| # | Check | Method | Expected |
|---|---|---|---|
| 1 | Contract code exists | `eth_getCode` | Non-empty bytecode |
| 2 | `owner()` returns correct address | `eth_call` selector `8da5cb5b` | `0x575D...00B3` |
| 3 | `chainId()` returns 19480 | `eth_call` selector `9a8a0592` | `0x4c18` |
| 4 | `nonce()` returns 0 | `eth_call` selector `affed0e0` | `0x0` |
| 5 | `mlDsa44PubKeyHash()` returns 0 | `eth_call` selector `8b559c88` | `0x000...000` (not yet registered) |
| 6 | Block explorer shows verified contract | `testnet.qmsscan.io` | Contract creation tx visible |

---

## ⚠️ Important Limitations

- **ML-DSA not verified on-chain.** The contract stores `keccak256(mlDsaSig)` for off-chain audit. Browser-side `@noble/post-quantum` performs the actual ML-DSA-44 verification.
- **Single-step ownership transfer.** `transferOwnership()` has no accept step — double-check any new address before calling it.
- **No recovery mechanism.** If the owner key is lost, the contract becomes uncontrollable.
- **Experimental.** This is a testnet deployment for research and demonstration purposes only.

---

*Phase 13 Step 4 | QMS Finance Hybrid Post-Quantum Wallet*  
*Transaction prepared. Awaiting MetaMask broadcast and receipt.*
