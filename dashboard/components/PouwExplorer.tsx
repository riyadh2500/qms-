"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  getLatestPoUWBlocks,
  getPoUWBlockByNumber,
  getPoUWNetworkStats,
  formatWeiToQms,
  type PoUWBlockData,
  type PoUWNetworkStats,
} from "@/lib/pouwService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import CopyButton from "@/components/ui/CopyButton";

interface PouwExplorerProps {
  onBlockSelect: (blockNumber: bigint) => void;
}

const PAGE_SIZE = 10;

function relativeTime(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 0)    return "just now";
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function FinalityBadge({ status }: { status: string }) {
  if (status === "finalized")
    return <span className="px-2 py-0.5 rounded-full text-xs bg-green-900/40 text-green-400 border border-green-800/50">Finalized</span>;
  return <span className="px-2 py-0.5 rounded-full text-xs bg-yellow-900/40 text-yellow-400 border border-yellow-800/50">Unfinalized</span>;
}

function NA({ reason }: { reason: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-gray-600 text-xs" title={reason}>
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      Not Available
    </span>
  );
}

function RewardBar({ data }: { data: PoUWBlockData }) {
  const miner  = Number(BigInt(data.minerReward)        / 10n ** 15n);
  const proof  = Number(BigInt(data.finalizationProof)  / 10n ** 15n);
  const finRew = Number(BigInt(data.finalizationReward) / 10n ** 15n);
  const burnt  = Number(BigInt(data.burntReward)        / 10n ** 15n);
  const total  = miner + proof + finRew + burnt || 1;

  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden w-full">
        <div className="bg-purple-600"      style={{ width: `${(miner  / total) * 100}%` }} title={`Miner: ${formatWeiToQms(data.minerReward)}`} />
        <div className="bg-cyan-500"        style={{ width: `${(proof  / total) * 100}%` }} title={`Proof reward: ${formatWeiToQms(data.finalizationProof)}`} />
        <div className="bg-green-600"       style={{ width: `${(finRew / total) * 100}%` }} title={`Finalization: ${formatWeiToQms(data.finalizationReward)}`} />
        <div className="bg-gray-600/50"     style={{ width: `${(burnt  / total) * 100}%` }} title={`Burnt: ${formatWeiToQms(data.burntReward)}`} />
      </div>
      <div className="flex gap-3 mt-1.5 flex-wrap">
        {[
          { color: "bg-purple-600", label: "Miner",        val: formatWeiToQms(data.minerReward) },
          { color: "bg-cyan-500",   label: "Proof reward", val: formatWeiToQms(data.finalizationProof) },
          { color: "bg-green-600",  label: "Finalization", val: formatWeiToQms(data.finalizationReward) },
          { color: "bg-gray-500",   label: "Burnt",        val: formatWeiToQms(data.burntReward) },
        ].map(({ color, label, val }) => (
          <div key={label} className="flex items-center gap-1.5 text-xs">
            <span className={`w-2.5 h-2.5 rounded-sm ${color}`} />
            <span className="text-gray-500">{label}:</span>
            <span className="text-gray-300 font-mono">{val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PouwExplorer({ onBlockSelect }: PouwExplorerProps) {
  const [blocks, setBlocks]         = useState<PoUWBlockData[]>([]);
  const [netStats, setNetStats]     = useState<PoUWNetworkStats | null>(null);
  const [selected, setSelected]     = useState<PoUWBlockData | null>(null);
  const [loading, setLoading]       = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [detailError, setDetailError]     = useState<string | null>(null);
  const [searchInput, setSearchInput]     = useState("");
  const [searchError, setSearchError]     = useState<string | null>(null);
  const [page, setPage]             = useState(0);
  const [lastUpdated, setLastUpdated]     = useState<Date | null>(null);
  const mountedRef = useRef(true);

  const loadList = useCallback(async () => {
    setError(null);
    try {
      const [b, s] = await Promise.all([getLatestPoUWBlocks(50), getPoUWNetworkStats()]);
      if (!mountedRef.current) return;
      setBlocks(b);
      setNetStats(s);
      setLastUpdated(new Date());
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e instanceof Error ? e.message : "Failed to load PoUW data.");
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadList();
    return () => { mountedRef.current = false; };
  }, [loadList]);

  const selectBlock = async (blockNumber: number) => {
    setDetailLoading(true);
    setDetailError(null);
    setSelected(null);
    try {
      const data = await getPoUWBlockByNumber(blockNumber);
      setSelected(data);
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : "Failed to load block.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSearch = async () => {
    setSearchError(null);
    const n = parseInt(searchInput.trim(), 10);
    if (isNaN(n) || n < 0) { setSearchError("Enter a valid block number."); return; }
    await selectBlock(n);
  };

  const totalPages = Math.ceil(blocks.length / PAGE_SIZE);
  const pagedBlocks = blocks.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Proof-of-Useful-Work Explorer</h2>
          <p className="text-gray-600 text-xs mt-0.5">
            QMS v1 · QUBO problems (randomly generated) · Casimir consensus client
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && <span className="text-gray-500 text-xs">{lastUpdated.toLocaleTimeString()}</span>}
          <button
            onClick={() => { setLoading(true); loadList(); }}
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
          <button onClick={() => { setLoading(true); loadList(); }} className="text-xs text-red-400 border border-red-800/50 px-3 py-1.5 rounded-lg hover:bg-red-900/30 transition-colors">Retry</button>
        </div>
      )}

      {/* Network Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5"><LoadingSkeleton lines={2} /></div>
          ))
        ) : (
          <>
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <p className="text-gray-500 text-xs mb-2">Latest Block</p>
              <p className="text-white font-bold text-2xl">{netStats?.latestBlock.toLocaleString() ?? "—"}</p>
            </div>
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <p className="text-gray-500 text-xs mb-2">Avg Difficulty</p>
              <p className="text-cyan-400 font-bold text-2xl">{netStats?.avgDifficulty?.toLocaleString() ?? "—"}</p>
              <p className="text-gray-600 text-xs mt-1">Expected chunks/block</p>
            </div>
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <p className="text-gray-500 text-xs mb-2">Avg Winning Nonce</p>
              <p className="text-purple-400 font-bold text-2xl">{netStats?.avgNonce?.toLocaleString() ?? "—"}</p>
              <p className="text-gray-600 text-xs mt-1">Chunks to win</p>
            </div>
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <p className="text-gray-500 text-xs mb-2">Consensus</p>
              <p className="text-white font-bold text-lg">PoUW</p>
              <p className="text-gray-600 text-xs mt-1">QUBO · QMS v1</p>
            </div>
          </>
        )}
      </div>

      {/* How PoUW works */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <p className="text-gray-500 text-xs font-medium mb-3 uppercase tracking-widest">How QMS PoUW Works</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-gray-400">
          <div className="bg-[#1a1a1f] rounded-xl p-3">
            <p className="text-white text-xs font-medium mb-1">1. Problem Assignment</p>
            <p>QMS v1: miners receive a randomly generated QUBO (Quadratic Unconstrained Binary Optimization) problem. QMS v2 will use client-submitted problems via the Useful-Work Marketplace.</p>
          </div>
          <div className="bg-[#1a1a1f] rounded-xl p-3">
            <p className="text-white text-xs font-medium mb-1">2. Solver Runs</p>
            <p>The miner runs its solver in short chunks. After each chunk, the solver state is hashed. If the hash falls below the target threshold, the miner wins block production rights.</p>
          </div>
          <div className="bg-[#1a1a1f] rounded-xl p-3">
            <p className="text-white text-xs font-medium mb-1">3. Block Production</p>
            <p>The winning miner records the nonce (chunk counter) in the block. The nonce and difficulty allow any node to verify the winning chunk independently without re-running the whole solver.</p>
          </div>
        </div>
      </div>

      {/* Block Search */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <label className="text-gray-500 text-xs block mb-2">Search block by number</label>
        <div className="flex gap-3">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => { setSearchInput(e.target.value); setSearchError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            placeholder="e.g. 116000"
            className="flex-1 bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors"
          />
          <button
            onClick={handleSearch}
            disabled={detailLoading}
            className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
          >
            {detailLoading ? "Loading…" : "View Work"}
          </button>
        </div>
        {searchError && <p className="text-red-400 text-xs mt-2">{searchError}</p>}
      </div>

      {/* Detail loading */}
      {detailLoading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <LoadingSkeleton lines={8} />
        </div>
      )}

      {/* Detail error */}
      {detailError && !detailLoading && (
        <div className="bg-red-900/20 border border-red-800/50 rounded-2xl p-4">
          <p className="text-red-400 text-sm">{detailError}</p>
        </div>
      )}

      {/* Block Work Detail */}
      {selected && !detailLoading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
                <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-medium">Block #{selected.blockHeight.toLocaleString()} — Work Details</h3>
                <p className="text-gray-500 text-xs">{relativeTime(selected.timestamp)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <FinalityBadge status={selected.finality} />
              <button
                onClick={() => onBlockSelect(BigInt(selected.blockHeight))}
                className="text-xs text-purple-400 hover:text-purple-300 border border-purple-800/50 px-3 py-1.5 rounded-lg transition-colors"
              >
                Open in Explorer
              </button>
            </div>
          </div>

          {/* Consensus data */}
          <div className="bg-[#1a1a1f] rounded-xl p-4">
            <p className="text-gray-500 text-xs font-medium mb-3 uppercase tracking-widest">PoUW Consensus Data</p>
            <div className="divide-y divide-[#2a2a30]">
              {[
                { label: "Problem Type",  value: "QUBO (Quadratic Unconstrained Binary Optimization)", color: "text-purple-400" },
                { label: "Problem Source", value: "Randomly generated (QMS v1)", color: "text-gray-400" },
                { label: "Difficulty",    value: selected.difficulty.toLocaleString(), sub: "Expected solver chunks to produce a block", color: "text-cyan-400" },
                { label: "Winning Nonce", value: `${selected.nonce.toLocaleString()} (${selected.nonceHex})`, sub: "Chunk counter at which the hash fell below target", color: "text-white" },
                { label: "Miner",         value: selected.miner, copy: selected.miner, color: "text-gray-300", mono: true },
              ].map(({ label, value, sub, color, mono, copy }) => (
                <div key={label} className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 py-2.5">
                  <span className="text-gray-500 text-xs w-36 shrink-0 pt-0.5">{label}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm ${mono ? "font-mono" : ""} ${color} break-all`}>{value}</span>
                      {copy && <CopyButton text={copy} />}
                    </div>
                    {sub && <p className="text-gray-600 text-xs mt-0.5">{sub}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* QUBO Details — Not Available via API */}
          <div className="bg-[#1a1a1f] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">QUBO Problem Details</p>
              <span className="text-xs text-gray-600 bg-[#2a2a30] px-2 py-0.5 rounded">Not in public API</span>
            </div>
            <div className="divide-y divide-[#2a2a30]">
              {[
                { label: "QUBO Instance Hash",    reason: "Available on QMSScan block explorer UI only" },
                { label: "QUBO Objective Value",  reason: "Available on QMSScan block explorer UI only" },
                { label: "Winning Solution",       reason: "Available on QMSScan block explorer UI only" },
              ].map(({ label, reason }) => (
                <div key={label} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-2.5">
                  <span className="text-gray-500 text-xs w-36 shrink-0">{label}</span>
                  <NA reason={reason} />
                </div>
              ))}
            </div>
            <div className="mt-3 bg-[#2a2a30]/40 rounded-lg p-3">
              <p className="text-gray-500 text-xs">
                The QUBO instance, objective value, and winning solution are displayed on the{" "}
                <a
                  href={`https://testnet.qmsscan.io/block/${selected.blockHeight}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-400 hover:text-purple-300 underline transition-colors"
                >
                  QMSScan block page
                </a>
                {" "}under "View details", and can be downloaded as a .mtx.gz file. They are not exposed via the public Blockscout API.
              </p>
            </div>
          </div>

          {/* Reward Breakdown */}
          <div className="bg-[#1a1a1f] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Block Reward Breakdown</p>
              <span className="text-gray-300 text-xs font-mono">{formatWeiToQms(selected.totalReward)} total</span>
            </div>
            <RewardBar data={selected} />
            <p className="text-gray-700 text-xs mt-3">
              Finalization reward = 0 on testnet (burned instead of paid). Proof reward goes to the miner for including a finalization proof.
            </p>
          </div>
        </div>
      )}

      {/* Block List */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Recent Blocks</h3>
          <span className="text-gray-600 text-xs ml-auto">Click to view work details</span>
        </div>

        {loading ? (
          <LoadingSkeleton lines={6} />
        ) : blocks.length === 0 ? (
          <p className="text-gray-500 text-sm">No blocks loaded.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs border-b border-[#1f1f24]">
                    <th className="text-left pb-2 font-medium">Block</th>
                    <th className="text-left pb-2 font-medium">Status</th>
                    <th className="text-right pb-2 font-medium">Difficulty</th>
                    <th className="text-right pb-2 font-medium">Nonce</th>
                    <th className="text-right pb-2 font-medium hidden md:table-cell">Miner Reward</th>
                    <th className="text-right pb-2 font-medium">Txns</th>
                    <th className="text-right pb-2 font-medium">Age</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f24]">
                  {pagedBlocks.map((block) => (
                    <tr
                      key={block.blockHeight}
                      onClick={() => selectBlock(block.blockHeight)}
                      className={`hover:bg-[#1f1f24]/50 cursor-pointer transition-colors group ${selected?.blockHeight === block.blockHeight ? "bg-[#1f1f24]/30" : ""}`}
                    >
                      <td className="py-2.5 pr-3">
                        <span className="text-cyan-400 font-mono font-bold group-hover:text-purple-400 transition-colors">
                          {block.blockHeight.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <FinalityBadge status={block.finality} />
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <span className="text-gray-300 font-mono text-xs">
                          {block.difficulty > 0 ? block.difficulty.toLocaleString() : <span className="text-gray-600">—</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <span className="text-purple-400 font-mono text-xs">
                          {block.nonce > 0 ? block.nonce.toLocaleString() : <span className="text-gray-600">—</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right hidden md:table-cell">
                        <span className="text-green-400 text-xs">{formatWeiToQms(block.minerReward)}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <span className={`text-xs ${block.txCount > 0 ? "text-purple-400" : "text-gray-600"}`}>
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

            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#1f1f24]">
                <span className="text-gray-500 text-xs">Page {page + 1} of {totalPages}</span>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
                    className="px-3 py-1.5 text-xs rounded-lg bg-[#1f1f24] text-gray-400 hover:text-white disabled:opacity-40 transition-colors">
                    ← Prev
                  </button>
                  <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                    className="px-3 py-1.5 text-xs rounded-lg bg-[#1f1f24] text-gray-400 hover:text-white disabled:opacity-40 transition-colors">
                    Next →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* QMS v2 note */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <p className="text-gray-500 text-xs font-medium mb-2 uppercase tracking-widest">QMS Roadmap Note</p>
        <p className="text-gray-400 text-sm">
          <span className="text-white font-medium">QMS v1 (live):</span> Randomly generated QUBO problems. The useful-work marketplace and client-submitted problems are not yet live.
        </p>
        <p className="text-gray-400 text-sm mt-2">
          <span className="text-white font-medium">QMS v2 (upcoming):</span> Client-submitted problems via the Useful-Work Marketplace. Clients post QUBO problems on-chain, miners solve them, and solution rewards are paid. This dashboard will be updated when v2 launches.
        </p>
      </div>
    </div>
  );
}
