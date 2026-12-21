# QMS Finance — Technical Architecture

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14.2.5 (App Router, static export) |
| UI | React 18, TypeScript strict, Tailwind CSS |
| Blockchain | viem 2.58.13 (TypeScript-native EVM library) |
| Cryptography | @noble/post-quantum 0.4.1 (FIPS 204 ML-DSA-44) |
| Smart contracts | solc 0.8.26 loaded from CDN at runtime |
| Code editor | Monaco Editor 4.7.0 (VS Code engine) |
| Charts | Recharts 2.12.7 |
| Wallet | MetaMask via EIP-1193 (window.ethereum) |

## Rendering Model

The application is a **fully static client-side app**. `next build` produces a static bundle with no server-side data fetching. All RPC and API calls happen in the user's browser. There is no server, no API routes, and no database.

## Directory Structure

```
dashboard/
├── app/
│   ├── layout.tsx          — Root layout with metadata
│   ├── page.tsx            — Single-page app shell, view router
│   └── globals.css         — Tailwind base styles
├── components/
│   ├── Sidebar.tsx         — Navigation, all 18 views
│   ├── NetworkDashboard.tsx
│   ├── BlockExplorer.tsx
│   ├── TransactionExplorer.tsx
│   ├── WalletPanel.tsx
│   ├── RpcMonitor.tsx
│   ├── FinalityIntelligence.tsx
│   ├── PouwExplorer.tsx
│   ├── QuantumWalletLab.tsx
│   ├── ContractPlayground.tsx
│   ├── ContractInteraction.tsx
│   ├── DeployedContracts.tsx
│   ├── DeveloperHub.tsx
│   ├── DeveloperApiDashboard.tsx
│   ├── ApiAccessPanel.tsx
│   ├── NetworkAnalytics.tsx
│   ├── ContractAnalytics.tsx
│   ├── PortfolioTracker.tsx
│   ├── EcosystemActivity.tsx
│   └── ui/                 — CopyButton, LoadingSkeleton, StatusBadge
└── lib/
    ├── qmsService.ts        — Block/tx fetching via viem
    ├── walletService.ts     — MetaMask integration
    ├── rpcMonitorService.ts — RPC latency probing
    ├── finalityService.ts   — Finality gap, observation tracker
    ├── pouwService.ts       — PoUW block data from Blockscout
    ├── mldsaService.ts      — ML-DSA-44 keygen/sign/verify
    ├── contractService.ts   — solc CDN, deploy, read/write
    ├── apiService.ts        — JSON-RPC tester, method prober
    ├── analyticsService.ts  — Network analytics with TTL cache
    ├── portfolioService.ts  — Address tracker, ERC-20 reads
    ├── activityService.ts   — Ecosystem activity feed
    └── contractAnalyticsService.ts — Contract library analytics
```

## Data Flow

```
Browser
  │
  ├─► QMS RPC (https://rpc.testnet.qms.finance)
  │     eth_blockNumber, eth_getBalance, eth_call, ...
  │     Fallback: https://qms-testnet.drpc.org
  │
  ├─► QMSScan Blockscout v2 (https://testnet.qmsscan.io/api/v2)
  │     /blocks, /transactions, /addresses/{addr}/transactions
  │     /stats, /tokens
  │
  ├─► solc CDN (compilation only)
  │     cdn.jsdelivr.net — wrapper.js
  │     binaries.soliditylang.org — soljson WASM
  │
  └─► window.ethereum (MetaMask)
        eth_requestAccounts, eth_sendTransaction, ...
```

## Caching Strategy

| Service | TTL | Mechanism |
|---|---|---|
| analyticsService | 30 seconds | Module-level `_cache` variable |
| activityService | 10 seconds | Module-level `_cache` variable |
| solc compiler | Session | `window.solc` after first load |
| RPC history | Session | In-memory array, max 60 entries |

## Browser Compatibility

Chrome 120+, Edge 120+, Firefox 120+, Safari 16+. Requires window.ethereum (MetaMask) for wallet features.

## Security Boundaries

- **Private keys**: never leave the browser, never serialised, zeroized after use
- **localStorage**: contract metadata, tracked addresses, imported token records only
- **Network calls**: only to trusted known endpoints, all with AbortSignal timeout
- **User-approved**: every transaction requires explicit MetaMask confirmation
