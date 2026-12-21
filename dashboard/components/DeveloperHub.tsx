"use client";
import { useState } from "react";
import CopyButton from "@/components/ui/CopyButton";

type Section = "network" | "solidity" | "deployment" | "viem" | "rpc" | "pqc" | "resources";

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="relative">
      <div className="absolute top-2 right-2"><CopyButton text={code} /></div>
      <pre className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-4 text-xs text-gray-300 font-mono overflow-x-auto whitespace-pre-wrap break-all">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function InfoCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="bg-[#1a1a1f] rounded-xl p-3 flex items-center justify-between">
      <span className="text-gray-500 text-xs">{label}</span>
      <div className="flex items-center gap-2">
        <span className={`font-mono text-sm ${accent ?? "text-white"}`}>{value}</span>
        <CopyButton text={value} />
      </div>
    </div>
  );
}

export default function DeveloperHub() {
  const [section, setSection] = useState<Section>("network");

  const sections: Array<{ id: Section; label: string; icon: string }> = [
    { id: "network",    label: "Network Config",    icon: "🌐" },
    { id: "solidity",   label: "Solidity Guide",    icon: "📝" },
    { id: "deployment", label: "Deployment Guide",  icon: "🚀" },
    { id: "viem",       label: "Viem Examples",     icon: "⚡" },
    { id: "rpc",        label: "RPC Methods",       icon: "🔧" },
    { id: "pqc",         label: "Post-Quantum",      icon: "🛡" },
    { id: "resources",  label: "Resources",         icon: "📚" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">Developer Hub</h2>
        <p className="text-gray-600 text-xs mt-0.5">QMS Testnet developer reference · EVM compatible</p>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#161618] border border-[#1f1f24] rounded-2xl p-2">
        {sections.map(s => (
          <button key={s.id} onClick={() => setSection(s.id)}
            className={`px-3 py-2 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${section === s.id ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "text-gray-400 hover:text-white hover:bg-[#1a1a1f]"}`}>
            <span>{s.icon}</span>{s.label}
          </button>
        ))}
      </div>

      {/* Network Config */}
      {section === "network" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
            <p className="text-white font-medium text-sm">QMS Testnet Configuration</p>
            {[
              { label: "Network Name",    value: "QMS Testnet",                       accent: "text-white" },
              { label: "RPC URL",         value: "https://rpc.testnet.qms.finance",   accent: "text-cyan-400" },
              { label: "Backup RPC",      value: "https://qms-testnet.drpc.org",      accent: "text-cyan-400" },
              { label: "Chain ID",        value: "19480",                             accent: "text-purple-400" },
              { label: "Chain ID (hex)",  value: "0x4c18",                            accent: "text-purple-400" },
              { label: "Currency Symbol", value: "QMS",                               accent: "text-green-400" },
              { label: "Decimals",        value: "18",                                accent: "text-white" },
              { label: "Block Explorer",  value: "https://testnet.qmsscan.io",        accent: "text-cyan-400" },
            ].map(({ label, value, accent }) => (
              <InfoCard key={label} label={label} value={value} accent={accent} />
            ))}
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">MetaMask — Add QMS Testnet</p>
            <CodeBlock code={`{
  "chainId": "0x4c18",
  "chainName": "QMS Testnet",
  "nativeCurrency": {
    "name": "QMS",
    "symbol": "QMS",
    "decimals": 18
  },
  "rpcUrls": ["https://rpc.testnet.qms.finance"],
  "blockExplorerUrls": ["https://testnet.qmsscan.io"]
}`} />
          </div>
        </div>
      )}

      {/* Solidity Guide */}
      {section === "solidity" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
            <p className="text-white font-medium text-sm">Writing Contracts for QMS</p>
            <div className="text-gray-400 text-sm space-y-2">
              <p>QMS is EVM-compatible. Any Solidity contract that runs on Ethereum runs on QMS without changes.</p>
              <ul className="space-y-1 ml-3 text-xs text-gray-400">
                <li>• Use <code className="text-cyan-400">pragma solidity ^0.8.0;</code></li>
                <li>• Always include SPDX license identifier</li>
                <li>• Gas fees are paid in native QMS token</li>
                <li>• EIP-1559 fee structure is supported</li>
              </ul>
            </div>
            <CodeBlock code={`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract HelloQMS {
    string public greeting = "Hello, QMS Testnet!";
    address public owner;

    event GreetingChanged(string newGreeting);

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    function setGreeting(string calldata _greeting) external onlyOwner {
        greeting = _greeting;
        emit GreetingChanged(_greeting);
    }
}`} />
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Compiler Settings</p>
            <CodeBlock code={`{
  "language": "Solidity",
  "settings": {
    "optimizer": { "enabled": true, "runs": 200 },
    "evmVersion": "london",
    "outputSelection": {
      "*": { "*": ["abi", "evm.bytecode", "evm.deployedBytecode"] }
    }
  }
}`} />
          </div>
        </div>
      )}

      {/* Deployment Guide */}
      {section === "deployment" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
            <p className="text-white font-medium text-sm">Deploying to QMS Testnet</p>
            <div className="space-y-2 text-sm text-gray-400">
              <p>1. Connect MetaMask to QMS Testnet (Chain ID 19480)</p>
              <p>2. Write your Solidity contract in the Contract Playground</p>
              <p>3. Click Compile and check for errors</p>
              <p>4. Go to the Deploy tab, fill constructor arguments if any</p>
              <p>5. Estimate gas, then click Deploy — confirm in MetaMask</p>
              <p>6. Wait for the transaction receipt — the contract address will appear</p>
            </div>
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Deploy with Viem</p>
            <CodeBlock code={`import { createWalletClient, http, encodeDeployData } from "viem";

const qmsTestnet = {
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.qms.finance"] } },
};

const walletClient = createWalletClient({
  chain: qmsTestnet,
  transport: http(),
});

// Encode bytecode + constructor args
const data = encodeDeployData({
  abi: CONTRACT_ABI,
  bytecode: "0x...",
  args: ["My Token", "MTK", 1000000n],
});

const txHash = await walletClient.sendTransaction({
  account: walletAddress,
  data,
});`} />
          </div>
        </div>
      )}

      {/* Viem Examples */}
      {section === "viem" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Create Client</p>
            <CodeBlock code={`import { createPublicClient, createWalletClient, http } from "viem";

const qmsTestnet = {
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.qms.finance"] },
  },
};

const publicClient = createPublicClient({
  chain: qmsTestnet,
  transport: http(),
});`} />
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Read Contract</p>
            <CodeBlock code={`const balance = await publicClient.readContract({
  address: "0xYourContractAddress",
  abi: CONTRACT_ABI,
  functionName: "balanceOf",
  args: ["0xUserAddress"],
});
console.log("Balance:", balance);`} />
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Get Balance</p>
            <CodeBlock code={`const balance = await publicClient.getBalance({
  address: "0xYourAddress",
});
// Balance is in wei (bigint)
// Convert: Number(balance) / 1e18 QMS`} />
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Connect MetaMask (EIP-1193)</p>
            <CodeBlock code={`// Request accounts
const accounts = await window.ethereum.request({
  method: "eth_requestAccounts",
});

// Get chain ID
const chainId = await window.ethereum.request({
  method: "eth_chainId",
});
// QMS Testnet = "0x4c18"

// Switch to QMS Testnet
await window.ethereum.request({
  method: "wallet_switchEthereumChain",
  params: [{ chainId: "0x4c18" }],
});`} />
          </div>
        </div>
      )}

      {/* RPC Methods */}
      {section === "rpc" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">QMS Testnet RPC — Supported Methods</p>
            <div className="space-y-2">
              {[
                { method: "eth_blockNumber",         desc: "Latest block number" },
                { method: "eth_chainId",             desc: "Chain ID (0x4c18 = 19480)" },
                { method: "eth_getBlockByNumber",    desc: "Block by number (supports 'latest', 'finalized', 'safe')" },
                { method: "eth_getBlockByHash",      desc: "Block by hash" },
                { method: "eth_getTransactionByHash", desc: "Transaction details" },
                { method: "eth_getTransactionReceipt", desc: "Transaction receipt" },
                { method: "eth_getBalance",          desc: "Account balance in wei" },
                { method: "eth_call",                desc: "Call contract (read-only)" },
                { method: "eth_estimateGas",         desc: "Gas estimation" },
                { method: "eth_gasPrice",            desc: "Current gas price" },
                { method: "eth_sendRawTransaction",  desc: "Submit signed transaction" },
                { method: "eth_getLogs",             desc: "Event logs" },
                { method: "eth_getCode",             desc: "Contract bytecode" },
              ].map(({ method, desc }) => (
                <div key={method} className="flex items-center justify-between bg-[#1a1a1f] rounded-xl p-3">
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
                    <code className="text-cyan-400 text-xs">{method}</code>
                  </div>
                  <span className="text-gray-500 text-xs">{desc}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Raw RPC Call Example</p>
            <CodeBlock code={`const response = await fetch("https://rpc.testnet.qms.finance", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    method: "eth_blockNumber",
    params: [],
    id: 1,
  }),
});
const { result } = await response.json();
// result is hex: "0x1c54a"
const blockNumber = parseInt(result, 16); // 116042`} />
          </div>
        </div>
      )}

      {/* Post-Quantum Cryptography overview */}
      {section === "pqc" && (
        <div className="space-y-4">
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
            <p className="text-white font-medium text-sm">Post-Quantum Cryptography on QMS</p>
            <div className="text-gray-400 text-sm space-y-2">
              <p>
                Large quantum computers running Shor&apos;s algorithm would break ECDSA and Ed25519, the signature schemes that
                secure most EVM user accounts today. Lattice-based signatures resist both classical and quantum attacks,
                which is why NIST standardized them.
              </p>
              <ul className="space-y-1 ml-3 text-xs text-gray-400">
                <li>• <strong className="text-purple-400">ML-DSA-44</strong> — Module-Lattice Digital Signature Algorithm, standardized as FIPS 204 (August 2024).</li>
                <li>• Public key 1,312 bytes · secret key 2,560 bytes · signature 2,420 bytes · NIST security category 2 (~128-bit post-quantum security).</li>
                <li>• QMS finalizers sign blocks with a <strong className="text-cyan-400">hybrid ML-DSA-44 + Ed25519</strong> signature that is valid only when both components verify.</li>
                <li>• QMS EVM user accounts (MetaMask) still use ECDSA secp256k1 — the finality layer is quantum-safe, user-level PQ signing is not yet live on the testnet.</li>
              </ul>
            </div>
          </div>

          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Experiment in the Quantum Lab</p>
            <div className="text-gray-400 text-xs space-y-2">
              <p>The Quantum-Safe Wallet Lab (sidebar → Quantum Lab) generates real ML-DSA-44 key pairs and signs messages in your browser using the
                <code className="text-cyan-400 mx-1">@noble/post-quantum</code> library (FIPS 204 test-vector verified, MIT licensed). No keys leave the browser.</p>
            </div>
          </div>

          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <p className="text-white font-medium text-sm mb-3">Verifying an ML-DSA-44 Signature (Conceptual)</p>
            <CodeBlock code={`import { ml_dsa44 } from "@noble/post-quantum/ml-dsa";

const seed = crypto.getRandomValues(new Uint8Array(32));
const { publicKey, secretKey } = ml_dsa44.keygen(seed);

const msg = new TextEncoder().encode("QMS finality payload");
const sig = ml_dsa44.sign(secretKey, msg);

const ok = ml_dsa44.verify(publicKey, msg, sig);
console.log("signature valid:", ok); // tamper msg → false`} />
          </div>
        </div>
      )}

      {/* Resources */}
      {section === "resources" && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
          <p className="text-white font-medium text-sm">Official Resources</p>
          {[
            { label: "QMS Finance",        url: "https://qms.finance",                     desc: "Official website" },
            { label: "QMS Documentation",  url: "https://docs.qms.finance",                desc: "Developer docs, protocol overview" },
            { label: "QMS Block Explorer", url: "https://testnet.qmsscan.io",              desc: "Blockscout-based explorer" },
            { label: "RPC Endpoints",      url: "https://rpc.info/qms-testnet",            desc: "Public RPC list" },
            { label: "Viem Documentation", url: "https://viem.sh",                         desc: "TypeScript Ethereum library" },
            { label: "Solidity Docs",      url: "https://docs.soliditylang.org",           desc: "Official Solidity language docs" },
            { label: "FIPS 204 (ML-DSA)",  url: "https://csrc.nist.gov/pubs/fips/204/final", desc: "NIST ML-DSA-44 standard" },
          ].map(({ label, url, desc }) => (
            <a key={label} href={url} target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-between bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 hover:border-purple-800/50 transition-colors group">
              <div>
                <p className="text-white text-sm group-hover:text-purple-300 transition-colors">{label}</p>
                <p className="text-gray-500 text-xs">{desc}</p>
              </div>
              <span className="text-gray-600 group-hover:text-purple-400 transition-colors">↗</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
