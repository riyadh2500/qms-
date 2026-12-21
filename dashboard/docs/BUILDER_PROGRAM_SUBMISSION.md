# QMS Finance — Builder Program Submission

## Project Name
QMS Finance Dashboard

## One-Line Description
A developer-infrastructure platform for the QMS Testnet: explore blocks, deploy Solidity contracts, examine post-quantum finality, track portfolios, and understand PoUW consensus — all in the browser.

## What Problem Does This Solve?

The QMS Testnet has features that generic EVM tools do not expose:
- Proof-of-Useful-Work (QUBO-based) consensus data
- ML-DSA-44 (FIPS 204) hybrid finality signatures
- Finality gap progression and safe block tags

Developers building on QMS need a single tool that covers the full workflow: from connecting a wallet and exploring blocks to writing, compiling, deploying, and interacting with smart contracts. QMS Finance provides this.

## Technical Implementation

### Core Technologies
- **Next.js 14** (static export, runs without a server)
- **React 18 / TypeScript** (strict mode, 0 type errors)
- **viem 2.58.13** (TypeScript-native EVM library for all RPC interactions)
- **@noble/post-quantum 0.4.1** (FIPS 204 ML-DSA-44 implementation)
- **Monaco Editor 4.7.0** (browser-based Solidity IDE)
- **solc 0.8.26** (loaded from CDN at runtime — no npm dependency)
- **Recharts 2.12.7** (network analytics charts)
- **Tailwind CSS** (dark-theme design system)

### QMS Integration
All data comes from two live sources:
1. **QMS JSON-RPC** (`rpc.testnet.qms.finance`, backup: `qms-testnet.drpc.org`) — for block data, balances, gas, contract reads/writes
2. **QMSScan Blockscout v2 API** (`testnet.qmsscan.io/api/v2`) — for PoUW fields, transaction feeds, address history, token data

Both endpoints are probed live. Fallback is transparent to the user.

### Phases Completed

| Phase | Description |
|---|---|
| Phase 1 | Network Dashboard, Block Explorer, Transaction Explorer |
| Phase 2 | MetaMask Wallet integration, RPC Monitor |
| Phase 3 | Finality Intelligence, PoUW Explorer |
| Phase 4 | Quantum-Safe Wallet Lab (ML-DSA-44) |
| Phase 5 | Solidity IDE, Contract Playground, Deployed Contracts, Developer Hub |
| Phase 6 | Developer API tester, Network Analytics, Portfolio Tracker, Ecosystem Activity |
| Phase 7 | Full code audit, security review, bug fixes |
| Phase 8 | Security hardening, documentation, Builder Program preparation |

## Unique Value

### Post-Quantum Demonstration
QMS Finance is one of the only browser applications that lets a developer:
1. Generate a real FIPS 204 ML-DSA-44 key pair
2. Sign a message
3. Verify the signature
4. See clearly why standard ECDSA MetaMask wallets are not quantum-safe
5. Understand how QMS uses a hybrid ML-DSA-44 + Ed25519 signature in its finality layer

This is not marketing — the cryptographic operations use the audited `@noble/post-quantum` library with correct key sizes (1312/2560/2420 bytes) verified by automated tests.

### PoUW Visibility
No other tool shows QUBO-based PoUW data in a readable UI: winning nonce, difficulty, reward breakdown by component (miner, burnt, finalization, proof). The PoUW Explorer and PoUW Analytics sections read all these fields from Blockscout and display them with charts.

### Browser-Native Compiler
Developers can compile, deploy, and interact with Solidity contracts without installing any tools. The entire workflow runs in the browser using the official solc WASM binary.

## Test Results Summary

| Category | Tests Run | Passed | Failed | Not Tested |
|---|---|---|---|---|
| RPC methods (8 × 2 endpoints) | 16 | 16 | 0 | 0 |
| ML-DSA-44 cryptographic | 17 | 17 | 0 | 0 |
| ERC-20 token reads | 5 | 5 | 0 | 0 |
| Build / TypeScript | 1 | 1 | 0 | 0 |
| Wallet (MetaMask live) | — | — | — | Requires funded wallet |
| Smart contract deployment | — | — | — | Requires funded wallet |

All automated and testable items pass. Items requiring a funded testnet wallet are documented but not auto-executed.

## Security Posture

- Private keys: never requested, never stored, never transmitted
- All transactions: explicit MetaMask confirmation
- localStorage: public data only (addresses, ABIs, token metadata)
- No backend, no credentials, no telemetry
- Input validation on all addresses and amounts
- Chain ID 19480 enforced before every transaction

Full security analysis: `docs/SECURITY_MODEL.md`

## Limitations (Honest Disclosure)

1. **No backend** — API key management, usage statistics, and server-side rate limiting are not available. The API Access panel documents this clearly.
2. **Observation-window analytics** — Network Analytics is limited to the latest ~50 blocks/transactions from the public API. No historical indexer data is used or invented.
3. **solc CDN dependency** — Compilation requires CDN availability. Failure shows a user-visible error.
4. **ML-DSA-44 not production-grade in JS** — The Quantum Lab is a demonstration, not a production signing service. JavaScript is not constant-time.
5. **MetaMask only** — No WalletConnect or hardware wallet support yet.
6. **No testnet faucet integration** — Developers need to acquire QMS testnet tokens separately.

## Documentation

| File | Contents |
|---|---|
| `docs/PROJECT_OVERVIEW.md` | What it is, why it exists, who uses it |
| `docs/TECHNICAL_ARCHITECTURE.md` | Stack, directory structure, data flow, caching |
| `docs/QMS_INTEGRATION.md` | Network config, RPC methods, Blockscout API |
| `docs/SECURITY_MODEL.md` | Full security analysis and threat model |
| `docs/FEATURE_DOCUMENTATION.md` | All 18 views documented |
| `docs/TEST_RESULTS.md` | All test results with pass/fail/not-tested |
| `docs/BUILDER_PROGRAM_SUBMISSION.md` | This document |

## Repository

Dashboard source: `dashboard/` directory  
Technology: Next.js 14 + TypeScript, deployable on any static hosting (Vercel, Netlify, Cloudflare Pages)

## Contact

*[To be filled in by the submitting developer]*
