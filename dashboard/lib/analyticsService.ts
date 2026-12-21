/**
 * analyticsService.ts — Module 3 (Network Analytics) data layer.
 * Computes analytics from real QMS data:
 *   - Blocks: viem-backed qmsService (batched block fetch)
 *   - Transactions: QMSScan Blockscout v2 /transactions
 *   - Finality: finalityService (RPC finalized/safe tags + Blockscout stats)
 *   - PoUW: pouwService (Blockscout block difficulty/nonce/rewards)
 *
 * Honesty rules:
 *   - Observation windows are limited to what the public APIs return
 *     (latest ~50 blocks / latest ~50 transactions). All derived metrics are
 *     labelled with the window they were computed from.
 *   - Nothing historical is invented; when a metric cannot be computed the
 *     value is null and rendered as "—" upstream.
 */

import { getLatestBlocks, type BlockSummary } from "./qmsService";
import {
  getFinalityStatus,
  getRecentFinalityBlocks,
  getFinalityDelayStats,
} from "./finalityService";
import { getLatestPoUWBlocks, type PoUWBlockData } from "./pouwService";

const BLOCKSCOUT_BASE = "https://testnet.qmsscan.io/api/v2";

// ─── Types ────────────────────────────────────────────────────────────────────

export type TimeFilter = "1h" | "24h" | "7d" | "all";

export interface BlockPoint {
  height:         number;
  timestamp:       number; // unix seconds
  txCount:         number;
  gasUsed:         bigint;
  gasLimit:        bigint;
  utilizationPct:  number;
  miner:           string;
}

export interface BlockAnalyticsData {
  points:              BlockPoint[];
  avgTxsPerBlock:      number | null;
  avgGasUsed:          string | null;
  avgUtilizationPct:   number | null;
  avgBlockTimeSec:     number | null;
  sampledBlocks:       number;
  windowedBlocks:       number;
}

export interface TxAnalyticsData {
  total:             number;
  successCount:      number;
  failedCount:       number;
  successRatePct:    number | null;
  avgGasUsed:        string | null;
  avgValueWei:       string | null;
  typeDistribution:  Array<{ label: string; count: number }>;
  topMethods:        Array<{ method: string; count: number }>;
  windowedTxs:       number;
  totalFetched:      number;
}

export interface FinalityAnalyticsData {
  latestBlock:        number | null;
  finalizedBlock:     number | null;
  safeBlock:          number | null;
  finalityGap:        number | null;
  finalizedPct:       number | null;
  avgBlockTimeMs:     number | null;
  finalizedBlocks:    number;
  unfinalizedBlocks:  number;
  delayAvgMs:         number | null;
  delayMinMs:         number | null;
  delayMaxMs:         number | null;
  delaySamples:       number;
}

export interface PouwAnalyticsData {
  difficultyPoints:  Array<{ height: number; difficulty: number }>;
  avgDifficulty:     number | null;
  avgNonce:          number | null;
  minerDistribution: Array<{ miner: string; blocks: number; sharePct: number; totalReward: string }>;
  rewardTotals:      { miner: string; burnt: string; finalization: string; finalizationProof: string; total: string };
  blocksSampled:     number;
}

export interface NetworkOverviewData {
  latestBlock:        number | null;
  finalizedBlock:    number | null;
  finalityGap:        number | null;
  avgBlockTimeSec:   number | null;
  avgRpcLatencyMs:   number | null;
  activeRpc:         "primary" | "backup" | "none";
  totalTxsInWindow:  number;
}

export interface NetworkAnalyticsData {
  overview:  NetworkOverviewData;
  blocks:    BlockAnalyticsData;
  txs:       TxAnalyticsData;
  finality:  FinalityAnalyticsData;
  pouw:      PouwAnalyticsData;
  timeFilter: TimeFilter;
  fetchedAt: number;
  partialErrors: string[];
}

// ─── Time filter helpers ─────────────────────────────────────────────────────

const FILTER_MS: Record<Exclude<TimeFilter, "all">, number> = {
  "1h":  3_600_000,
  "24h": 86_400_000,
  "7d":  604_800_000,
};

export function filterLabel(f: TimeFilter): string {
  switch (f) {
    case "1h":  return "Last hour (within observation window)";
    case "24h": return "Last 24 hours (within observation window)";
    case "7d":  return "Last 7 days (within observation window)";
    default:    return "Full observation window";
  }
}

function withinWindow(unixMs: number, filter: TimeFilter, nowMs: number): boolean {
  if (filter === "all") return true;
  return nowMs - unixMs <= FILTER_MS[filter];
}

// ─── Blockscout transaction list ─────────────────────────────────────────────

interface BsTx {
  hash:         string;
  from:         { hash: string };
  to:           { hash: string } | null;
  value:        string;
  status:       string | null;
  result:       string | null;
  block_number: number | null;
  gas_used:     string | null;
  timestamp:    string;
  type:         number | null;
  method:       string | null;
}

async function fetchTxList(): Promise<BsTx[]> {
  const res = await fetch(`${BLOCKSCOUT_BASE}/transactions`, {
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Blockscout /transactions → HTTP ${res.status}`);
  const json = await res.json() as { items?: BsTx[] };
  return Array.isArray(json.items) ? json.items : [];
}

// ─── Wei formatting ──────────────────────────────────────────────────────────

function weiAvgString(values: string[]): string | null {
  if (values.length === 0) return null;
  try {
    const sum = values.reduce((acc, v) => acc + BigInt(v || "0"), 0n);
    return (sum / BigInt(values.length)).toString();
  } catch { return null; }
}

function difficultyOf(b: PoUWBlockData): number {
  return typeof b.difficulty === "number" ? b.difficulty : Number(b.difficulty) || 0;
}

function nonceOf(b: PoUWBlockData): number {
  return typeof b.nonce === "number" ? b.nonce : Number(b.nonce) || 0;
}

// ─── Composition ─────────────────────────────────────────────────────────────

async function computeBlockAnalytics(filter: TimeFilter, nowMs: number): Promise<{ data: BlockAnalyticsData; err?: string }> {
  try {
    const blocks: BlockSummary[] = await getLatestBlocks(50);
    const points: BlockPoint[] = blocks.map(b => {
      const gasUsedBig  = BigInt(b.gasUsed  || "0");
      const gasLimitBig = BigInt(b.gasLimit || "0");
      // Use BigInt arithmetic for utilization to avoid Number overflow on large gas values
      const utilizationPct = gasLimitBig > 0n
        ? Number((gasUsedBig * 10000n) / gasLimitBig) / 100
        : 0;
      return {
        height:        b.number,
        timestamp:     b.timestamp,
        txCount:       b.transactionCount,
        gasUsed:       gasUsedBig,
        gasLimit:      gasLimitBig,
        utilizationPct: Math.round(utilizationPct * 10) / 10,
        miner:         b.miner,
      };
    });

    const windowed = points.filter(p => withinWindow(p.timestamp * 1000, filter, nowMs));
    const sample = windowed.length > 0 ? windowed : points;

    const avgTxs = sample.length > 0 ? sample.reduce((a, p) => a + p.txCount, 0) / sample.length : null;
    const avgGas = sample.length > 0 ? (sample.reduce((a, p) => a + p.gasUsed, 0n) / BigInt(sample.length)).toString() : null;
    const avgUtil = sample.length > 0 ? sample.reduce((a, p) => a + p.utilizationPct, 0) / sample.length : null;

    // Average block time from consecutive timestamp deltas (may be null on ties)
    const sorted = [...sample].sort((a, b) => b.height - a.height);
    const diffs: number[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const d = sorted[i].timestamp - sorted[i + 1].timestamp;
      if (d > 0) diffs.push(d);
    }
    const avgBlockTimeSec = diffs.length > 0
      ? Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 10) / 10
      : null;

    return {
      data: {
        points,
        avgTxsPerBlock:     avgTxs !== null ? Math.round(avgTxs * 100) / 100 : null,
        avgGasUsed:         avgGas,
        avgUtilizationPct:  avgUtil !== null ? Math.round(avgUtil * 10) / 10 : null,
        avgBlockTimeSec,
        sampledBlocks:      points.length,
        windowedBlocks:     windowed.length,
      },
    };
  } catch (e) {
    return {
      data: { points: [], avgTxsPerBlock: null, avgGasUsed: null, avgUtilizationPct: null, avgBlockTimeSec: null, sampledBlocks: 0, windowedBlocks: 0 },
      err: e instanceof Error ? e.message : String(e),
    };
  }
}

function txTypeLabel(type: number | null): string {
  switch (type) {
    case 0: return "legacy (type 0)";
    case 1: return "EIP-2930 (type 1)";
    case 2: return "EIP-1559 (type 2)";
    case 3: return "EIP-4844 (type 3)";
    default: return type !== null ? `type ${type}` : "unknown";
  }
}

async function computeTxAnalytics(filter: TimeFilter, nowMs: number): Promise<{ data: TxAnalyticsData; err?: string }> {
  try {
    const txs = await fetchTxList();
    const windowed = txs.filter(t => {
      const ts = Date.parse(t.timestamp);
      if (Number.isNaN(ts)) return false;
      return withinWindow(ts, filter, nowMs);
    });
    const sample = windowed.length > 0 ? windowed : txs;

    let success = 0, failed = 0;
    const gasValues: string[] = [];
    const valueWeis: string[] = [];
    const typeCounts = new Map<string, number>();
    const methodCounts = new Map<string, number>();

    for (const t of sample) {
      const okStatus = (t.status ?? "").toLowerCase() === "ok" || (t.result ?? "").toLowerCase() === "success";
      if (okStatus) success++; else failed++;
      if (t.gas_used) gasValues.push(t.gas_used);
      if (t.value) valueWeis.push(t.value);
      const label = txTypeLabel(t.type);
      typeCounts.set(label, (typeCounts.get(label) ?? 0) + 1);
      if (t.method) methodCounts.set(t.method, (methodCounts.get(t.method) ?? 0) + 1);
    }

    const total = sample.length;
    return {
      data: {
        total,
        successCount:    success,
        failedCount:     failed,
        successRatePct:  total > 0 ? Math.round((success / total) * 1000) / 10 : null,
        avgGasUsed:      weiAvgString(gasValues),
        avgValueWei:     weiAvgString(valueWeis),
        typeDistribution: Array.from(typeCounts.entries()).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
        topMethods:       Array.from(methodCounts.entries()).map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count).slice(0, 6),
        windowedTxs:     windowed.length,
        totalFetched:    txs.length,
      },
      err: undefined,
    };
  } catch (e) {
    return {
      data: { total: 0, successCount: 0, failedCount: 0, successRatePct: null, avgGasUsed: null, avgValueWei: null, typeDistribution: [], topMethods: [], windowedTxs: 0, totalFetched: 0 },
      err: e instanceof Error ? e.message : String(e),
    };
  }
}

async function computeFinalityAnalytics(): Promise<{ data: FinalityAnalyticsData; err?: string }> {
  try {
    const [status, recentBlocks, delayStats] = await Promise.all([
      getFinalityStatus(),
      getRecentFinalityBlocks(50).catch(() => []),
      Promise.resolve(getFinalityDelayStats()),
    ]);

    const finalized = recentBlocks.filter(b => b.finality === "finalized").length;

    return {
      data: {
        latestBlock:        status.latestBlock ?? null,
        finalizedBlock:     status.finalizedBlock ?? null,
        safeBlock:          status.safeBlock ?? null,
        finalityGap:        status.finalityGap ?? null,
        finalizedPct:       status.finalizedPct ?? null,
        avgBlockTimeMs:     status.avgBlockTimeMs ?? null,
        finalizedBlocks:    finalized,
        unfinalizedBlocks:  recentBlocks.length - finalized,
        delayAvgMs:         delayStats.avgDelayMs,
        delayMinMs:         delayStats.minDelayMs,
        delayMaxMs:         delayStats.maxDelayMs,
        delaySamples:       delayStats.sampleCount,
      },
    };
  } catch (e) {
    return {
      data: { latestBlock: null, finalizedBlock: null, safeBlock: null, finalityGap: null, finalizedPct: null, avgBlockTimeMs: null, finalizedBlocks: 0, unfinalizedBlocks: 0, delayAvgMs: null, delayMinMs: null, delayMaxMs: null, delaySamples: 0 },
      err: e instanceof Error ? e.message : String(e),
    };
  }
}

async function computePouwAnalytics(): Promise<{ data: PouwAnalyticsData; err?: string }> {
  try {
    const blocks = await getLatestPoUWBlocks(50);
    const byMiner = new Map<string, { blocks: number; reward: bigint }>();

    let minerReward = 0n, burnt = 0n, finalization = 0n, finalizationProof = 0n, total = 0n;
    const difficulties: number[] = [];
    const nonces: number[] = [];

    for (const b of blocks) {
      difficulties.push(difficultyOf(b));
      if (nonceOf(b) > 0) nonces.push(nonceOf(b));
      const cur = byMiner.get(b.miner) ?? { blocks: 0, reward: 0n };
      cur.blocks += 1;
      cur.reward += BigInt(b.totalReward || "0");
      byMiner.set(b.miner, cur);

      minerReward        += BigInt(b.minerReward        || "0");
      burnt              += BigInt(b.burntReward        || "0");
      finalization       += BigInt(b.finalizationReward || "0");
      finalizationProof  += BigInt(b.finalizationProof  || "0");
      total              += BigInt(b.totalReward        || "0");
    }

    const totalBlocks = blocks.length || 1;
    const minerDistribution = Array.from(byMiner.entries())
      .map(([miner, v]) => ({ miner, blocks: v.blocks, sharePct: Math.round((v.blocks / totalBlocks) * 1000) / 10, totalReward: v.reward.toString() }))
      .sort((a, b) => b.blocks - a.blocks);

    return {
      data: {
        difficultyPoints: blocks.map(b => ({ height: b.blockHeight, difficulty: difficultyOf(b) })).reverse(),
        avgDifficulty:    difficulties.length > 0 ? Math.round(difficulties.reduce((a, b) => a + b, 0) / difficulties.length) : null,
        avgNonce:         nonces.length > 0 ? Math.round(nonces.reduce((a, b) => a + b, 0) / nonces.length) : null,
        minerDistribution,
        rewardTotals: { miner: minerReward.toString(), burnt: burnt.toString(), finalization: finalization.toString(), finalizationProof: finalizationProof.toString(), total: total.toString() },
        blocksSampled: blocks.length,
      },
    };
  } catch (e) {
    return {
      data: { difficultyPoints: [], avgDifficulty: null, avgNonce: null, minerDistribution: [], rewardTotals: { miner: "0", burnt: "0", finalization: "0", finalizationProof: "0", total: "0" }, blocksSampled: 0 },
      err: e instanceof Error ? e.message : String(e),
    };
  }
}

// ─── RPC latency observation (client-observed) ───────────────────────────────

async function observeRpcLatency(): Promise<{ latencyMs: number | null; activeRpc: "primary" | "backup" | "none" }> {
  const PRIMARY  = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
  const FALLBACK = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";
  const probe = async (url: string) => {
    const t0 = performance.now();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "eth_blockNumber", params: [], id: 1 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Math.round(performance.now() - t0);
  };
  try {
    return { latencyMs: await probe(PRIMARY), activeRpc: "primary" };
  } catch {
    try {
      return { latencyMs: await probe(FALLBACK), activeRpc: "backup" };
    } catch {
      return { latencyMs: null, activeRpc: "none" };
    }
  }
}

// ─── Public API with TTL cache ───────────────────────────────────────────────

const CACHE_TTL_MS = 30_000;
let _cache: { filter: TimeFilter; at: number; data: NetworkAnalyticsData } | null = null;

export async function getNetworkAnalytics(filter: TimeFilter = "all", force = false): Promise<NetworkAnalyticsData> {
  const nowMs = Date.now();
  if (!force && _cache && _cache.filter === filter && nowMs - _cache.at < CACHE_TTL_MS) {
    return _cache.data;
  }

  const [rpc, blockRes] = await Promise.all([
    observeRpcLatency(),
    computeBlockAnalytics(filter, nowMs),
  ]);

  const [txRes, finalityRes, pouwRes] = await Promise.all([
    computeTxAnalytics(filter, nowMs),
    computeFinalityAnalytics(),
    computePouwAnalytics(),
  ]);

  const partialErrors = [blockRes.err, txRes.err, finalityRes.err, pouwRes.err].filter((x): x is string => Boolean(x));

  const data: NetworkAnalyticsData = {
    overview: {
      latestBlock:       finalityRes.data.latestBlock ?? (blockRes.data.points[0]?.height ?? null),
      finalizedBlock:    finalityRes.data.finalizedBlock,
      finalityGap:       finalityRes.data.finalityGap,
      avgBlockTimeSec:   blockRes.data.avgBlockTimeSec ?? (finalityRes.data.avgBlockTimeMs !== null ? Math.round(finalityRes.data.avgBlockTimeMs / 100) / 10 : null),
      avgRpcLatencyMs:   rpc.latencyMs,
      activeRpc:         rpc.activeRpc,
      totalTxsInWindow:  blockRes.data.points.reduce((a, p) => a + p.txCount, 0),
    },
    blocks:     blockRes.data,
    txs:        txRes.data,
    finality:   finalityRes.data,
    pouw:       pouwRes.data,
    timeFilter: filter,
    fetchedAt:  nowMs,
    partialErrors,
  };

  _cache = { filter, at: nowMs, data };
  return data;
}
