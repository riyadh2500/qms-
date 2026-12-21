"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  getFinalityStatus,
  getRecentFinalityBlocks,
  getFinalityDelayStats,
  type FinalityStatus,
  type FinalityBlock,
} from "@/lib/finalityService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import CopyButton from "@/components/ui/CopyButton";

interface FinalityIntelligenceProps {
  onBlockSelect: (blockNumber: bigint) => void;
}

const REFRESH_MS = 15_000;

function relativeTime(isoOrUnix: string | number): string {
  const ms = typeof isoOrUnix === "number"
    ? isoOrUnix
    : new Date(isoOrUnix).getTime();
  const diff = Math.floor((Date.now() - ms) / 1000);
  if (diff < 0)    return "just now";
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function FinalityBadge({ status }: { status: "finalized" | "unfinalized" | "unknown" }) {
  if (status === "finalized")
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-900/40 text-green-400 border border-green-800/50">✓ Finalized</span>;
  if (status === "unfinalized")
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-900/40 text-yellow-400 border border-yellow-800/50">◌ Unfinalized</span>;
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-800 text-gray-500">— Unknown</span>;
}

function StatCard({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: string; accent?: string }) {
  return (
    <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
      <p className="text-gray-500 text-xs mb-2">{label}</p>
      <p className={`font-bold text-2xl ${accent ?? "text-white"}`}>{value}</p>
      {sub && <p className="text-gray-600 text-xs mt-1">{sub}</p>}
    </div>
  );
}

export default function FinalityIntelligence({ onBlockSelect }: FinalityIntelligenceProps) {
  const [status, setStatus]       = useState<FinalityStatus | null>(null);
  const [blocks, setBlocks]       = useState<FinalityBlock[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [delayStats, setDelayStats]   = useState(getFinalityDelayStats());
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [s, b] = await Promise.all([
        getFinalityStatus(),
        getRecentFinalityBlocks(20),
      ]);
      if (!mountedRef.current) return;
      setStatus(s);
      setBlocks(b);
      setDelayStats(getFinalityDelayStats());
      setLastUpdated(new Date());
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e instanceof Error ? e.message : "Failed to fetch finality data.");
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => { mountedRef.current = false; clearInterval(timer); };
  }, [refresh]);

  const avgBlockTimeSec = status?.avgBlockTimeMs != null
    ? (status.avgBlockTimeMs / 1000).toFixed(1)
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Finality Intelligence</h2>
          <p className="text-gray-600 text-xs mt-0.5">
            QMS uses a PQ finality layer — blocks are explicitly marked final by a permissioned finalizer set.
          </p>
        </div>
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

      {/* Error */}
      {error && (
        <div className="bg-red-900/20 border border-red-800/50 rounded-2xl p-4 flex items-center justify-between">
          <p className="text-red-400 text-sm">{error}</p>
          <button onClick={() => { setLoading(true); refresh(); }} className="text-xs text-red-400 border border-red-800/50 px-3 py-1.5 rounded-lg hover:bg-red-900/30 transition-colors">Retry</button>
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <LoadingSkeleton lines={2} />
            </div>
          ))
        ) : (
          <>
            <StatCard
              label="Latest Block"
              value={status?.latestBlock.toLocaleString() ?? "—"}
              sub="Chain head"
              accent="text-white"
            />
            <StatCard
              label="Finalized Block"
              value={status?.finalizedBlock.toLocaleString() ?? "—"}
              sub="Permanently settled"
              accent="text-green-400"
            />
            <StatCard
              label="Finality Gap"
              value={status?.finalityGap != null ? `${status.finalityGap} blocks` : "—"}
              sub={status?.finalityGap != null && avgBlockTimeSec
                ? `~${(status.finalityGap * parseFloat(avgBlockTimeSec)).toFixed(0)}s`
                : undefined}
              accent={status?.finalityGap != null && status.finalityGap <= 5 ? "text-green-400" : "text-yellow-400"}
            />
            <StatCard
              label="Finalized (last 50)"
              value={status?.finalizedPct != null ? `${status.finalizedPct}%` : "—"}
              sub="Of observed window"
              accent={status?.finalizedPct != null && status.finalizedPct > 90 ? "text-green-400" : "text-yellow-400"}
            />
          </>
        )}
      </div>

      {/* Finality Monitor */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Finality Monitor</h3>
          {!loading && status && (
            <span className={`ml-auto text-xs px-2 py-0.5 rounded-full border ${
              status.finalityGap <= 5
                ? "bg-green-900/30 text-green-400 border-green-800/50"
                : "bg-yellow-900/30 text-yellow-400 border-yellow-800/50"
            }`}>
              {status.finalityGap <= 5 ? "Healthy" : "Lagging"}
            </span>
          )}
        </div>

        {loading ? <LoadingSkeleton lines={5} /> : !status ? null : (
          <div className="divide-y divide-[#1f1f24]">
            {[
              { label: "Latest Block",          value: status.latestBlock.toLocaleString(),    color: "text-white" },
              { label: "Finalized Block (RPC)",  value: status.finalizedBlock.toLocaleString(), color: "text-green-400" },
              { label: "Safe Block (RPC)",       value: status.safeBlock.toLocaleString(),      color: "text-cyan-400" },
              { label: "Finality Gap",           value: `${status.finalityGap} block${status.finalityGap !== 1 ? "s" : ""}`, color: status.finalityGap <= 5 ? "text-green-400" : "text-yellow-400" },
              { label: "Avg Block Time",         value: avgBlockTimeSec != null ? `${avgBlockTimeSec}s` : "—", color: "text-gray-300" },
              { label: "Data Sources",           value: "eth_getBlockByNumber[finalized/safe] + QMSScan API", color: "text-gray-500" },
            ].map(({ label, value, color }) => (
              <div key={label} className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 text-xs">{label}</span>
                <span className={`text-sm font-mono ${color}`}>{value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Finality Analytics */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Finality Analytics</h3>
          <span className="text-gray-600 text-xs ml-1">— observed this session</span>
        </div>

        {delayStats.sampleCount === 0 ? (
          <p className="text-gray-600 text-sm">
            No finality transitions observed yet. Delay data accumulates as blocks move from unfinalized → finalized during this session.
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Avg Delay",    value: delayStats.avgDelayMs != null ? `${(delayStats.avgDelayMs / 1000).toFixed(1)}s` : "—" },
              { label: "Fastest",      value: delayStats.minDelayMs != null ? `${(delayStats.minDelayMs / 1000).toFixed(1)}s` : "—", accent: "text-green-400" },
              { label: "Slowest",      value: delayStats.maxDelayMs != null ? `${(delayStats.maxDelayMs / 1000).toFixed(1)}s` : "—", accent: "text-yellow-400" },
              { label: "Sample Count", value: delayStats.sampleCount.toString() },
            ].map(({ label, value, accent }) => (
              <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 text-center">
                <p className="text-gray-500 text-xs mb-1">{label}</p>
                <p className={`font-bold text-lg ${accent ?? "text-white"}`}>{value}</p>
              </div>
            ))}
          </div>
        )}

        <p className="text-gray-700 text-xs mt-3">
          Delay = time between first observation as unfinalized and first observation as finalized.
          Not the actual on-chain finalization time. Accumulates with each 15-second refresh cycle.
        </p>
      </div>

      {/* Finality Timeline */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Finality Timeline</h3>
          <span className="text-gray-600 text-xs ml-auto">Last 20 blocks · click to explore</span>
        </div>

        {loading ? (
          <LoadingSkeleton lines={6} />
        ) : blocks.length === 0 ? (
          <p className="text-gray-500 text-sm">No blocks loaded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 text-xs border-b border-[#1f1f24]">
                  <th className="text-left pb-2 font-medium">Block</th>
                  <th className="text-left pb-2 font-medium">Status</th>
                  <th className="text-left pb-2 font-medium hidden sm:table-cell">Hash</th>
                  <th className="text-right pb-2 font-medium">Txns</th>
                  <th className="text-right pb-2 font-medium">Age</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f24]">
                {blocks.map((block) => (
                  <tr
                    key={block.height}
                    onClick={() => onBlockSelect(BigInt(block.height))}
                    className="hover:bg-[#1f1f24]/50 cursor-pointer transition-colors group"
                  >
                    <td className="py-2.5 pr-3">
                      <span className="text-cyan-400 font-mono font-bold group-hover:text-purple-400 transition-colors">
                        {block.height.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <FinalityBadge status={block.finality} />
                    </td>
                    <td className="py-2.5 pr-3 hidden sm:table-cell">
                      <div className="flex items-center gap-1.5">
                        <span className="text-gray-500 font-mono text-xs">
                          {block.hash.slice(0, 12)}…{block.hash.slice(-6)}
                        </span>
                        <CopyButton text={block.hash} />
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <span className={`text-xs font-medium ${block.txCount > 0 ? "text-purple-400" : "text-gray-600"}`}>
                        {block.txCount}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <span className="text-gray-500 text-xs">{relativeTime(block.timestamp)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Info box */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <p className="text-gray-500 text-xs font-medium mb-2 uppercase tracking-widest">How QMS Finality Works</p>
        <p className="text-gray-400 text-sm leading-relaxed">
          QMS uses a post-quantum finality layer. A permissioned set of finalizers sign blocks using a hybrid ML-DSA-44 + Ed25519 signature. Once a block receives a finalization proof (included in a later block), it and all its ancestors become permanently settled. The <code className="text-cyan-400 text-xs bg-[#1a1a1f] px-1 py-0.5 rounded">finalized</code> RPC tag reflects this directly — the gap between latest and finalized is typically 1–3 blocks on this testnet.
        </p>
      </div>
    </div>
  );
}
