"use client";
import { useState, useEffect, useCallback } from "react";
import {
  getNetworkAnalytics,
  filterLabel,
  type NetworkAnalyticsData,
  type TimeFilter,
} from "@/lib/analyticsService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";

type Section = "overview" | "blocks" | "transactions" | "finality" | "pouw";

const PIE_COLORS = ["#22c55e", "#ef4444", "#a855f7", "#06b6d4", "#eab308", "#64748b"];

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: string }) {
  return (
    <div className="bg-[#1a1a1f] rounded-xl p-3">
      <p className="text-gray-500 text-xs mb-1">{label}</p>
      <p className={`font-semibold text-sm font-mono ${accent ?? "text-white"}`}>{value}</p>
      {sub && <p className="text-gray-600 text-xs mt-0.5">{sub}</p>}
    </div>
  );
}

function weiToQms(wei: string | null): string {
  if (!wei) return "—";
  try {
    const n = BigInt(wei);
    return (Number(n) / 1e18).toFixed(6);
  } catch { return "—"; }
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
      <p className="text-white text-sm font-medium">{title}</p>
      {subtitle && <p className="text-gray-600 text-xs mb-2 mt-0.5">{subtitle}</p>}
      <div className="h-56 mt-3">{children}</div>
    </div>
  );
}

const tooltipStyle = {
  contentStyle: { background: "#1a1a1f", border: "1px solid #2a2a30", borderRadius: 8, fontSize: 12 },
  labelStyle:   { color: "#9ca3af" },
} as const;

export default function NetworkAnalytics() {
  const [data, setData]         = useState<NetworkAnalyticsData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]      = useState<string | null>(null);
  const [filter, setFilter]     = useState<TimeFilter>("all");
  const [section, setSection]   = useState<Section>("overview");

  const load = useCallback(async (f: TimeFilter, force = false) => {
    setLoading(true); setError(null);
    try {
      setData(await getNetworkAnalytics(f, force));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(filter); }, [load, filter]);

  const sections: Array<{ id: Section; label: string }> = [
    { id: "overview",     label: "Overview" },
    { id: "blocks",       label: "Blocks" },
    { id: "transactions", label: "Transactions" },
    { id: "finality",     label: "Finality" },
    { id: "pouw",         label: "PoUW" },
  ];

  const filters: TimeFilter[] = ["1h", "24h", "7d", "all"];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-white font-semibold text-lg">Network Analytics</h2>
          <p className="text-gray-600 text-xs mt-0.5">
            {data ? `Computed from live data · ${filterLabel(filter)}` : "Computed from live QMS data"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filters.map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${filter === f ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
              {f === "all" ? "Window" : f === "1h" ? "1h" : f === "24h" ? "24h" : "7d"}
            </button>
          ))}
          <button onClick={() => void load(filter, true)} disabled={loading}
            className="text-xs px-3 py-1.5 rounded-lg bg-[#1a1a1f] border border-[#2a2a30] text-gray-400 hover:text-white disabled:opacity-50 transition-colors">
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Observation-window disclaimer */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-3">
        <p className="text-gray-500 text-xs">
          Metrics are computed from the latest ~50 blocks and ~50 transactions returned by the public QMS RPC and QMSScan APIs.
          Time filters only narrow this limited observation window — no historical indexer data is invented, so sparse windows may show fewer data points.
        </p>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-800/40 rounded-2xl p-4">
          <p className="text-red-400 text-sm">Failed to load analytics: {error}</p>
        </div>
      )}

      {data && data.partialErrors.length > 0 && (
        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-2xl p-3">
          <p className="text-yellow-400/90 text-xs">Partial data — some sources failed: {data.partialErrors.join(" · ")}</p>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5"><LoadingSkeleton lines={6} /></div>
      ) : data && (
        <>
          <div className="flex flex-wrap gap-1.5 bg-[#161618] border border-[#1f1f24] rounded-2xl p-2">
            {sections.map(s => (
              <button key={s.id} onClick={() => setSection(s.id)}
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${section === s.id ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white" : "text-gray-400 hover:text-white hover:bg-[#1a1a1f]"}`}>
                {s.label}
              </button>
            ))}
          </div>

          {/* Overview */}
          {section === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                <StatCard label="Latest Block"        value={data.overview.latestBlock?.toLocaleString() ?? "—"} sub={`fetched ${new Date(data.fetchedAt).toLocaleTimeString()}`} accent="text-purple-400" />
                <StatCard label="Finalized Block"     value={data.overview.finalizedBlock?.toLocaleString() ?? "—"} accent="text-green-400" />
                <StatCard label="Finality Gap"        value={data.overview.finalityGap !== null ? `${data.overview.finalityGap} blocks` : "—"} sub="latest − finalized" />
                <StatCard label="Avg Block Time"      value={data.overview.avgBlockTimeSec !== null ? `${data.overview.avgBlockTimeSec}s` : "—"} sub="from observation window" />
                <StatCard label="Avg RPC Latency"     value={data.overview.avgRpcLatencyMs !== null ? `${data.overview.avgRpcLatencyMs} ms` : "—"} sub="client-observed round-trip" accent="text-cyan-400" />
                <StatCard label="Active RPC"          value={data.overview.activeRpc} accent="text-cyan-400" />
                <StatCard label="Txs in Window"       value={data.overview.totalTxsInWindow.toLocaleString()} sub={`across ${data.blocks.sampledBlocks} sampled blocks`} />
                <StatCard label="Window Blocks Used"  value={`${data.blocks.windowedBlocks}/${data.blocks.sampledBlocks}`} sub={filterLabel(filter)} />
              </div>
            </div>
          )}

          {/* Block analytics */}
          {section === "blocks" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Avg Txs / Block"    value={data.blocks.avgTxsPerBlock !== null ? String(data.blocks.avgTxsPerBlock) : "—"} />
                <StatCard label="Avg Gas Used"       value={data.blocks.avgGasUsed ?? "—"} sub="wei per block (window avg)" />
                <StatCard label="Avg Utilization"    value={data.blocks.avgUtilizationPct !== null ? `${data.blocks.avgUtilizationPct}%` : "—"} sub="gasUsed / gasLimit" accent="text-cyan-400" />
                <StatCard label="Avg Block Time"     value={data.blocks.avgBlockTimeSec !== null ? `${data.blocks.avgBlockTimeSec}s` : "—"} sub="consecutive timestamp deltas" />
              </div>

              <ChartCard title="Transactions per Block" subtitle={`Latest ${data.blocks.points.length} sampled blocks`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.blocks.points.map(p => ({ height: p.height, txs: p.txCount }))}>
                    <CartesianGrid stroke="#1f1f24" />
                    <XAxis dataKey="height" tick={{ fill: "#6b7280", fontSize: 10 }} reversed />
                    <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} allowDecimals={false} />
                    <Tooltip {...tooltipStyle} />
                    <Line type="monotone" dataKey="txs" stroke="#a855f7" strokeWidth={2} dot={false} name="txs" />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="Gas Used per Block" subtitle="wei">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.blocks.points.map(p => ({ height: p.height, gas: Number(p.gasUsed) }))}>
                    <CartesianGrid stroke="#1f1f24" />
                    <XAxis dataKey="height" tick={{ fill: "#6b7280", fontSize: 10 }} reversed />
                    <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} />
                    <Tooltip {...tooltipStyle} />
                    <Bar dataKey="gas" fill="#06b6d4" name="gas used" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="Block Utilization (%)" subtitle="gasUsed / gasLimit per block">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.blocks.points.map(p => ({ height: p.height, util: p.utilizationPct }))}>
                    <CartesianGrid stroke="#1f1f24" />
                    <XAxis dataKey="height" tick={{ fill: "#6b7280", fontSize: 10 }} reversed />
                    <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} unit="%" />
                    <Tooltip {...tooltipStyle} />
                    <Line type="monotone" dataKey="util" stroke="#22c55e" strokeWidth={2} dot={false} name="utilization %" />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* Recent block activity table */}
              <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
                <p className="text-white text-sm font-medium mb-3">Recent Block Activity</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-gray-500 border-b border-[#1f1f24]">
                        <th className="text-left pb-2 font-medium pr-4">Block</th>
                        <th className="text-left pb-2 font-medium pr-4">Txs</th>
                        <th className="text-left pb-2 font-medium pr-4">Gas Used</th>
                        <th className="text-left pb-2 font-medium pr-4">Utilization</th>
                        <th className="text-left pb-2 font-medium">Miner</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1f24]">
                      {data.blocks.points.slice(0, 10).map(p => (
                        <tr key={p.height} className="hover:bg-[#1f1f24]/30">
                          <td className="py-2 pr-4 text-purple-400 font-mono">#{p.height.toLocaleString()}</td>
                          <td className="py-2 pr-4 text-gray-300">{p.txCount}</td>
                          <td className="py-2 pr-4 text-gray-300 font-mono">{p.gasUsed.toString()}</td>
                          <td className="py-2 pr-4 text-cyan-400 font-mono">{p.utilizationPct}%</td>
                          <td className="py-2 text-gray-500 font-mono">{p.miner.slice(0, 12)}…</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Transaction analytics */}
          {section === "transactions" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Txs Observed"   value={String(data.txs.total)} sub={`${data.txs.windowedTxs} within window of ${data.txs.totalFetched} fetched`} />
                <StatCard label="Success Rate"   value={data.txs.successRatePct !== null ? `${data.txs.successRatePct}%` : "—"} sub={`${data.txs.successCount} ok / ${data.txs.failedCount} failed`} accent="text-green-400" />
                <StatCard label="Avg Gas Used"    value={data.txs.avgGasUsed ?? "—"} />
                <StatCard label="Avg Value"       value={`${weiToQms(data.txs.avgValueWei)} QMS`} accent="text-cyan-400" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard title="Successful vs Failed" subtitle="observed transaction window">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={[{ name: "success", value: data.txs.successCount }, { name: "failed", value: data.txs.failedCount }]}
                        dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                        <Cell fill="#22c55e" /><Cell fill="#ef4444" />
                      </Pie>
                      <Tooltip {...tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Transaction Type Distribution" subtitle="when reported by the explorer API">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.txs.typeDistribution.map(d => ({ label: d.label, count: d.count }))}>
                      <CartesianGrid stroke="#1f1f24" />
                      <XAxis dataKey="label" tick={{ fill: "#6b7280", fontSize: 9 }} />
                      <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} allowDecimals={false} />
                      <Tooltip {...tooltipStyle} />
                      <Bar dataKey="count" fill="#a855f7" name="txs" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>

              <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
                <p className="text-white text-sm font-medium mb-3">Top Methods Called (observed window)</p>
                {data.txs.topMethods.length === 0 ? (
                  <p className="text-gray-600 text-xs">No method names reported for the observed transactions.</p>
                ) : (
                  <div className="space-y-2">
                    {data.txs.topMethods.map(m => (
                      <div key={m.method} className="flex items-center gap-3">
                        <span className="text-gray-300 text-xs font-mono w-56 truncate">{m.method}</span>
                        <div className="flex-1 bg-[#2a2a30] rounded-full h-2 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-purple-600 to-cyan-500 rounded-full"
                            style={{ width: `${Math.max(4, (m.count / data.txs.topMethods[0].count) * 100)}%` }} />
                        </div>
                        <span className="text-gray-400 text-xs w-10 text-right">{m.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Finality analytics */}
          {section === "finality" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Latest Block"     value={data.finality.latestBlock?.toLocaleString() ?? "—"} accent="text-purple-400" />
                <StatCard label="Finalized Block"  value={data.finality.finalizedBlock?.toLocaleString() ?? "—"} accent="text-green-400" />
                <StatCard label="Safe Block"       value={data.finality.safeBlock?.toLocaleString() ?? "—"} />
                <StatCard label="Finality Gap"     value={data.finality.finalityGap !== null ? `${data.finality.finalityGap} blocks` : "—"} />
                <StatCard label="Blocks Finalized %" value={data.finality.finalizedPct !== null ? `${data.finality.finalizedPct}%` : "—"} sub="of recent explorer blocks" accent="text-green-400" />
                <StatCard label="Avg Block Time"   value={data.finality.avgBlockTimeMs !== null ? `${(data.finality.avgBlockTimeMs / 1000).toFixed(1)}s` : "—"} sub="Blockscout stats" />
                <StatCard label="Observed Delay"   value={data.finality.delayAvgMs !== null ? `${(data.finality.delayAvgMs / 1000).toFixed(1)}s` : "—"} sub={`${data.finality.delaySamples} in-session samples${data.finality.delaySamples === 0 ? " (none yet)" : ""}`} />
                <StatCard label="Delay Range"      value={data.finality.delayMinMs !== null && data.finality.delayMaxMs !== null ? `${(data.finality.delayMinMs / 1000).toFixed(1)}s – ${(data.finality.delayMaxMs / 1000).toFixed(1)}s` : "—"} sub="in-session observation" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard title="Block Finality Status Distribution" subtitle="recent explorer block list">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={[
                          { name: "finalized",   value: data.finality.finalizedBlocks },
                          { name: "unfinalized", value: data.finality.unfinalizedBlocks },
                        ]} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                        <Cell fill="#22c55e" /><Cell fill="#eab308" />
                      </Pie>
                      <Tooltip {...tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartCard>

                <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
                  <p className="text-white text-sm font-medium mb-3">Finality Progression Snapshot</p>
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between text-gray-500 mb-1">
                        <span>Finalized {data.finality.finalizedBlock?.toLocaleString() ?? "—"}</span>
                        <span>Latest {data.finality.latestBlock?.toLocaleString() ?? "—"}</span>
                      </div>
                      <div className="bg-[#2a2a30] rounded-full h-3 overflow-hidden">
                        {data.finality.latestBlock && data.finality.finalizedBlock !== null && data.finality.latestBlock > 0 && (
                          <div className="h-full bg-gradient-to-r from-green-600 to-cyan-500 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(2, (data.finality.finalizedBlock / data.finality.latestBlock) * 100))}%` }} />
                        )}
                      </div>
                      <p className="text-gray-600 text-xs mt-1">
                        Gap: {data.finality.finalityGap ?? "—"} blocks {data.finality.finalityGap !== null && data.finality.avgBlockTimeMs !== null
                          ? `(~${((data.finality.finalityGap * data.finality.avgBlockTimeMs) / 1000).toFixed(1)}s at average block time)` : ""}
                      </p>
                    </div>
                    <p className="text-gray-600">
                      Finality delay statistics come from blocks observed transitioning to finalized during this dashboard session
                      ({data.finality.delaySamples} completed observation{data.finality.delaySamples === 1 ? "" : "s"}). With no completed observations yet the delay shows &quot;—&quot; instead of an invented value.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PoUW analytics */}
          {section === "pouw" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Blocks Sampled"   value={String(data.pouw.blocksSampled)} sub="latest explorer blocks" />
                <StatCard label="Avg Difficulty"   value={data.pouw.avgDifficulty?.toLocaleString() ?? "—"} accent="text-purple-400" />
                <StatCard label="Avg Winning Nonce" value={data.pouw.avgNonce?.toLocaleString() ?? "—"} sub="chunk counter" />
                <StatCard label="Distinct Miners"  value={String(data.pouw.minerDistribution.length)} accent="text-cyan-400" />
              </div>

              <ChartCard title="Difficulty History" subtitle="per sampled block">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.pouw.difficultyPoints}>
                    <CartesianGrid stroke="#1f1f24" />
                    <XAxis dataKey="height" tick={{ fill: "#6b7280", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} />
                    <Tooltip {...tooltipStyle} />
                    <Line type="monotone" dataKey="difficulty" stroke="#eab308" strokeWidth={2} dot={false} name="difficulty" />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
                  <p className="text-white text-sm font-medium mb-3">Miner Distribution</p>
                  {data.pouw.minerDistribution.length === 0 ? (
                    <p className="text-gray-600 text-xs">No miner data available.</p>
                  ) : (
                    <div className="space-y-2">
                      {data.pouw.minerDistribution.slice(0, 8).map(m => (
                        <div key={m.miner} className="flex items-center gap-3">
                          <span className="text-gray-400 text-xs font-mono w-40 truncate">{m.miner.slice(0, 16)}…</span>
                          <div className="flex-1 bg-[#2a2a30] rounded-full h-2 overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-purple-600 to-pink-500 rounded-full"
                              style={{ width: `${Math.max(4, m.sharePct)}%` }} />
                          </div>
                          <span className="text-gray-400 text-xs w-24 text-right">{m.blocks} blocks · {m.sharePct}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
                  <p className="text-white text-sm font-medium mb-3">Reward Breakdown (sampled blocks)</p>
                  <div className="space-y-2">
                    {[
                      { label: "Miner rewards",           value: data.pouw.rewardTotals.miner },
                      { label: "Burnt",                    value: data.pouw.rewardTotals.burnt },
                      { label: "Finalization rewards",    value: data.pouw.rewardTotals.finalization },
                      { label: "Finalization proof rewards", value: data.pouw.rewardTotals.finalizationProof },
                      { label: "Total",                    value: data.pouw.rewardTotals.total, accent: "text-cyan-400" },
                    ].map(({ label, value, accent }) => (
                      <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 flex items-center justify-between">
                        <span className="text-gray-500 text-xs">{label}</span>
                        <span className={`text-xs font-mono ${accent ?? "text-gray-300"}`}>{weiToQms(value)} QMS</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-gray-600 text-xs mt-3">QUBO instance details (matrix hash, objective value, solution) are not exposed by the public API — see the PoUW Explorer.</p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
