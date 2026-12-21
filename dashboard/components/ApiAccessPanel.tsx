"use client";
import { RPC_ENDPOINTS, NETWORK_CONFIG } from "@/lib/apiService";
import CopyButton from "@/components/ui/CopyButton";

/**
 * Module 2 — API Access panel.
 *
 * This dashboard is a static client-side application with NO backend server,
 * therefore it CANNOT issue, validate, revoke or rate-limit API credentials.
 * Per the Phase 6 scope rules we do not fabricate keys or pretend client-side
 * generated values authenticate anything. This panel documents real public RPC
 * access and explicitly marks backend-dependent features as Not Available.
 */

interface BackendFeature {
  feature: string;
  available: false;
  reason: string;
}

const BACKEND_FEATURES: BackendFeature[] = [
  { feature: "API key creation",        available: false, reason: "Requires a server-side issuer; this dashboard has no backend." },
  { feature: "Key revocation",          available: false, reason: "Requires server-side key state and hashes." },
  { feature: "Creation / last-used info",available: false, reason: "Requires server-side key metadata store." },
  { feature: "Usage statistics",         available: false, reason: "Requires server-side request accounting." },
  { feature: "Server-side rate limits",  available: false, reason: "Public QMS RPC applies its own limits; this app enforces none." },
];

const SNIPPET_CURL = `curl -X POST ${RPC_ENDPOINTS[0]} \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}'`;

const SNIPPET_VIEM = `import { createPublicClient, http } from "viem";

const client = createPublicClient({
  transport: http("${RPC_ENDPOINTS[0]}"),
});

const blockNumber = await client.getBlockNumber();`;

const SNIPPET_FETCH = `const res = await fetch("${RPC_ENDPOINTS[0]}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "eth_getBalance",
    params: ["0xa688aa69B39f4EBF4edD464Fd0cDAbef2B3B99a9", "latest"],
  }),
});
const { result } = await res.json();`;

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

export default function ApiAccessPanel() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">API Access</h2>
        <p className="text-gray-600 text-xs mt-0.5">Public RPC access information · credential management status</p>
      </div>

      {/* Status banner */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-green-400 mt-1.5 shrink-0" />
          <div className="space-y-2">
            <p className="text-white text-sm font-medium">No API key required for QMS Testnet public RPC</p>
            <p className="text-gray-400 text-sm leading-relaxed">
              The QMS Testnet JSON-RPC endpoints are public. Point any JSON-RPC client, library, or tool (curl, viem, ethers.js, Foundry, Hardhat)
              directly at the endpoints below — authentication happens at the network&apos;s own public RPC layer, not through per-user keys issued by this dashboard.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { label: "Primary RPC", value: RPC_ENDPOINTS[0], accent: "text-cyan-400" },
            { label: "Backup RPC",  value: RPC_ENDPOINTS[1], accent: "text-cyan-400" },
            { label: "Chain ID",    value: `${NETWORK_CONFIG.chainId} (${NETWORK_CONFIG.chainIdHex})`, accent: "text-purple-400" },
            { label: "Explorer API", value: "https://testnet.qmsscan.io/api/v2", accent: "text-cyan-400" },
          ].map(({ label, value, accent }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-gray-500 text-xs">{label}</p>
                <p className={`text-xs font-mono truncate ${accent}`}>{value}</p>
              </div>
              <CopyButton text={value} />
            </div>
          ))}
        </div>

        <p className="text-gray-500 text-xs mt-4">
          Public endpoints are shared infrastructure: send requests sequentially or in small batches, cache responses, and implement client-side backoff
          when a request fails or times out. This dashboard itself applies timeouts and fallback endpoints on every call.
        </p>
      </div>

      {/* Backend-dependent capability table */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <p className="text-gray-500 text-xs font-medium uppercase tracking-widest mb-3">Credential Management</p>
        <div className="space-y-2">
          {BACKEND_FEATURES.map(f => (
            <div key={f.feature} className="bg-[#1a1a1f] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
              <div className="flex items-center gap-2 sm:w-64 shrink-0">
                <span className="w-2 h-2 rounded-full bg-gray-600 shrink-0" />
                <span className="text-gray-300 text-xs">{f.feature}</span>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-800/60 text-gray-500 border border-gray-700/40 w-fit shrink-0">Not Available</span>
              <span className="text-gray-500 text-xs">{f.reason}</span>
            </div>
          ))}
        </div>

        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 mt-4">
          <p className="text-yellow-400/90 text-xs leading-relaxed">
            Why: API keys can only be issued and validated by a backend that receives requests, hashes secrets, and enforces per-key limits.
            This dashboard ships as a static client-side application, so any &quot;key&quot; generated here would be decorative — it would authenticate nothing.
            No fake keys are shown, and no secrets are ever written to localStorage.
          </p>
        </div>
      </div>

      {/* Usage snippets */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
        <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Connecting to the Public RPC</p>
        <div>
          <p className="text-gray-400 text-xs mb-2">curl</p>
          <CodeBlock code={SNIPPET_CURL} />
        </div>
        <div>
          <p className="text-gray-400 text-xs mb-2">viem (TypeScript)</p>
          <CodeBlock code={SNIPPET_VIEM} />
        </div>
        <div>
          <p className="text-gray-400 text-xs mb-2">fetch (JSON-RPC)</p>
          <CodeBlock code={SNIPPET_FETCH} />
        </div>
        <p className="text-gray-500 text-xs">
          More examples — wallet integration, deployment, contract interaction, and post-quantum background — live in the Developer Hub.
        </p>
      </div>
    </div>
  );
}
