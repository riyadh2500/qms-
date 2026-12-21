"use client";
import { useState, useEffect, useCallback } from "react";
import {
  getNetworkStatus,
  getNetworkStatistics,
  getLatestBlocks,
  type BlockSummary,
  type NetworkStatus,
  type NetworkStatistics,
} from "@/lib/qmsService";
import CopyButton from "@/components/ui/CopyButton";

interface NetworkDashboardProps {
  onBlockSelect: (blockNumber: bigint) => void;
}

function relativeTime(timestamp: number): string {
  const diff = Math.floor(Date.now() / 1000) - timestamp;
  if (diff < 0)    return "just now";
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function truncateHash(hash: string, start = 10, end = 8): string {
  if (!hash || hash.length < start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

// ─── Sparkline (mini SVG bar chart) ──────────────────────────────────────────

function Sparkline({ values, color = "#a855f7" }: { values: number[]; color?: string }) {
  if (!values.length) return null;
  const max  = Math.max(...values) || 1;
  const w    = 80;
  const h    = 28;
  const step = w / (values.length - 1 || 1);
  const pts  = values
    .map((v, i) => `${i * step},${h - (v / max) * h}`)
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="opacity-70">
      <defs>
        <linearGradient id={`sg-${color.replace("#","")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
      <polygon points={`0,${h} ${pts} ${(values.length - 1) * step},${h}`}
        fill={`url(#sg-${color.replace("#","")})`} />
    </svg>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, sub, icon, accent, sparkValues, loading,
}: {
  label:        string;
  value:        string;
  sub?:         string;
  icon:         React.ReactNode;
  accent:       string;      // tailwind text colour class
  sparkValues?: number[];
  loading:      boolean;
}) {
  return (
    <div className="relative bg-[#111113] border border-[#1e1e22] rounded-2xl p-5 overflow-hidden group
                    hover:border-[#2a2a35] transition-colors duration-300">
      {/* Subtle glow on hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500
                      bg-gradient-to-br from-purple-900/10 via-transparent to-transparent pointer-events-none" />

      <div className="flex items-start justify-between mb-3">
        <div className="w-9 h-9 rounded-xl bg-[#1a1a1f] flex items-center justify-center shrink-0">
          {icon}
        </div>
        {sparkValues && <Sparkline values={sparkValues} />}
      </div>

      {loading ? (
        <div className="space-y-2 mt-1">
          <div className="h-7 w-28 bg-[#1a1a1f] rounded-lg animate-pulse" />
          <div className="h-3 w-20 bg-[#1a1a1f] rounded animate-pulse" />
        </div>
      ) : (
        <>
          <p className={`font-bold text-2xl tracking-tight ${accent}`}>{value}</p>
          <p className="text-gray-500 text-xs mt-1">{label}</p>
          {sub && <p className="text-gray-600 text-[11px] mt-0.5">{sub}</p>}
        </>
      )}
    </div>
  );
}

// ─── Live dot indicator ───────────────────────────────────────────────────────

function LiveDot({ active }: { active: boolean }) {
  return (
    <span className="relative flex items-center justify-center w-2.5 h-2.5">
      {active && (
        <span className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-50 animate-ping" />
      )}
      <span className={`relative inline-flex rounded-full w-2 h-2 ${active ? "bg-green-400" : "bg-red-500"}`} />
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function NetworkDashboard({ onBlockSelect }: NetworkDashboardProps) {
  const [status,      setStatus]      = useState<NetworkStatus | null>(null);
  const [stats,       setStats]       = useState<NetworkStatistics | null>(null);
  const [blocks,      setBlocks]      = useState<BlockSummary[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tick,        setTick]        = useState(0); // for countdown

  // Sparkline history
  const [txHistory, setTxHistory]     = useState<number[]>([]);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const [netStatus, netStats, latestBlocks] = await Promise.all([
        getNetworkStatus(),
        getNetworkStatistics(),
        getLatestBlocks(12),
      ]);
      setStatus(netStatus);
      setStats(netStats);
      setBlocks(latestBlocks);
      setLastUpdated(new Date());
      // Build sparkline from block tx counts
      setTxHistory(prev => {
        const count = netStats?.totalTransactions ?? 0;
        const next = [...prev, count].slice(-20);
        return next;
      });
    } catch {
      setError("RPC connection failed. Retrying…");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const data  = setInterval(fetchData, 15_000);
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => { clearInterval(data); clearInterval(timer); };
  }, [fetchData]);

  // countdown until next refresh (0-14s)
  const countdown = lastUpdated
    ? Math.max(0, 15 - Math.floor((Date.now() - lastUpdated.getTime()) / 1000))
    : 15;

  const latestBlock = blocks[0] ?? null;

  // Block tx sparkline (last 10 blocks)
  const blockTxCounts = blocks.slice(0, 10).map(b => b.transactionCount).reverse();

  return (
    <div className="space-y-6 max-w-6xl mx-auto">

      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-white font-bold text-xl tracking-tight">Network Overview</h1>
          <p className="text-gray-500 text-xs mt-0.5">
            QMS Testnet 2 · Chain ID 19480 · Real-time data
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Live badge */}
          <div className="flex items-center gap-1.5 bg-[#111113] border border-[#1e1e22] rounded-full px-3 py-1.5">
            <LiveDot active={!error && !loading} />
            <span className="text-xs text-gray-300">
              {error ? "Offline" : loading ? "Connecting…" : "Live"}
            </span>
          </div>

          {/* Countdown */}
          {lastUpdated && !error && (
            <div className="flex items-center gap-1.5 bg-[#111113] border border-[#1e1e22] rounded-full px-3 py-1.5">
              <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-xs text-gray-400 tabular-nums">
                {countdown}s
              </span>
            </div>
          )}

          {/* Refresh button */}
          <button
            onClick={() => { setLoading(true); fetchData(); }}
            className="flex items-center gap-1.5 bg-[#111113] border border-[#1e1e22] hover:border-purple-700
                       rounded-full px-3 py-1.5 text-gray-400 hover:text-white text-xs transition-all"
          >
            <svg className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>
      </div>

      {/* ── Error banner ────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center justify-between bg-red-950/40 border border-red-800/40
                        rounded-2xl px-5 py-3.5">
          <div className="flex items-center gap-3">
            <svg className="w-4 h-4 text-red-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-red-400 text-sm">{error}</span>
          </div>
          <button
            onClick={() => { setLoading(true); fetchData(); }}
            className="text-xs text-red-400 border border-red-800/50 px-3 py-1.5 rounded-full
                       hover:bg-red-900/30 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Hero metric row ──────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          label="Network Status"
          value={loading ? "—" : status?.isConnected ? "Online" : "Offline"}
          sub={`Chain ${status?.chainId ?? "19480"}`}
          accent={status?.isConnected ? "text-green-400" : "text-red-400"}
          loading={loading}
          icon={
            <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          }
        />

        <StatCard
          label="Block Height"
          value={loading ? "—" : stats?.latestBlockNumber != null
            ? stats.latestBlockNumber.toLocaleString() : "—"}
          sub="Latest confirmed"
          accent="text-white"
          loading={loading}
          sparkValues={blockTxCounts.length ? blockTxCounts : undefined}
          icon={
            <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          }
        />

        <StatCard
          label="Avg Block Time"
          value={loading ? "—" : stats?.avgBlockTime != null ? `${stats.avgBlockTime}s` : "~16s"}
          sub="Estimated finality"
          accent="text-cyan-400"
          loading={loading}
          icon={
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />

        <StatCard
          label="Total Txns"
          value={loading ? "—" : stats?.totalTransactions != null
            ? stats.totalTransactions.toLocaleString() : "—"}
          sub="Last 20 blocks"
          accent="text-purple-400"
          loading={loading}
          sparkValues={txHistory}
          icon={
            <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
          }
        />

        <StatCard
          label="Gas Price"
          value="0.1 Gwei"
          sub="100,000,014 Wei"
          accent="text-orange-400"
          loading={loading}
          icon={
            <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          }
        />

        <StatCard
          label="Explorer"
          value="qmsscan.io"
          sub="testnet.qmsscan.io"
          accent="text-pink-400"
          loading={false}
          icon={
            <svg className="w-4 h-4 text-pink-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          }
        />
      </div>

      {/* ── Latest block highlight ───────────────────────────────────── */}
      {!loading && latestBlock && (
        <div
          onClick={() => onBlockSelect(BigInt(latestBlock.number))}
          className="cursor-pointer group relative bg-gradient-to-r from-purple-900/20 via-[#111113] to-[#111113]
                     border border-purple-800/30 hover:border-purple-700/60 rounded-2xl px-6 py-4
                     flex items-center gap-6 flex-wrap transition-all duration-300"
        >
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-purple-900/40 border border-purple-700/30
                            flex items-center justify-center">
              <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <div>
              <p className="text-purple-400 text-xs font-medium">Latest Block</p>
              <p className="text-white font-bold text-lg font-mono">
                #{latestBlock.number.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-gray-500 text-xs">Hash</span>
            <span className="text-cyan-400 font-mono text-sm truncate">
              {truncateHash(latestBlock.hash, 14, 10)}
            </span>
            <CopyButton text={latestBlock.hash} />
          </div>

          <div className="flex items-center gap-6 ml-auto text-sm flex-wrap">
            <div>
              <p className="text-gray-500 text-xs">Transactions</p>
              <p className={`font-semibold ${latestBlock.transactionCount > 0 ? "text-purple-400" : "text-gray-500"}`}>
                {latestBlock.transactionCount}
              </p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Age</p>
              <p className="text-white font-semibold">{relativeTime(latestBlock.timestamp)}</p>
            </div>
            <div className="flex items-center gap-1 text-gray-500 group-hover:text-purple-400 transition-colors">
              <span className="text-xs">View</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </div>
      )}

      {/* ── Latest Blocks table ──────────────────────────────────────── */}
      <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl overflow-hidden">
        {/* Table header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e1e22]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#1a1a1f] flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
            </div>
            <span className="text-white font-semibold text-sm">Latest Blocks</span>
            <span className="text-xs text-gray-600 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
              {blocks.length} blocks
            </span>
          </div>
          <span className="text-gray-600 text-xs">Auto-updates every 15s</span>
        </div>

        {/* Column headers */}
        <div className="grid grid-cols-12 px-6 py-2.5 text-[11px] font-semibold text-gray-600 uppercase tracking-wider
                        border-b border-[#1e1e22] bg-[#0d0d0f]">
          <span className="col-span-2">Block</span>
          <span className="col-span-5">Hash</span>
          <span className="col-span-2">Miner</span>
          <span className="col-span-1 text-center">Txns</span>
          <span className="col-span-2 text-right">Age</span>
        </div>

        {/* Rows */}
        {loading ? (
          <div className="space-y-0">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 px-6 py-3.5 border-b border-[#1e1e22] animate-pulse">
                <div className="col-span-2 h-4 bg-[#1a1a1f] rounded w-20" />
                <div className="col-span-5 h-4 bg-[#1a1a1f] rounded w-40" />
                <div className="col-span-2 h-4 bg-[#1a1a1f] rounded w-24" />
                <div className="col-span-1 h-4 bg-[#1a1a1f] rounded w-6 mx-auto" />
                <div className="col-span-2 h-4 bg-[#1a1a1f] rounded w-16 ml-auto" />
              </div>
            ))}
          </div>
        ) : blocks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-600">
            <svg className="w-10 h-10 mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
            <p className="text-sm">No blocks available</p>
          </div>
        ) : (
          blocks.map((block, idx) => (
            <div
              key={block.number}
              onClick={() => onBlockSelect(BigInt(block.number))}
              className={`grid grid-cols-12 px-6 py-3.5 cursor-pointer transition-all duration-150
                          border-b border-[#1e1e22] last:border-0 group
                          hover:bg-[#1a1a1f]/60
                          ${idx === 0 ? "bg-purple-900/5" : ""}`}
            >
              {/* Block number */}
              <div className="col-span-2 flex items-center gap-2">
                {idx === 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse shrink-0" />
                )}
                <span className="text-purple-400 font-mono font-semibold text-sm
                                 group-hover:text-purple-300 transition-colors">
                  {block.number.toLocaleString()}
                </span>
              </div>

              {/* Hash */}
              <div className="col-span-5 flex items-center gap-2 min-w-0">
                <span className="text-gray-400 font-mono text-xs truncate">
                  {truncateHash(block.hash, 12, 8)}
                </span>
              </div>

              {/* Miner (placeholder) */}
              <div className="col-span-2 flex items-center">
                <span className="text-gray-600 text-xs font-mono">
                  {block.miner ? truncateHash(block.miner, 6, 4) : "—"}
                </span>
              </div>

              {/* Tx count */}
              <div className="col-span-1 flex items-center justify-center">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full
                  ${block.transactionCount > 0
                    ? "bg-purple-900/40 text-purple-400"
                    : "text-gray-600"}`}>
                  {block.transactionCount}
                </span>
              </div>

              {/* Age */}
              <div className="col-span-2 flex items-center justify-end gap-1">
                <span className="text-gray-500 text-xs">{relativeTime(block.timestamp)}</span>
                <svg className="w-3 h-3 text-gray-700 group-hover:text-purple-500 transition-colors shrink-0"
                  fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between text-xs text-gray-700 px-1">
        <span>QMS Testnet 2 · RPC: rpc.testnet.qms.finance</span>
        {lastUpdated && (
          <span>Last updated: {lastUpdated.toLocaleTimeString()}</span>
        )}
      </div>
    </div>
  );
}
