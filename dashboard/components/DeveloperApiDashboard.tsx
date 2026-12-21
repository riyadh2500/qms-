"use client";
import { useState, useEffect, useCallback } from "react";
import {
  RPC_METHOD_CATALOG,
  RPC_ENDPOINTS,
  NETWORK_CONFIG,
  endpointUrl,
  executeCataloguedMethod,
  executeJsonRpc,
  probeMethodSupport,
  getApiHistory,
  clearApiHistory,
  type MethodSupport,
  type RpcEndpointName,
  type ApiTestResult,
  type RpcMethodSpec,
} from "@/lib/apiService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

function StatusDot({ ok, pending }: { ok: boolean | null; pending?: boolean }) {
  const color = pending ? "bg-gray-500 animate-pulse" : ok === true ? "bg-green-400" : ok === false ? "bg-red-400" : "bg-gray-600";
  return <span className={`w-2 h-2 rounded-full shrink-0 ${color}`} />;
}

export default function DeveloperApiDashboard() {
  const [support, setSupport]         = useState<Record<string, MethodSupport>>({});
  const [probing, setProbing]         = useState(false);

  const [endpointName, setEndpointName] = useState<RpcEndpointName>("primary");
  const [selectedMethod, setSelectedMethod] = useState<RpcMethodSpec>(RPC_METHOD_CATALOG[0]);
  const [paramsText, setParamsText]   = useState(JSON.stringify(RPC_METHOD_CATALOG[0].templateParams, null, 2));
  const [customMode, setCustomMode]   = useState(false);
  const [customBody, setCustomBody]   = useState('{\n  "jsonrpc": "2.0",\n  "id": 1,\n  "method": "eth_blockNumber",\n  "params": []\n}');
  const [lastResult, setLastResult]   = useState<ApiTestResult | null>(null);
  const [sending, setSending]         = useState(false);
  const [history, setHistory]         = useState<ApiTestResult[]>([]);
  const [paramsError, setParamsError] = useState<string | null>(null);

  const runProbe = useCallback(async () => {
    setProbing(true);
    try {
      const results = await probeMethodSupport(endpointUrl(endpointName));
      const map: Record<string, MethodSupport> = {};
      for (const r of results) map[r.method] = r;
      setSupport(map);
    } finally {
      setProbing(false);
    }
  }, [endpointName]);

  useEffect(() => { void runProbe(); }, [runProbe]);
  useEffect(() => { setHistory(getApiHistory()); }, [lastResult]);

  const handleMethodSelect = (spec: RpcMethodSpec) => {
    setSelectedMethod(spec);
    setParamsText(JSON.stringify(spec.templateParams, null, 2));
    setParamsError(null);
  };

  const handleSend = async () => {
    setSending(true); setParamsError(null);
    try {
      const endpoint = endpointUrl(endpointName);
      if (customMode) {
        setLastResult(await executeJsonRpc(endpoint, customBody));
      } else {
        let params: unknown[];
        try { params = JSON.parse(paramsText) as unknown[]; }
        catch { setParamsError("Params must be valid JSON."); return; }
        if (!Array.isArray(params)) { setParamsError("Params must be a JSON array."); return; }
        setLastResult(await executeCataloguedMethod(selectedMethod, endpoint, params));
      }
    } finally {
      setSending(false);
      setHistory(getApiHistory());
    }
  };

  const supportedCount = Object.values(support).filter(s => s.supported === true).length;
  const checkedCount   = Object.values(support).filter(s => s.supported !== null).length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">Developer API</h2>
        <p className="text-gray-600 text-xs mt-0.5">Public QMS Testnet JSON-RPC · live endpoint tester · no API key required</p>
      </div>

      {/* Endpoints & network config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">RPC Endpoints</p>
          {RPC_ENDPOINTS.map((url, idx) => (
            <div key={url} className="bg-[#1a1a1f] rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-gray-400 text-xs">{idx === 0 ? "Primary" : "Backup"}</p>
                <p className="text-cyan-400 text-xs font-mono truncate">{url}</p>
              </div>
              <CopyButton text={url} />
            </div>
          ))}
        </div>
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Network Configuration</p>
          {[
            { label: "Network",   value: NETWORK_CONFIG.networkName },
            { label: "Chain ID",  value: `${NETWORK_CONFIG.chainId} (${NETWORK_CONFIG.chainIdHex})` },
            { label: "Currency",  value: `${NETWORK_CONFIG.currency.symbol} · ${NETWORK_CONFIG.currency.decimals} decimals` },
            { label: "Explorer",  value: NETWORK_CONFIG.blockExplorer },
          ].map(({ label, value }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-gray-500 text-xs">{label}</p>
                <p className="text-gray-300 text-xs font-mono truncate">{value}</p>
              </div>
              <CopyButton text={value} />
            </div>
          ))}
        </div>
      </div>

      {/* Method catalogue with live-verified support */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Supported JSON-RPC Methods</p>
          <div className="flex items-center gap-3">
            <span className="text-gray-600 text-xs">{supportedCount}/{RPC_METHOD_CATALOG.length} verified{checkedCount < RPC_METHOD_CATALOG.length ? " (probing…)" : ""}</span>
            <button onClick={() => void runProbe()} disabled={probing}
              className="text-xs text-purple-400 hover:text-purple-300 border border-purple-800/40 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50">
              {probing ? "Probing…" : "Re-verify"}
            </button>
          </div>
        </div>
        {probing && checkedCount === 0 ? <LoadingSkeleton lines={4} /> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {RPC_METHOD_CATALOG.map(spec => {
              const s = support[spec.method];
              const supported = s?.supported ?? null;
              return (
                <div key={spec.method}
                  className={`bg-[#1a1a1f] border rounded-xl p-3 flex items-start gap-2 cursor-pointer transition-colors ${selectedMethod.method === spec.method && !customMode ? "border-purple-700/60" : "border-[#2a2a30] hover:border-purple-800/40"}`}
                  onClick={() => { setCustomMode(false); handleMethodSelect(spec); }}>
                  <StatusDot ok={supported} pending={supported === null && probing} />
                  <div className="min-w-0">
                    <p className="text-white text-xs font-mono">{spec.method}</p>
                    <p className="text-gray-500 text-xs">{spec.description}</p>
                    <p className={`text-xs mt-0.5 ${supported === true ? "text-green-400" : supported === false ? "text-red-400" : "text-gray-600"}`}>
                      {supported === true ? "supported (verified live)" : supported === false ? `not available${s?.note ? ` — ${s.note}` : ""}` : "not checked yet"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Request tester */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">RPC Endpoint Tester</p>
          <div className="flex gap-2">
            <button onClick={() => setCustomMode(false)}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${!customMode ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
              Method builder
            </button>
            <button onClick={() => setCustomMode(true)}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${customMode ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
              Custom JSON-RPC
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-gray-500 text-xs block mb-1">Endpoint</label>
            <select value={endpointName} onChange={e => setEndpointName(e.target.value as RpcEndpointName)}
              className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
              <option value="primary">Primary ({RPC_ENDPOINTS[0]})</option>
              <option value="backup">Backup ({RPC_ENDPOINTS[1]})</option>
            </select>
          </div>
          {!customMode && (
            <div>
              <label className="text-gray-500 text-xs block mb-1">Method</label>
              <select value={selectedMethod.method} onChange={e => handleMethodSelect(RPC_METHOD_CATALOG.find(m => m.method === e.target.value) ?? RPC_METHOD_CATALOG[0])}
                className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none">
                {RPC_METHOD_CATALOG.map(m => <option key={m.method} value={m.method}>{m.method}</option>)}
              </select>
            </div>
          )}
          <button onClick={handleSend} disabled={sending}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all">
            {sending ? "Sending…" : "Send Request"}
          </button>
        </div>

        {!customMode ? (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-gray-500 text-xs">Params (JSON array)</label>
              <CopyButton text={paramsText} />
            </div>
            <textarea value={paramsText} onChange={e => { setParamsText(e.target.value); setParamsError(null); }} rows={4}
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-gray-300 font-mono focus:outline-none focus:border-purple-700 resize-none" />
            {paramsError && <p className="text-red-400 text-xs mt-1">{paramsError}</p>}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-gray-500 text-xs">Raw JSON-RPC body</label>
              <CopyButton text={customBody} />
            </div>
            <textarea value={customBody} onChange={e => setCustomBody(e.target.value)} rows={6}
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-gray-300 font-mono focus:outline-none focus:border-purple-700 resize-none" />
          </div>
        )}

        {lastResult && (
          <div className="space-y-3 pt-2">
            <div className={`rounded-xl p-3 flex flex-wrap items-center gap-3 ${lastResult.success ? "bg-green-900/20 border border-green-800/40" : "bg-red-900/20 border border-red-800/40"}`}>
              <StatusDot ok={lastResult.success} />
              <span className={`text-sm font-medium ${lastResult.success ? "text-green-400" : "text-red-400"}`}>{lastResult.success ? "Success" : "Failed"}</span>
              <span className="text-gray-400 text-xs font-mono">{lastResult.method}</span>
              <span className="text-gray-500 text-xs">· {lastResult.latencyMs} ms</span>
              <span className="text-gray-600 text-xs ml-auto">{new Date(lastResult.timestamp).toLocaleTimeString()}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-gray-500 text-xs">Request</span>
                  <CopyButton text={lastResult.requestBody} />
                </div>
                <pre className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 text-xs text-gray-400 font-mono overflow-x-auto max-h-56 overflow-y-auto whitespace-pre-wrap break-all">{lastResult.requestBody}</pre>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-gray-500 text-xs">Response</span>
                  <CopyButton text={lastResult.response} />
                </div>
                <pre className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 text-xs text-cyan-400 font-mono overflow-x-auto max-h-56 overflow-y-auto whitespace-pre-wrap break-all">{lastResult.response}</pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Session history */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">API Test History (this session)</p>
          {history.length > 0 && (
            <button onClick={() => { clearApiHistory(); setHistory([]); }} className="text-xs text-gray-600 hover:text-gray-400">Clear</button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-gray-600 text-sm text-center py-6">No requests sent yet in this session. History is kept in memory only and is never persisted.</p>
        ) : (
          <div className="space-y-2">
            {history.map(h => (
              <div key={h.id} className="bg-[#1a1a1f] rounded-xl p-3 flex flex-wrap items-center gap-3">
                <StatusDot ok={h.success} />
                <span className="text-white text-xs font-mono">{h.method}</span>
                <span className="text-gray-500 text-xs truncate max-w-xs font-mono">{h.endpoint.replace("https://", "")}</span>
                <span className={`text-xs ${h.success ? "text-green-400" : "text-red-400"}`}>{h.latencyMs} ms</span>
                <span className="text-gray-600 text-xs ml-auto">{new Date(h.timestamp).toLocaleTimeString()}</span>
                <CopyButton text={h.response} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
