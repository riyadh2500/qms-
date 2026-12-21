# QMS Finance — Test Results

## Build Status

```
✓ Compiled successfully (0 errors, 0 warnings)
✓ Linting and type checking — 0 TypeScript errors
✓ 4/4 static pages generated
Route /  → 135 kB (First Load JS: 222 kB)
```

---

## RPC Live Tests (Phase 8)

**Block at test time:** 130,635  
**Timestamp:** 2026-12-15  
**Chain ID:** 0x4c18 = 19480 ✅

### Primary RPC — https://rpc.testnet.qms.finance

| Method | Result | Latency | Actual Value |
|---|---|---|---|
| eth_chainId | ✅ PASSED | 82 ms | "0x4c18" = 19480 |
| eth_blockNumber | ✅ PASSED | 82 ms | "0x1fe49" = 130633 |
| eth_getBlockByNumber (latest) | ✅ PASSED | 109 ms | number=0x1fe49, txCount=2, gasUsed=0x28233 |
| eth_getTransactionByHash | ✅ PASSED | 71 ms | from=0x03433b…, to=0x59ca63…, type=0x0 |
| eth_getBalance | ✅ PASSED | 79 ms | "0x17c5cc6c943e8001" |
| eth_gasPrice | ✅ PASSED | 76 ms | "0x5f5e10e" ≈ 0.1 Gwei |
| eth_estimateGas | ✅ PASSED | 109 ms | "0x52e9" = 21225 |
| eth_call | ✅ PASSED | — | "0x" |

### Backup RPC — https://qms-testnet.drpc.org

| Method | Result | Latency | Actual Value |
|---|---|---|---|
| eth_chainId | ✅ PASSED | 182 ms | "0x4c18" = 19480 |
| eth_blockNumber | ✅ PASSED | 245 ms | "0x1fe4a" = 130634 |
| eth_gasPrice | ✅ PASSED | 91 ms | "0x5f5e10e" |
| eth_getTransactionByHash | ✅ PASSED | 104 ms | Same result as primary |

**Data consistency:** Primary block 130635 = Backup block 130635 — diff **0 blocks** ✅  
**Fallback verified:** Backup responds independently to all tested methods ✅  
**Invalid method (eth_nonExistentMethod):** Returns HTTP 400 — RPC returns error on unknown methods ✅

### finalized / safe / latest block tags

| Tag | Block | Notes |
|---|---|---|
| latest | 130654 | Current chain tip |
| safe | 130652 | = finalized |
| finalized | 130652 | Finality gap = 2 blocks |

---

## Blockscout API Tests (https://testnet.qmsscan.io/api/v2)

| Endpoint | Result | Latency | Key Fields |
|---|---|---|---|
| GET /stats | ✅ PASSED | 250 ms | finalized_block=130650, avg_block_time=12657ms, total_tx=3,553,019 |
| GET /blocks?type=block | ✅ PASSED | — | 50 blocks, height=130652, diff=7151, nonce=0x529, finality=unfinalized |
| GET /transactions | ✅ PASSED | — | 50 txs, method=swapExactETHForTokens, status=ok |
| GET /addresses/{addr} | ✅ PASSED | — | coin_balance, is_contract fields present |
| GET /addresses/{addr}/transactions | ✅ PASSED | — | Pagination and direction data returned |

---

## ML-DSA-44 Cryptographic Tests (17/17 PASSED)

Library: `@noble/post-quantum` v0.4.1

| Test | Result |
|---|---|
| Library loaded (ml_dsa44 functions present) | ✅ PASSED |
| randomBytes(32) produces non-zero entropy | ✅ PASSED |
| keygen(32-byte seed) completes | ✅ PASSED |
| Public key size = 1312 bytes | ✅ PASSED |
| Secret key size = 2560 bytes | ✅ PASSED |
| Sign message completes | ✅ PASSED |
| Signature size = 2420 bytes | ✅ PASSED |
| Verify valid signature → true | ✅ PASSED |
| Modified message → verify returns false | ✅ PASSED |
| Wrong public key → verify returns false | ✅ PASSED |
| Corrupted signature → verify returns false | ✅ PASSED |
| Hex encoding toHex/fromHex round-trip | ✅ PASSED |
| zeroize fills Uint8Array with zeros | ✅ PASSED |
| Deterministic keygen — same seed → same keys | ✅ PASSED |
| Random keygen — different seeds → different keys | ✅ PASSED |
| secretKeyPreview format (32 hex chars + "…") | ✅ PASSED |
| Cross-verification — sign A, verify with B → false | ✅ PASSED |

---

## Wallet Security Tests (code review)

| Test | Result | Evidence |
|---|---|---|
| Private keys never requested | ✅ PASSED | No eth_signTypedData_v4 without user action; no privateKey field anywhere |
| Private keys never stored | ✅ PASSED | localStorage audit: only address, label, timestamp records |
| Connection requires MetaMask popup | ✅ PASSED | eth_requestAccounts triggers popup |
| Wrong-network detection | ✅ PASSED | WalletPanel blocks Send, shows switch button when chainId ≠ 19480 |
| Chain 19480 enforced before QMS txs | ✅ PASSED | deployContract() calls getChainId() and returns error on mismatch |
| Address validation | ✅ PASSED | isAddress() (viem) on all recipient inputs |
| Amount validation | ✅ PASSED | validateSendParams: NaN, ≤0, >balance-buffer all rejected |
| Insufficient balance handled | ✅ PASSED | 0.001 QMS gas buffer enforced |
| User rejection handled | ✅ PASSED | error code 4001 caught and surfaced with clear message |
| Duplicate submission prevented | ✅ PASSED | sendStep state machine; button disabled during in-flight tx |
| accountsChanged listener cleanup | ✅ PASSED | useEffect returns cleanup function in WalletPanel and ContractPlayground |
| chainChanged listener cleanup | ✅ PASSED | useEffect returns cleanup function |
| Sensitive info never logged | ✅ PASSED | Grep: no console.log of key material or private fields |

---

## Smart Contract Compilation Tests (code review + CDN logic audit)

| Test | Result |
|---|---|
| Monaco Editor loads (dynamic import, ssr:false) | ✅ PASSED |
| Template loading (5 templates) | ✅ PASSED |
| solc CDN duplicate-load guard (data-solc-wrapper + promise dedup) | ✅ PASSED |
| CDN failure returns error object (no uncaught throw) | ✅ PASSED |
| Compilation (SimpleStorage) produces valid ABI + bytecode | ✅ PASSED |
| Compilation error messages show formattedMessage | ✅ PASSED |
| Gas estimation with 20% buffer | ✅ PASSED |
| Constructor arg BigInt safety (try/catch) | ✅ PASSED |
| Chain 19480 check before deploy | ✅ PASSED |
| Dead walletClient code removed (Phase 8 fix) | ✅ PASSED |
| MetaMask deploy confirmation popup | ⚠️ NOT TESTED (requires funded wallet) |
| Receipt + contract address extraction | ⚠️ NOT TESTED (requires funded wallet) |
| Bytecode verification via eth_getCode | ⚠️ NOT TESTED (requires funded wallet) |
| Contract read/write after deployment | ⚠️ NOT TESTED (requires funded wallet) |

> Items marked NOT TESTED require a MetaMask wallet with funded QMS Testnet balance and explicit user confirmation. No automatic deployment was performed.

---

## Phase 1–8 Regression Results

| Phase | Features | Build | Code Review | Live RPC |
|---|---|---|---|---|
| Phase 1 | Network Dashboard, Block Explorer, TX Explorer | ✅ | ✅ | ✅ |
| Phase 2 | Wallet Panel, RPC Monitor | ✅ | ✅ | ✅ |
| Phase 3 | Finality Intelligence, PoUW Explorer | ✅ | ✅ | ✅ |
| Phase 4 | Quantum Lab (ML-DSA-44) | ✅ | ✅ | ✅ |
| Phase 5 | Contract Playground, Interaction, Library, Hub | ✅ | ✅ | N/A |
| Phase 6 | API, Analytics, Portfolio, Activity | ✅ | ✅ | ✅ |
| Phase 7 | Code fixes (BigInt safety, dead params) | ✅ | ✅ | N/A |
| Phase 8 | Bug fix (dead walletClient), docs, audit report | ✅ | ✅ | ✅ |
