# QMS Finance — Feature Documentation

## Sidebar Navigation

The dashboard has 18 views organised across three sections:

**NAVIGATION** — Core blockchain tools  
**DEVELOPER** — Smart contract and API tools  
**ANALYTICS** — Data dashboards and tracking

---

## NAVIGATION Section

### Dashboard (Phase 1)
Real-time network overview. Shows current block height, chain ID, connection status, latest 10 blocks with transaction counts, and latest 10 transactions. Auto-refreshes every 10 seconds. Source: viem `getLatestBlocks` + `getNetworkStatistics`.

### Block Explorer (Phase 1 / 2)
Browse any block by number. Navigable via breadcrumb arrows or direct input. Shows block hash, parent hash, miner, timestamp, gas used/limit, all transaction hashes. Click a hash to open Transaction Explorer.

### Transactions (Phase 1 / 2)
Look up any transaction by hash. Shows from/to, value (QMS), gas, gas price, nonce, type, input data preview. Navigate to the containing block.

### Wallet (Phase 2)
MetaMask integration:
- Connect/disconnect wallet
- Auto-detect QMS Testnet (Chain 19480) or prompt to switch
- Display native QMS balance
- Send QMS to any address with validation and confirmation screen
- Track transaction receipt status

**Security**: addresses validated with `isAddress` (viem), amounts validated with balance check and gas buffer, all transactions require MetaMask popup.

### RPC Monitor (Phase 2)
Live monitoring of both RPC endpoints. Shows online/offline/slow status, response latency, block number, chain ID match. Runs diagnostics for 5 standard methods. Displays latency history chart and uptime statistics.

### Finality Intelligence (Phase 3)
Real-time finality tracking:
- Latest, finalized, and safe block heights from RPC
- Finality gap (latest − finalized)
- Percentage of recent blocks that are finalized (from Blockscout)
- In-session observation of blocks transitioning to finalized
- Average finality delay statistics (populated after a few minutes of observation)

### PoUW Explorer (Phase 3)
Proof-of-Useful-Work block data from Blockscout:
- Nonce (winning QUBO chunk counter)
- Difficulty (expected chunks)
- Reward breakdown: miner, burnt, finalization, finalization proof
- Per-block detail view
- Note: QUBO instance details (matrix, objective value, solution) are not exposed by the public API — labelled "Not Available" with link to QMSScan

### Quantum Lab (Phase 4)
ML-DSA-44 (FIPS 204) interactive demonstration:
- Generate key pairs (1312-byte public key, 2560-byte secret key)
- Sign any UTF-8 message
- Verify signatures (2420 bytes)
- Tamper detection: modify message or key → verify returns false
- Algorithm comparison table (ECDSA vs Ed25519 vs ML-DSA-44)
- Key zeroization on unmount and on new key generation

**Important disclaimer**: MetaMask EOA accounts use ECDSA secp256k1 and are not quantum-safe. The Lab demonstrates ML-DSA-44 as used in QMS finality layer signing only.

---

## DEVELOPER Section

### Contract Playground (Phase 5)
Full Solidity IDE in the browser:
- Monaco Editor (VS Code engine) with Solidity syntax highlighting
- 5 built-in templates: SimpleStorage, Counter, ERC-20, Basic NFT, Ownable
- Compile with solc 0.8.26 (loaded from CDN on first use)
- ABI viewer with function type badges (read/write/payable/event/constructor)
- Bytecode viewer with size display
- Copy and download ABI (JSON) and bytecode
- Gas estimation with 20 % buffer
- Deploy to QMS Testnet via MetaMask
- Deployment result: TX hash + contract address + gas used
- Auto-save deployed contract to library

### Contract Interaction (Phase 5)
Interact with any deployed contract:
- Enter address + ABI JSON, or load from Deployed Contract Library
- Separated Read and Write function tabs
- Dynamic input fields based on ABI parameter types
- Read calls: instant, no gas, no MetaMask
- Write calls: MetaMask confirmation, receipt tracking
- Interaction log (stored in localStorage for Contract Analytics)
- Gas estimation per call

### Deployed Contracts (Phase 5)
Persistent contract library:
- Saved automatically after successful deployment
- Manual add by address + ABI
- Expand row to see full address, TX hash, ABI function count
- "Interact" navigates to Contract Interaction with pre-filled data
- "View on QMSScan" link
- Remove button
- Persists across browser sessions (localStorage)

### Developer Hub (Phase 5 / 7)
Tabbed reference documentation:
- **Network Config**: QMS Testnet parameters with copy buttons
- **Solidity Guide**: EVM compatibility, recommended compiler settings
- **Deployment Guide**: 6-step walkthrough
- **Viem Examples**: TypeScript code for clients, reads, sends
- **RPC Methods**: 13 supported methods with descriptions and raw example
- **Post-Quantum**: ML-DSA-44 overview, algorithm, and signing example
- **Resources**: 7 official links

### Developer API (Phase 6)
Live JSON-RPC endpoint tester:
- 8 catalogued methods with live support probing (green/red indicators)
- Method builder: select method → edit params → send
- Custom JSON-RPC mode: paste any body
- Split request/response display with copy buttons
- Response time display
- Session history (memory only, max 25 entries)

### API Access (Phase 6)
Public RPC access information:
- Endpoint URLs with copy buttons
- 5 credential-management features clearly marked "Not Available" with reasons (no backend server)
- 3 connection code snippets: curl, viem, raw fetch
- No fake API keys generated

---

## ANALYTICS Section

### Network Analytics (Phase 6)
5 sub-sections computed from live data:
- **Overview**: block height, finalized block, gap, avg block time, RPC latency
- **Block Analytics**: txs/block chart, gas used chart, utilization % chart, block table
- **Transaction Analytics**: success/failed chart, type distribution, top methods
- **Finality Analytics**: gap progression, finalized/unfinalized chart, in-session delays
- **PoUW Analytics**: difficulty history chart, miner distribution, reward totals

Time filters: 1h / 24h / 7d / Window. Observation-window disclaimer on every load.  
30-second TTL cache prevents RPC floods.

### Contract Analytics (Phase 6)
Covers locally saved contracts only (not network-wide stats):
- Summary: total saved, with ABI, with TX hash, logged interactions
- Deployment history with expandable rows
- Per-contract live chain detail: code present, creation block, gas used, init code size
- Interaction counts (reads/writes) from localStorage log
- Cross-navigation to Playground, Interaction, Block Explorer

### Portfolio Tracker (Phase 6)
Address tracker without private key involvement:
- Enter any EVM address or use connected MetaMask address
- Native QMS balance via RPC
- Address metadata (tx count, is-contract) from Blockscout
- Transaction history table (direction in/out, value, block, method)
- Save multiple tracked addresses (localStorage)
- ERC-20 token import: validates bytecode + reads name/symbol/decimals before saving
- Token balances via balanceOf selector
- No token prices, no USD totals (no price source)

### Ecosystem Activity (Phase 6)
Live event feed with 15-second auto-refresh:
- Latest blocks with PoUW data
- Latest transactions with method names
- Contract deployments (detected via Blockscout `created_contract` field)
- Finalized block milestones
- Per-kind filters with counts
- Navigate to Block Explorer or Transaction Explorer from any item
- 10-second TTL cache
