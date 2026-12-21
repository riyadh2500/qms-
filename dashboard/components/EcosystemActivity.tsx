"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  fetchActivityFeed,
  ACTIVITY_KIND_LABELS,
  type ActivityItem,
  type ActivityKind,
} from "@/lib/activityService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

interface EcosystemActivityProps {
  onBlockSelect: (blockNumber: bigint) => void;
  onViewTx: (txHash: string) => void;
}

const KIND_STYLE: Record<ActivityKind, { dot: string; badge: string }> = {
  block:       { dot: "bg-purple-400",   badge: "bg-purple-900/30 text-purple-400 border-purple-800/40" },
  pouw:        { dot: "bg-yellow-400",   badge: "bg-yellow-900/30 text-yellow-400 border-yellow-800/40" },
  transaction: { dot: "bg-cyan-400",     badge: "bg-cyan-900/30 text-cyan-400 border-cyan-800/40" },
  deployment:  { dot: "bg-green-400",    badge: "bg-green-900/30 text-green-400 border-green-800/40" },
  finalized:   { dot: "bg-green-400",    badge: "bg-green-900/30 text-green-400 border-green-800/40" },
};

const ALL_KINDS = Object.keys(ACTIVITY_KIND_LABELS) as ActivityKind[];

export default function EcosystemActivity({ onBlockSelect, onViewTx }: EcosystemActivityProps) {
  const [items, setItems]           = useState<ActivityItem[] | null>(null);
  const [errors, setErrors]         = useState<string[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [enabled, setEnabled]       = useState<Record<ActivityKind, boolean>>({
    block: true, pouw: true, transaction: true, deployment: true, finalized: true,
  });
  const [lastFetch, setLastFetch]   = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (force: boolean) => {
    setRefreshing(true);
    try {
      const res = await fetchActivityFeed(force);
      setItems(res.items);
      setErrors(res.errors);
      setLastFetch(res.fetchedAt);
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)]);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(false); }, [load]);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoRefresh) {
      timerRef.current = setInterval(() => { void load(true); }, 15_000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [autoRefresh, load]);

  const toggleKind = (k: ActivityKind) => {
    setEnabled(prev => ({ ...prev, [k]: !prev[k] }));
  };

  const filtered = (items ?? []).filter(i => enabled[i.kind]);
  const counts: Record<string, number> = {};
  for (const i of items ?? []) counts[i.kind] = (counts[i.kind] ?? 0) + 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-white font-semibold text-lg">Ecosystem Activity</h2>
          <p className="text-gray-600 text-xs mt-0.5">
            Live blocks, transactions, deployments, finalized milestones and PoUW events from QMS Testnet
            {lastFetch ? ` · updated ${new Date(lastFetch).toLocaleTimeString()}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setAutoRefresh(v => !v)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${autoRefresh ? "border-green-800/50 text-green-400 bg-green-900/20" : "border-[#2a2a30] text-gray-400 hover:text-white"}`}>
            {autoRefresh ? "● Auto (15s)" : "○ Auto off"}
          </button>
          <button onClick={() => void load(true)} disabled={refreshing}
            className="text-xs px-3 py-1.5 rounded-lg bg-[#1a1a1f] border border-[#2a2a30] text-gray-400 hover:text-white disabled:opacity-50 transition-colors">
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5 bg-[#161618] border border-[#1f1f24] rounded-2xl p-2">
        {ALL_KINDS.map(k => (
          <button key={k} onClick={() => toggleKind(k)}
            className={`text-xs px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${enabled[k] ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "bg-[#1a1a1f] text-gray-500 hover:text-white"}`}>
            {ACTIVITY_KIND_LABELS[k]}
            <span className="text-gray-500 text-[10px]">{counts[k] ?? 0}</span>
          </button>
        ))}
      </div>

      {errors.length > 0 && (
        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-2xl p-3">
          <p className="text-yellow-400/90 text-xs">Partial feed — some sources failed: {errors.join(" · ")}</p>
        </div>
      )}

      {/* Feed */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        {!items ? (
          <LoadingSkeleton lines={6} />
        ) : filtered.length === 0 ? (
          <p className="text-gray-600 text-sm text-center py-8">No activity matches the selected filters.</p>
        ) : (
          <ul className="space-y-1.5">
            {filtered.map(item => {
              const style = KIND_STYLE[item.kind];
              return (
                <li key={item.id} className="bg-[#1a1a1f] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${style.badge}`}>{ACTIVITY_KIND_LABELS[item.kind]}</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-gray-300 text-xs leading-relaxed break-all">{item.detail}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
                      {item.blockNumber !== null && (
                        <button onClick={() => onBlockSelect(BigInt(item.blockNumber as number))}
                          className="text-purple-400 hover:text-purple-300 text-xs font-mono">#{item.blockNumber} ↗</button>
                      )}
                      {item.txHash && (
                        <button onClick={() => onViewTx(item.txHash as string)}
                          className="text-purple-400 hover:text-purple-300 text-xs font-mono">{(item.txHash as string).slice(0, 14)}… ↗</button>
                      )}
                      {item.address && (
                        <span className="text-gray-600 text-xs font-mono">{item.address.slice(0, 14)}…</span>
                      )}
                      <span className="text-gray-600 text-xs">{new Date(item.timestampMs).toLocaleString()}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-gray-600 text-xs mt-3">
          Feed entries come from live QMSScan Blockscout responses and the RPC finalized tag. Contract deployments appear only when the explorer
          reports a created contract for the transaction. Auto-refresh polls every 15 seconds and stops when toggled off.
        </p>
      </div>
    </div>
  );
}
