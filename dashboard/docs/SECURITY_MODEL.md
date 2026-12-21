# QMS Finance — Security Model

## Threat Model

The dashboard is a client-side application that handles:
1. Blockchain data display (read-only, low risk)
2. Wallet interactions via MetaMask (medium risk — user funds involved)
3. Post-quantum key generation and signing (high risk — cryptographic material)
4. Smart contract compilation and deployment (medium risk — irreversible on-chain actions)

## Wallet Security

### Private Key Handling
- Private keys are **never requested** by this application.
- The application uses the EIP-1193 provider interface (`window.ethereum`). MetaMask holds private keys; the dashboard never sees them.
- No seed phrase prompts exist anywhere in the codebase.

### Transaction Guards
Every transaction goes through three layers of protection:

1. **Input validation** (`validateSendParams`): checks address format via viem's `isAddress`, rejects non-numeric amounts, ensures amount ≤ balance minus a 0.001 QMS gas buffer.
2. **Network validation**: `sendQmsTransaction` uses a viem wallet client configured with `chain: qmsTestnet` (chain ID 19480). viem will reject signing on the wrong chain.
3. **MetaMask confirmation**: every `eth_sendTransaction` or `eth_sendRawTransaction` call triggers a MetaMask popup. The application never auto-signs.

### Chain ID Enforcement
`deployContract` explicitly fetches `getChainId()` before deployment and returns an error if the chain is not 19480. MetaMask's own chain lock is an additional independent guard.

### Duplicate Submission Prevention
Send buttons are disabled (`disabled={sending}`) while a transaction is in-flight. `WalletPanel` uses a `sendStep` state machine (`idle → confirm → sending → done`) that prevents re-submission before the previous transaction completes.

### Account/Chain Change Listeners
`WalletPanel` and `ContractPlayground` register `accountsChanged` and `chainChanged` event listeners. All listeners are cleaned up in `useEffect` return callbacks to prevent memory leaks and stale handler invocations.

## Post-Quantum Cryptography

### ML-DSA-44 Key Material
- Keys exist **only in React component state** (`useRef<KeyPair | null>`) for the duration of the Quantum Lab session.
- Keys are **never serialised to localStorage**, sessionStorage, or transmitted over any network connection.
- Secret key export requires an explicit user button press.
- `zeroize(arr: Uint8Array)` calls `arr.fill(0)` to overwrite key material in memory when the component unmounts or when the user generates a new key pair.

### Entropy
Key generation calls `crypto.getRandomValues(new Uint8Array(32))` for the seed, which uses the browser's CSPRNG (backed by OS entropy on all major platforms).

### Important Limitations
- JavaScript is **not constant-time**. The ML-DSA implementation in `@noble/post-quantum` is designed for correctness and testing, not for resisting side-channel timing attacks in production signing services.
- The Quantum Lab is a demonstration tool. It is clearly labelled as such throughout the UI.
- MetaMask EOA accounts use ECDSA secp256k1 and are **not quantum-safe**. The post-quantum security in QMS applies to the finality layer (ML-DSA-44 + Ed25519 hybrid), not user wallet accounts.

## Smart Contract Security

### Compiler Integrity
- The solc WASM binary is loaded from `binaries.soliditylang.org`, the official Solidity release CDN, with a pinned version (`0.8.26+commit.8a97fa7a`).
- The wrapper script is loaded from `cdn.jsdelivr.net/npm/solc@0.8.26/wrapper.js`.
- Both are HTTPS requests. The dashboard does not modify or re-host the compiler.
- A `data-solc-wrapper` attribute on the injected script tag prevents duplicate script injection if `compileSolidity` is called concurrently.

### Deployment Safety
- Deployment requires a connected MetaMask wallet on Chain 19480.
- Gas is estimated live before the transaction; a 20 % buffer is added automatically.
- The user sees a "Deployment is irreversible" warning before the Deploy button.
- The Deploy button is disabled while a deployment is in-flight.

### Contract Interaction
- Read calls (`eth_call`) carry no signing risk.
- Write calls require MetaMask confirmation via `eth_sendTransaction`.
- Constructor arguments are parsed with try/catch BigInt conversion — invalid input returns `0n` rather than throwing.

## Application Security

### XSS
- All user input is passed through React JSX string interpolation, which HTML-escapes output.
- No `dangerouslySetInnerHTML` exists anywhere in the codebase.
- Compiler output (Solidity errors, ABI JSON) is displayed inside `<pre>` or `<p>` text nodes, never rendered as HTML.
- RPC and API responses are parsed as JSON and displayed as text, not injected as markup.

### localStorage
Only the following non-sensitive records are stored:
| Key | Contents |
|---|---|
| `qms_contract_library` | Contract name, address, ABI, deploy TX hash, timestamp |
| `qms_tracked_addresses` | Ethereum addresses with optional user-assigned label |
| `qms_tracked_tokens` | Token contract address, name, symbol, decimals |
| `qms_contract_interactions` | Function name, success flag, TX hash, timestamp |

No private keys, mnemonics, session tokens, or authentication credentials are stored anywhere.

### Environment Variables
Only `NEXT_PUBLIC_QMS_RPC_URL` and `NEXT_PUBLIC_QMS_BACKUP_RPC_URL` are defined. Both are public RPC URLs with no authentication. No secrets are present in the environment configuration.

### Outbound Requests
The application fetches from exactly these origins:
- `rpc.testnet.qms.finance` — QMS primary RPC
- `qms-testnet.drpc.org` — QMS backup RPC
- `testnet.qmsscan.io` — QMSScan Blockscout API
- `cdn.jsdelivr.net` — solc wrapper (compilation only)
- `binaries.soliditylang.org` — solc WASM binary (compilation only)

No user-supplied URLs are fetched. No analytics, telemetry, or tracking calls are made.

### Error Messages
Error messages shown to the user are derived from viem, MetaMask, or the RPC server. They do not include stack traces, file paths, or internal implementation details.
