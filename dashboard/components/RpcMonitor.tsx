"use client";
import { useState, useEffect, useCallback } from "react";
import {
  checkAllEndpoints,
  runDiagnostics,
  computeStats,
  getHistory,
  PRIMARY_RPC,
  FALLBACK_RPC,
  type MonitorSnapshot,
  type DiagnosticResult,
  type RpcStatus,
} from "@/lib/rpcMonitorService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

const REFRESH_INTERVAL = 15_000;

function StatusDot({ status }: { status: RpcStatus }) {
  const color =
    status === "online"  ? "bg-green-400 animate-pulse" :
    status === "slow"    ? "bg-yellow-400 animate-pulse" :
    status === "offline" ? "bg-red-400" : "bg-gray-500";
  return <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color}`} />;
}

function StatusLabel({ status }: { status: RpcStatus }) {
  const styles: Record<RpcStatus, string> = {
    online:  "text-green-400",
    slow:    "text-yellow-400",
    offline: "text-red-400",
    unknown: "text-gray-500",
  };
  return <span className={`font-semibold text-sm capitalize ${styles[status]}`}>{status}</span>;
}

function LatencyBar({ ms, max = 2000 }: { ms: number | null; max?: number }) {
  if (ms === null) return <span className="text-gray-600 text-xs">—</span>;
  const pct = Math.min(100, Math.round((ms / max) * 100));
  const color = ms < 300 ? "bg-green-500" : ms < 1000 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-[#2a2a30] overflow-hidden max-w-24">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-gray-300 text-xs font-mono">{ms}ms</span>
    </div>
  );
}

export default function RpcMonitor() {
  const [snapshot, setSnapshot]       = useState<MonitorSnapshot | null>(null);
  const [loading, setLoading]         = useState(true);
  const [diagnostics, setDiagnostics] = useState<DiagnosticResult[] | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagRpc, setDiagRpc]         = useState<"primary" | "backup">("primary");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [history, setHistory]         = useState(getHistory());

  const refresh = useCallback(async () => {
    try {
      const snap = await checkAllEndpoints();
      setSnapshot(snap);
      setHistory(getHistory());
      setLastUpdated(new Date());
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, [refresh]);

  const handleRunDiagnostics = async () => {
    setDiagLoading(true);
    setDiagnostics(null);
    const url = diagRpc === "primary" ? PRIMARY_RPC : FALLBACK_RPC;
    const results = await runDiagnostics(url);
    setDiagnostics(results);
    setDiagLoading(false);
  };

  const primaryStats  = computeStats(history, "primary");
  const backupStats   = computeStats(history, "backup");

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-white font-semibold text-lg">RPC Monitor</h2>
        <div className="flex items-center gap-3">
          {lastUpdated && <span className="text-gray-500 text-xs">Updated {lastUpdated.toLocaleTimeString()}</span>}
          <button
            onClick={() => { setLoading(true); refresh(); }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white hover:border-purple-700 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>
      </div>

      <p className="text-gray-600 text-xs">All latency values are client-observed RPC round-trip times, not official network latency.</p>

      {/* Endpoint Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { label: "Primary RPC", key: "primary" as const, url: PRIMARY_RPC, data: snapshot?.primary },
          { label: "Backup RPC",  key: "backup"  as const, url: FALLBACK_RPC, data: snapshot?.backup  },
        ].map(({ label, url, data }) => (
          <div key={label} className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center text-gray-400 text-xs">RPC</div>
                <span className="text-white text-sm font-medium">{label}</span>
              </div>
              {loading ? null : data ? <StatusLabel status={data.status} /> : <span className="text-gray-600 text-xs">—</span>}
            </div>

            {loading ? <LoadingSkeleton lines={4} /> : !data ? null : (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <StatusDot status={data.status} />
                  <span className="text-gray-500 truncate">{url}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Response Time</span>
                  <LatencyBar ms={data.latencyMs} />
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Block Height</span>
                  <span className="text-cyan-400 font-mono">{data.blockNumber?.toLocaleString() ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Chain ID</span>
                  <span className={data.chainIdMatch ? "text-green-400" : "text-red-400"}>
                    {data.chainId ?? "—"} {data.chainIdMatch ? "✓" : "✗"}
                  </span>
                </div>
                {data.error && (
                  <p className="text-red-400 text-xs mt-1 break-all">{data.error}</p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Active RPC indicator */}
      {snapshot && (
        <div className={`rounded-2xl border p-4 flex items-center gap-3 ${
          snapshot.activeRpc === "none"
            ? "bg-red-900/20 border-red-800/50"
            : "bg-[#161618] border-[#1f1f24]"
        }`}>
          <span className={`w-2.5 h-2.5 rounded-full ${snapshot.activeRpc === "none" ? "bg-red-400" : "bg-green-400 animate-pulse"}`} />
          <span className="text-sm text-gray-300">
            {snapshot.activeRpc === "none"
              ? "All RPC endpoints are unreachable."
              : `Active: ${snapshot.activeRpc === "primary" ? "Primary" : "Backup"} RPC`}
          </span>
        </div>
      )}

      {/* Performance Stats */}
      {history.length > 0 && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <h3 className="text-white font-medium mb-4">Performance Statistics</h3>
          <div className="grid grid-cols-2 gap-6">
            {[
              { label: "Primary RPC", stats: primaryStats },
              { label: "Backup RPC",  stats: backupStats },
            ].map(({ label, stats }) => (
              <div key={label}>
                <p className="text-gray-500 text-xs mb-3 font-medium uppercase tracking-widest">{label}</p>
                <div className="space-y-2">
                  {[
                    { k: "Checks",        v: stats.totalChecks.toString() },
                    { k: "Success Rate",  v: `${stats.successRate}%`,
                      color: stats.successRate >= 90 ? "text-green-400" : stats.successRate >= 70 ? "text-yellow-400" : "text-red-400" },
                    { k: "Failures",      v: stats.failureCount.toString(), color: stats.failureCount > 0 ? "text-red-400" : "text-gray-300" },
                    { k: "Avg Latency",   v: stats.avgLatencyMs != null ? `${stats.avgLatencyMs}ms` : "—" },
                    { k: "Min / Max",     v: stats.minLatencyMs != null ? `${stats.minLatencyMs}ms / ${stats.maxLatencyMs}ms` : "—" },
                  ].map(({ k, v, color }) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="text-gray-500">{k}</span>
                      <span className={color ?? "text-gray-300"}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Latency History Chart (simple bar chart without recharts) */}
      {history.length > 1 && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <h3 className="text-white font-medium mb-1">Response Time History</h3>
          <p className="text-gray-600 text-xs mb-4">Last {history.length} checks · client-observed</p>
          <div className="flex items-end gap-0.5 h-24">
            {[...history].reverse().map((entry, i) => {
              const ms  = entry.primaryLatencyMs ?? 0;
              const max = Math.max(...history.map(h => h.primaryLatencyMs ?? 0), 1);
              const pct = Math.min(100, Math.round((ms / max) * 100));
              const color = !entry.primaryOnline ? "bg-red-700/60" : ms < 300 ? "bg-green-600/70" : ms < 1000 ? "bg-yellow-600/70" : "bg-orange-600/70";
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-sm ${color} min-h-[2px]`}
                  style={{ height: `${Math.max(4, pct)}%` }}
                  title={entry.primaryOnline ? `${ms}ms` : "offline"}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-gray-600 text-xs mt-1">
            <span>Older</span>
            <span>Primary RPC</span>
            <span>Latest</span>
          </div>
        </div>
      )}

      {/* Diagnostics */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-medium">RPC Diagnostics</h3>
          <div className="flex items-center gap-2">
            <select
              value={diagRpc}
              onChange={(e) => setDiagRpc(e.target.value as "primary" | "backup")}
              className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-1.5 text-xs text-gray-300 focus:outline-none focus:border-purple-700"
            >
              <option value="primary">Primary RPC</option>
              <option value="backup">Backup RPC</option>
            </select>
            <button
              onClick={handleRunDiagnostics}
              disabled={diagLoading}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-xs font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
            >
              {diagLoading ? "Running…" : "Run Tests"}
            </button>
          </div>
        </div>

        {diagLoading && <LoadingSkeleton lines={5} />}

        {diagnostics && !diagLoading && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b border-[#1f1f24]">
                  <th className="text-left pb-2 font-medium">Method</th>
                  <th className="text-center pb-2 font-medium">Status</th>
                  <th className="text-right pb-2 font-medium">Latency</th>
                  <th className="text-left pb-2 font-medium pl-4">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f24]">
                {diagnostics.map((d) => (
                  <tr key={d.method} className="hover:bg-[#1f1f24]/30">
                    <td className="py-2.5 pr-4 font-mono text-gray-300">{d.method}</td>
                    <td className="py-2.5 text-center">
                      {d.success
                        ? <span className="text-green-400">✓</span>
                        : <span className="text-red-400">✗</span>}
                    </td>
                    <td className="py-2.5 text-right">
                      <LatencyBar ms={d.latencyMs} />
                    </td>
                    <td className="py-2.5 pl-4 font-mono text-gray-500 max-w-xs truncate">
                      {d.success ? d.result : <span className="text-red-400">{d.error}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!diagnostics && !diagLoading && (
          <p className="text-gray-600 text-sm">Click "Run Tests" to test RPC method availability and measure response times.</p>
        )}
      </div>
    </div>
  );
}
