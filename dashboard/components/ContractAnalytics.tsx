"use client";
import { useState, useEffect, useCallback } from "react";
import type { View } from "@/components/Sidebar";
import type { AbiItem, SavedContract } from "@/lib/contractService";
import { loadContractLibrary } from "@/lib/contractService";
import {
  computeContractSummary,
  computeDeploymentHistory,
  fetchContractChainDetail,
  logInteractionCountsFor,
  type ContractAnalyticsSummary,
  type DeploymentHistoryEntry,
  type ContractChainDetail,
} from "@/lib/contractAnalyticsService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

interface ContractAnalyticsProps {
  onViewChange: (view: View) => void;
  onGoBlock: (blockNumber: bigint) => void;
  onGoTx: (txHash: string) => void;
  onInteract: (address: string, abi: AbiItem[]) => void;
}

function NavBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="text-xs text-purple-400 hover:text-purple-300 border border-purple-800/50 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap">
      {label}
    </button>
  );
}

export default function ContractAnalytics({ onViewChange, onGoBlock, onGoTx, onInteract }: ContractAnalyticsProps) {
  const [summary, setSummary]         = useState<ContractAnalyticsSummary | null>(null);
  const [history, setHistory]         = useState<DeploymentHistoryEntry[]>([]);
  const [library, setLibrary]         = useState<SavedContract[]>([]);
  const [expandedId, setExpandedId]   = useState<string | null>(null);
  const [chainDetail, setChainDetail] = useState<Record<string, ContractChainDetail>>({});
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setSummary(computeContractSummary());
    setHistory(computeDeploymentHistory());
    setLibrary(loadContractLibrary());
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const openDetail = async (entry: DeploymentHistoryEntry) => {
    setDetailError(null);
    if (expandedId === entry.id) { setExpandedId(null); return; }
    setExpandedId(entry.id);
    if (chainDetail[entry.address]) return;
    const saved = library.find(c => c.id === entry.id);
    if (!saved) return;
    setDetailLoading(entry.id);
    try {
      const detail = await fetchContractChainDetail(saved);
      setChainDetail(prev => ({ ...prev, [entry.address]: detail }));
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : String(e));
    } finally {
      setDetailLoading(null);
    }
  };

  const ixCounts = logInteractionCountsFor();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">Contract Analytics</h2>
        <p className="text-gray-600 text-xs mt-0.5">Local Deployed Contract Library records + live per-contract chain facts</p>
      </div>

      {/* Scope disclaimer */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-3">
        <p className="text-gray-500 text-xs leading-relaxed">
          These analytics cover the <strong className="text-gray-300">locally saved contracts in this browser</strong> (Phase 5 Deployed Contract Library)
          plus interactions recorded by the Contract Interaction view. They are <strong className="text-gray-300">not network-wide indexed contract statistics</strong>;
          QMS-wide aggregate contract counts are not claimed anywhere on this page. Per-contract creation block, gas used and code presence are fetched live from the QMS RPC when a row is expanded.
        </p>
      </div>

      {/* Summary cards */}
      {summary ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {[
            { label: "Saved Contracts",   value: String(summary.totalSaved), sub: "local records", accent: "text-purple-400" },
            { label: "With ABI",          value: String(summary.withAbi), sub: "interaction-ready", accent: "text-cyan-400" },
            { label: "With Deploy TX",    value: String(summary.withTxHash), sub: "hash recorded" },
            { label: "Logged Interactions", value: String(summary.totalInteractions), sub: `${summary.readInteractions} reads · ${summary.writeInteractions} writes` },
            { label: "First Deployment",  value: summary.firstDeploymentAt ? new Date(summary.firstDeploymentAt).toLocaleDateString() : "—", sub: summary.firstDeploymentAt ? new Date(summary.firstDeploymentAt).toLocaleTimeString() : "no local records" },
            { label: "Latest Deployment", value: summary.lastDeploymentAt ? new Date(summary.lastDeploymentAt).toLocaleDateString() : "—", sub: summary.lastDeploymentAt ? new Date(summary.lastDeploymentAt).toLocaleTimeString() : "no local records" },
          ].map(({ label, value, sub, accent }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3">
              <p className="text-gray-500 text-xs mb-1">{label}</p>
              <p className={`font-semibold text-sm font-mono ${accent ?? "text-white"}`}>{value}</p>
              <p className="text-gray-600 text-xs mt-0.5">{sub}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5"><LoadingSkeleton lines={3} /></div>
      )}

      {/* Deployment history */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Deployment History (local records)</p>
          <button onClick={reload} className="text-xs text-gray-600 hover:text-gray-400">Refresh</button>
        </div>

        {detailError && <p className="text-red-400 text-xs mb-2">Detail fetch failed: {detailError}</p>}

        {history.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 text-sm">No locally saved contracts yet.</p>
            <p className="text-gray-600 text-xs mt-1">Deploy one in the Contract Playground, or add an existing address in Deployed Contracts.</p>
            <div className="flex gap-2 justify-center mt-4">
              <NavBtn label="Open Contract Playground" onClick={() => onViewChange("contract-playground")} />
              <NavBtn label="Open Deployed Contracts" onClick={() => onViewChange("deployed-contracts")} />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {history.map(entry => {
              const detail = chainDetail[entry.address];
              const counts = ixCounts[entry.address.toLowerCase()] ?? { reads: 0, writes: 0 };
              const saved = library.find(c => c.id === entry.id);
              return (
                <div key={entry.id} className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl overflow-hidden">
                  <div className="flex flex-wrap items-center gap-3 p-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-700 to-pink-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                      {entry.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-white text-sm font-medium">{entry.name}</p>
                      <div className="flex items-center gap-1.5">
                        <span className="text-cyan-400 text-xs font-mono">{entry.address.slice(0, 10)}…{entry.address.slice(-6)}</span>
                        <CopyButton text={entry.address} />
                      </div>
                      <p className="text-gray-600 text-xs">{new Date(entry.deployedAt).toLocaleString()} · Chain {entry.chainId}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button onClick={() => void openDetail(entry)}
                        className="text-xs text-gray-500 hover:text-white px-2 py-1 rounded-lg bg-[#161618] transition-colors">
                        {expandedId === entry.id ? "▲ Hide" : "▼ Details"}
                      </button>
                      <NavBtn label="Playground" onClick={() => onViewChange("contract-playground")} />
                      {entry.hasAbi && saved && (
                        <NavBtn label="Interact" onClick={() => onInteract(entry.address, saved.abi)} />
                      )}
                    </div>
                  </div>

                  {expandedId === entry.id && (
                    <div className="border-t border-[#1f1f24] p-4 space-y-3">
                      {detailLoading === entry.id ? <LoadingSkeleton lines={3} /> : detail ? (
                        <>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Code Present</p>
                              <p className={`text-sm font-mono ${detail.codePresent === true ? "text-green-400" : detail.codePresent === false ? "text-red-400" : "text-gray-500"}`}>
                                {detail.codePresent === true ? "yes" : detail.codePresent === false ? "no" : "unknown"}
                              </p>
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Creation Block</p>
                              <p className="text-purple-400 text-sm font-mono">{detail.creationBlock?.toLocaleString() ?? "—"}</p>
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Deploy Gas Used</p>
                              <p className="text-gray-300 text-sm font-mono">{detail.gasUsed ?? "—"}</p>
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Init Code Size</p>
                              <p className="text-gray-300 text-sm font-mono">{detail.creationInputBytes !== null ? `${detail.creationInputBytes} B` : "—"}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Logged Reads</p>
                              <p className="text-cyan-400 text-sm font-mono">{counts.reads}</p>
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Logged Writes</p>
                              <p className="text-orange-400 text-sm font-mono">{counts.writes}</p>
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Deploy TX</p>
                              {detail.creationTxHash ? (
                                <button onClick={() => onGoTx(detail.creationTxHash as string)}
                                  className="text-purple-400 hover:text-purple-300 text-xs font-mono truncate">{detail.creationTxHash.slice(0, 14)}… ↗</button>
                              ) : <p className="text-gray-500 text-sm">—</p>}
                            </div>
                            <div className="bg-[#161618] rounded-lg p-2.5">
                              <p className="text-gray-500 text-xs">Explorer</p>
                              <a href={detail.explorerUrl} target="_blank" rel="noopener noreferrer"
                                className="text-purple-400 hover:text-purple-300 text-xs">QMSScan ↗</a>
                            </div>
                          </div>

                          {detail.creationBlock !== null && (
                            <NavBtn label={`View creation block #${detail.creationBlock}`} onClick={() => onGoBlock(BigInt(detail.creationBlock as number))} />
                          )}
                        </>
                      ) : (
                        <p className="text-gray-600 text-xs">Live chain detail unavailable (RPC request failed). Local record fields remain valid.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cross-navigation */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 flex flex-wrap gap-2">
        <NavBtn label="Contract Playground" onClick={() => onViewChange("contract-playground")} />
        <NavBtn label="Contract Interaction" onClick={() => onViewChange("contract-interaction")} />
        <NavBtn label="Deployed Contracts" onClick={() => onViewChange("deployed-contracts")} />
        <NavBtn label="Block Explorer" onClick={() => onViewChange("blocks")} />
        <NavBtn label="Transaction Explorer" onClick={() => onViewChange("transactions")} />
      </div>
    </div>
  );
}
