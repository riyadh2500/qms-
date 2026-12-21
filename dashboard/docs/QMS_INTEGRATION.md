# QMS Finance — QMS Testnet Integration

## Network Configuration

| Parameter | Value |
|---|---|
| Network Name | QMS Testnet |
| RPC (Primary) | https://rpc.testnet.qms.finance |
| RPC (Backup) | https://qms-testnet.drpc.org |
| Chain ID | 19480 (hex: 0x4c18) |
| Currency Symbol | QMS |
| Decimals | 18 |
| Block Explorer | https://testnet.qmsscan.io |
| Explorer API | https://testnet.qmsscan.io/api/v2 |

## MetaMask Network Addition

```json
{
  "chainId": "0x4c18",
  "chainName": "QMS Testnet",
  "nativeCurrency": { "name": "QMS", "symbol": "QMS", "decimals": 18 },
  "rpcUrls": ["https://rpc.testnet.qms.finance"]
}
```

## Supported JSON-RPC Methods (verified live)

| Method | Status | Notes |
|---|---|---|
| eth_chainId | ✅ | Returns 0x4c18 |
| eth_blockNumber | ✅ | Current block height |
| eth_getBlockByNumber | ✅ | Supports latest, finalized, safe tags |
| eth_getTransactionByHash | ✅ | Returns null for unknown hashes |
| eth_getBalance | ✅ | Returns wei as hex |
| eth_gasPrice | ✅ | Returns ~0x5f5e10e (~0.1 Gwei) |
| eth_estimateGas | ✅ | Returns 0x52e9 for simple transfer |
| eth_call | ✅ | Read-only contract calls |
| eth_sendTransaction | ✅ | Requires MetaMask confirmation |
| eth_getTransactionReceipt | ✅ | Deployment address in contractAddress field |
| eth_getCode | ✅ | Bytecode presence check |

## RPC Failover

All service functions try the primary RPC first. On any error (network, HTTP 4xx/5xx, timeout) they transparently fall back to the backup endpoint. The user sees no interruption unless both fail simultaneously. All fetch calls use `AbortSignal.timeout(15_000)` to prevent hung connections.

## Blockscout API Integration

The dashboard uses the Blockscout v2 REST API (`/api/v2`) for data not available via standard JSON-RPC:

| Endpoint | Used For |
|---|---|
| `GET /stats` | Network overview: total txs, avg block time, finalized block |
| `GET /blocks` | Block list with PoUW fields (nonce, difficulty, rewards) |
| `GET /transactions` | Transaction feed with method names, deployment detection |
| `GET /addresses/{addr}` | Address metadata: coin balance, tx count, is_contract |
| `GET /addresses/{addr}/transactions` | Per-address transaction history |
| `GET /tokens` | Token registry for ERC-20 discovery |

## QMS-Specific Features

### Proof-of-Useful-Work (PoUW)

QMS blocks include non-standard fields in the Blockscout response:
- `nonce` — winning QUBO chunk counter (hex)
- `difficulty` — expected number of chunks to find the solution
- `reward_breakdown` — split into miner, burnt, finalization, finalization_proof components

The dashboard reads all these fields and displays them in the PoUW Explorer and PoUW Analytics sections.

### Finality (ML-DSA-44 hybrid)

QMS exposes `finalized` and `safe` block tags via standard Ethereum RPC. The dashboard polls these alongside `latest` to compute:
- Finality gap (latest − finalized)
- In-session finality delay observations
- Percentage of recent blocks that are finalized

### Solidity / EVM Compatibility

QMS Testnet is EVM-compatible at the execution layer. Standard Solidity 0.8.x contracts compile and deploy without modification. Transaction types (EIP-1559 type 2) are supported. The raw transaction type field is returned as `"0x2"` hex rather than the string `"eip1559"` — the dashboard handles this via a `normaliseTxType` mapping in `qmsService.ts`.

## Developer Workflow

1. Connect MetaMask → switch to Chain 19480
2. Write a Solidity contract in the Contract Playground
3. Compile with solc 0.8.26 (loads from CDN on first use)
4. Estimate gas, review ABI and bytecode
5. Click "Deploy to QMS Testnet" → MetaMask confirmation
6. Wait for receipt → contract address extracted from receipt
7. Contract auto-saved to Deployed Contract Library
8. Open in Contract Interaction → call read/write functions
9. View deployment transaction in Block Explorer or QMSScan
