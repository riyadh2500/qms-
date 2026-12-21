# Phase 5 — Smart Contract Development Environment — Test Checklist

## Browser Tests (http://localhost:3000)

### 1. Navigation & UI
- [ ] **Contract Playground** appears in sidebar under DEVELOPER section
- [ ] **Contract Interaction** appears in sidebar
- [ ] **Deployed Contracts** appears in sidebar
- [ ] **Developer Hub** appears in sidebar
- [ ] All 4 new views navigate correctly
- [ ] Previous Phase 1-4 views still work (Dashboard, Blocks, Transactions, Wallet, RPC Monitor, Finality, PoUW, Quantum Lab)

### 2. Contract Playground — Editor
- [ ] Monaco Editor loads (no "Loading editor…" stuck)
- [ ] Default template is **Simple Storage**
- [ ] Syntax highlighting works (Solidity keywords colored)
- [ ] Line numbers visible
- [ ] Can type and edit code
- [ ] Unsaved indicator (● Unsaved) appears when editing
- [ ] All 5 templates buttons work (Simple Storage, Counter, ERC-20, Basic NFT, Ownable)
- [ ] File name can be changed
- [ ] Copy button copies source
- [ ] Download button downloads .sol file
- [ ] Clear button clears editor

### 3. Contract Playground — Compiler
- [ ] Click ▶ Compile button
- [ ] Compiler loads from CDN (check browser console for fetch requests to jsdelivr.net and soliditylang.org)
- [ ] Success indicator shows "✓ Compiled: SimpleStorage"
- [ ] Version displays "solc 0.8.26+commit.8a97fa7a"
- [ ] Warning shows (SPDX license identifier warning is normal)
- [ ] ABI tab becomes active after compilation
- [ ] Contract dropdown appears if multiple contracts (test with multi-contract source)

### 4. Contract Playground — ABI Panel
- [ ] ABI section shows function count
- [ ] ABI functions displayed with badges (read/write/constructor)
- [ ] Copy ABI button works
- [ ] Download ABI button downloads JSON
- [ ] Bytecode section shows size
- [ ] Bytecode expand/collapse works
- [ ] Copy bytecode works
- [ ] Download bytecode works

### 5. Contract Playground — Compilation Errors
Test with invalid Solidity:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;
contract BadContract {
    uint public x = "string"; // type error
}
```
- [ ] Red error box appears
- [ ] Error message is readable
- [ ] Compiler tab stays active
- [ ] No ABI/bytecode generated

### 6. Contract Playground — Deploy Panel
Prerequisites: Connect MetaMask to QMS Testnet (Chain 19480) in Wallet tab.

- [ ] "Connect MetaMask in Wallet tab" warning shows if not connected
- [ ] After connecting, wallet address displays
- [ ] "QMS Testnet · Chain 19480" shows
- [ ] Constructor arguments inputs appear for Counter/ERC-20 templates
- [ ] "Estimate Gas" button works (displays gas limit and QMS cost)
- [ ] Warning about irreversible deployment shows
- [ ] "Deploy to QMS Testnet" button enabled

### 7. Contract Deployment (LIVE TEST — requires QMS testnet tokens)
Test with **Simple Storage** (no constructor args):
- [ ] Click Deploy
- [ ] MetaMask popup appears
- [ ] Transaction details correct (data field has bytecode)
- [ ] After confirming, "Deploying…" shows
- [ ] Success: "✓ Deployed!" message
- [ ] Contract address displayed (0x...)
- [ ] TX hash displayed
- [ ] Copy buttons work
- [ ] Contract auto-saved to Deployed Contracts library

Test with **ERC-20 Token** (has constructor args):
- Constructor args: `"MyToken"`, `"MTK"`, `1000000`
- [ ] Gas estimation higher than Simple Storage
- [ ] Deployment succeeds
- [ ] Contract address received

### 8. Contract Interaction
- [ ] Load from Deployed Contracts quick-buttons work
- [ ] Contract address input validation
- [ ] ABI JSON input accepts valid JSON
- [ ] "Invalid JSON" error shows for bad JSON
- [ ] "Load Contract" button parses ABI
- [ ] "Est. Gas" button works

**Read Functions Tab:**
Test with deployed Simple Storage contract:
- [ ] `get()` function card shows
- [ ] "Call (read)" button works
- [ ] Result displays in Call Results section
- [ ] Result shows uint256 value
- [ ] Copy result button works

**Write Functions Tab:**
Test with Simple Storage `set(uint256)`:
- [ ] Input field for uint256 _value appears
- [ ] Enter value: `123`
- [ ] "Execute (write)" button triggers MetaMask
- [ ] Transaction confirms
- [ ] TX hash appears in Call Results
- [ ] After mining, read `get()` again → should return `123`

Test with ERC-20 Token:
Read functions:
- [ ] `name()` returns "MyToken"
- [ ] `symbol()` returns "MTK"
- [ ] `totalSupply()` returns 1000000000000000000000000 (1M * 10^18)
- [ ] `balanceOf(address)` with deployer address returns total supply

Write functions:
- [ ] `transfer(address to, uint256 amount)` with another address and amount triggers MetaMask
- [ ] Transaction succeeds
- [ ] `balanceOf` updated correctly

### 9. Contract Interaction — Tamper Detection
Test with ERC-20:
- [ ] Modify message/params after loading ABI
- [ ] Call fails with revert reason if params invalid
- [ ] Wrong address format shows "Invalid contract address"

### 10. Deployed Contracts Library
- [ ] Previously deployed contracts listed
- [ ] Contract name displayed
- [ ] Address displayed (truncated with copy button)
- [ ] Deployment timestamp shown
- [ ] Chain ID shown (19480)
- [ ] Expand button (▼) shows full details
- [ ] Full address, TX hash, ABI function count in expanded view
- [ ] "Interact" button navigates to Contract Interaction with pre-filled address and ABI
- [ ] "View on QMSScan" link works (opens https://testnet.qmsscan.io/address/...)
- [ ] Remove button (✕) removes contract from library

**Add existing contract:**
- [ ] "+ Add Contract" button opens form
- [ ] Name, Address, ABI (optional), TX Hash (optional) inputs
- [ ] "Save Contract" adds to library
- [ ] Contract persists after page reload (localStorage)
- [ ] Invalid address shows error

### 11. Developer Hub — Navigation
- [ ] All 6 tabs work: Network Config, Solidity Guide, Deployment Guide, Viem Examples, RPC Methods, Resources
- [ ] Tab icons display correctly

### 12. Developer Hub — Network Config
- [ ] All QMS Testnet config values correct:
  - RPC: https://rpc.testnet.qms.finance
  - Backup: https://qms-testnet.drpc.org
  - Chain ID: 19480 (hex: 0x4c18)
  - Currency: QMS
  - Block Explorer: https://testnet.qmsscan.io
- [ ] Copy buttons work for all values
- [ ] MetaMask JSON config displayed correctly

### 13. Developer Hub — Solidity Guide
- [ ] Example contract code displayed
- [ ] Copy button works
- [ ] Compiler settings JSON shown

### 14. Developer Hub — Deployment Guide
- [ ] 6-step deployment guide readable
- [ ] Viem deployment example shown
- [ ] Copy button works

### 15. Developer Hub — Viem Examples
- [ ] Create client example
- [ ] Read contract example
- [ ] Get balance example
- [ ] MetaMask connection example
- [ ] All code blocks have copy buttons

### 16. Developer Hub — RPC Methods
- [ ] 13 supported RPC methods listed
- [ ] Green indicator for each method
- [ ] Method descriptions shown
- [ ] Raw RPC call example
- [ ] Copy button works

### 17. Developer Hub — Resources
- [ ] 7 external links listed
- [ ] All links open in new tab (↗ icon)
- [ ] Links correct:
  - QMS Finance
  - QMS Documentation
  - QMS Block Explorer
  - RPC Info
  - Viem Docs
  - Solidity Docs
  - FIPS 204 (ML-DSA)

---

## RPC Live Tests

```powershell
# Gas price
curl -X POST https://rpc.testnet.qms.finance `
  -H "Content-Type: application/json" `
  -d '{"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":1}'
# Should return hex gas price (e.g., "0x5f5e114")

# Estimate gas for simple transfer
curl -X POST https://rpc.testnet.qms.finance `
  -H "Content-Type: application/json" `
  -d '{"jsonrpc":"2.0","method":"eth_estimateGas","params":[{"from":"0x0000000000000000000000000000000000000001","to":"0x0000000000000000000000000000000000000002","value":"0x1"}],"id":1}'
# Should return hex gas (e.g., "0x52e9" = 21225)
```

---

## TypeScript & Build Tests

```powershell
# Type check
cd C:\Users\AJmul\Desktop\q\dashboard
npm run build
# Should: ✓ Compiled successfully, ✓ Linting and checking validity of types, ✓ 4/4 static pages
```

**Expected output:**
```
✓ Compiled successfully
✓ Linting and checking validity of types — 0 errors
✓ Generating static pages (4/4)
Route (app)                              Size     First Load JS
┌ ○ /                                    133 kB          220 kB
└ ○ /_not-found                          871 B          88.1 kB
○  (Static)
```

---

## Regression Tests (Phase 1-4)

Verify all previous features still work:

### Phase 1 — Network Dashboard
- [ ] Real-time block number updates
- [ ] Block time calculation
- [ ] Recent blocks list
- [ ] Recent transactions list
- [ ] Block navigation works

### Phase 2 — Block Explorer & Transactions
- [ ] Block detail view
- [ ] Transaction detail view
- [ ] Transaction receipts
- [ ] Gas used display
- [ ] From/To addresses
- [ ] Block navigation

### Phase 3 — Finality Intelligence & PoUW
- [ ] Finality metrics
- [ ] Finalizer addresses
- [ ] PoUW miner list
- [ ] Useful work metrics

### Phase 4 — Quantum Wallet Lab
- [ ] ML-DSA-44 key generation
- [ ] Signature creation
- [ ] Signature verification
- [ ] All 7 tabs work
- [ ] @noble/post-quantum loads

---

## Security Checks

- [ ] Private keys NEVER appear in browser console
- [ ] Private keys NEVER sent to server (check Network tab)
- [ ] No localStorage entries contain private keys
- [ ] ABI/bytecode are non-sensitive — OK to store
- [ ] Contract addresses are public — OK to display
- [ ] MetaMask signature always requires user confirmation
- [ ] No auto-deployment without user click
- [ ] Rejected MetaMask transactions show "Transaction rejected by user"
- [ ] Wrong network (not 19480) shows error

---

## Mobile Responsive Tests

- [ ] Contract Playground layout adapts (editor stacks on mobile)
- [ ] All buttons accessible on mobile
- [ ] Monaco Editor scrolls correctly
- [ ] Deployed Contracts list readable on mobile
- [ ] Developer Hub tabs wrap on small screens

---

## Error Handling Tests

- [ ] Compilation error → readable error message, no crash
- [ ] Invalid ABI JSON → "Invalid JSON" error
- [ ] Invalid contract address → "Invalid contract address"
- [ ] MetaMask not installed → "MetaMask not found"
- [ ] Wrong network → "Switch to QMS Testnet (Chain 19480)"
- [ ] Insufficient balance → error from MetaMask
- [ ] Transaction revert → "Transaction reverted"
- [ ] RPC failure → fallback RPC used
- [ ] All RPC failures → "All RPC endpoints failed"

---

## Performance Tests

- [ ] Monaco Editor loads in < 2 seconds
- [ ] solc CDN loads in < 5 seconds
- [ ] Compilation completes in < 3 seconds (Simple Storage)
- [ ] ABI parsing instant
- [ ] Contract read calls < 1 second
- [ ] No memory leaks (check browser memory after multiple compilations)

---

## Browser Compatibility

Test on:
- [ ] Chrome/Edge (Chromium)
- [ ] Firefox
- [ ] Safari (if available)

All features should work identically.

---

## Final Acceptance Criteria

All items above checked → Phase 5 complete.

✅ Build passes  
✅ All 4 new views functional  
✅ solc CDN loads and compiles correctly  
✅ Contract deployment succeeds on QMS Testnet  
✅ Contract interaction (read/write) works  
✅ Deployed Contracts library persists  
✅ Developer Hub content accurate  
✅ No regressions in Phase 1-4  
✅ Security guardrails enforced  
✅ Mobile responsive  
✅ Error handling robust
