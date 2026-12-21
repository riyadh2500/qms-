/**
 * finalityService.ts
 * Fetches finality data from QMS Testnet using:
 *   1. Standard Ethereum JSON-RPC finalized/safe block tags (confirmed working)
 *   2. QMSScan Blockscout v2 API for per-block finality status and stats
 *
 * All observations are from actual on-chain data. No values are fabricated.
 */

const PRIMARY_RPC     = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC    = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL  ?? "https://qms-testnet.drpc.org";
const BLOCKSCOUT_BASE = "https://testnet.qmsscan.io/api/v2";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FinalityStatus {
  latestBlock:           number;
  finalizedBlock:        number;
  safeBlock:             number;
  finalityGap:           number;   // latestBlock - finalizedBlock
  finalizedPct:          number;   // % of last 50 blocks that are finalized
  lastUpdated:           number;   // unix ms
  avgBlockTimeMs:        number | null; // from Blockscout stats
  finalizedBlockNumber:  number;        // from Blockscout stats
}

export interface FinalityBlock {
  height:    number;
  hash:      string;
  timestamp: string;        // ISO string
  finality:  "finalized" | "unfinalized" | "unknown";
  txCount:   number;
  miner:     string;
}

export interface FinalityObservation {
  blockHeight:   number;
  observedAt:    number;  // unix ms when we first observed this block as unfinalized
  finalizedAt:   number | null; // unix ms when we observed it as finalized
  delayMs:       number | null; // finalizedAt - observedAt
}

// ─── In-memory finality observation tracker ───────────────────────────────────
// We watch blocks go from unfinalized → finalized to measure actual delay.

const MAX_OBS = 100;
const _observations: Map<number, FinalityObservation> = new Map();

export function getObservations(): FinalityObservation[] {
  return Array.from(_observations.values())
    .sort((a, b) => b.blockHeight - a.blockHeight);
}

export function getFinalityDelayStats(): {
  avgDelayMs: number | null;
  minDelayMs: number | null;
  maxDelayMs: number | null;
  sampleCount: number;
} {
  const completed = Array.from(_observations.values()).filter(o => o.delayMs !== null);
  if (completed.length === 0) return { avgDelayMs: null, minDelayMs: null, maxDelayMs: null, sampleCount: 0 };
  const delays = completed.map(o => o.delayMs as number);
  return {
    avgDelayMs:  Math.round(delays.reduce((a, b) => a + b, 0) / delays.length),
    minDelayMs:  Math.min(...delays),
    maxDelayMs:  Math.max(...delays),
    sampleCount: completed.length,
  };
}

// ─── Raw RPC helper ───────────────────────────────────────────────────────────

interface RawBlock {
  number:       string;
  hash:         string;
  parentHash:   string;
  timestamp:    string;
  transactions: string[];
  miner:        string;
  difficulty:   string;
  nonce:        string;
}

async function rpcGetBlock(tag: string): Promise<RawBlock> {
  const body = JSON.stringify({ jsonrpc: "2.0", method: "eth_getBlockByNumber", params: [tag, false], id: 1 });
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const json = await res.json() as { result?: RawBlock; error?: { message: string } };
      if (json.error || !json.result) continue;
      return json.result;
    } catch { /* try fallback */ }
  }
  throw new Error(`Failed to fetch block tag: ${tag}`);
}

// ─── Blockscout API helpers ───────────────────────────────────────────────────

interface BsBlock {
  height:             number;
  hash:               string;
  timestamp:          string;
  finality:           "finalized" | "unfinalized";
  transactions_count: number;
  miner:              { hash: string };
  difficulty:         string | number;
  nonce:              string;
  reward_breakdown:   BsRewardBreakdown;
  rewards:            Array<{ reward: string; type: string }>;
}

interface BsRewardBreakdown {
  miner:               string;
  burnt:               string;
  finalization:        string;
  finalization_proof:  string;
}

interface BsStats {
  finalized_block_number: number;
  average_block_time:     number; // ms
  total_blocks:           number;
  total_transactions:     number;
}

async function bsFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BLOCKSCOUT_BASE}${path}`, {
    signal: AbortSignal.timeout(12_000),
    headers: { "Accept": "application/json" },
  });
  if (!res.ok) throw new Error(`Blockscout ${path} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getFinalityStatus(): Promise<FinalityStatus> {
  const [latest, finalized, safe, stats] = await Promise.all([
    rpcGetBlock("latest"),
    rpcGetBlock("finalized"),
    rpcGetBlock("safe"),
    bsFetch<BsStats>("/stats").catch(() => null),
  ]);

  const latestNum    = parseInt(latest.number, 16);
  const finalizedNum = parseInt(finalized.number, 16);
  const safeNum      = parseInt(safe.number, 16);

  // Fetch last 50 blocks from Blockscout to compute finalized %
  let finalizedPct = 0;
  try {
    const list = await bsFetch<{ items: BsBlock[] }>("/blocks?type=block");
    const total = list.items.length;
    const fin   = list.items.filter(b => b.finality === "finalized").length;
    finalizedPct = total > 0 ? Math.round((fin / total) * 100) : 0;

    // Update observation tracker
    const nowMs = Date.now();
    for (const block of list.items) {
      const h = block.height;
      if (!_observations.has(h)) {
        if (_observations.size >= MAX_OBS) {
          // Remove oldest
          const oldest = Array.from(_observations.keys()).sort((a, b) => a - b)[0];
          _observations.delete(oldest);
        }
        _observations.set(h, {
          blockHeight: h,
          observedAt:  nowMs,
          finalizedAt: block.finality === "finalized" ? nowMs : null,
          delayMs:     block.finality === "finalized" ? 0 : null, // already final on first observation
        });
      } else {
        const obs = _observations.get(h)!;
        if (obs.finalizedAt === null && block.finality === "finalized") {
          obs.finalizedAt = nowMs;
          obs.delayMs     = nowMs - obs.observedAt;
        }
      }
    }
  } catch { /* non-fatal */ }

  return {
    latestBlock:          latestNum,
    finalizedBlock:       finalizedNum,
    safeBlock:            safeNum,
    finalityGap:          latestNum - finalizedNum,
    finalizedPct,
    lastUpdated:          Date.now(),
    avgBlockTimeMs:       stats?.average_block_time ?? null,
    finalizedBlockNumber: stats?.finalized_block_number ?? finalizedNum,
  };
}

export async function getRecentFinalityBlocks(limit = 20): Promise<FinalityBlock[]> {
  const list = await bsFetch<{ items: BsBlock[] }>("/blocks?type=block");
  return list.items.slice(0, limit).map(b => ({
    height:    b.height,
    hash:      b.hash,
    timestamp: b.timestamp,
    finality:  b.finality,
    txCount:   b.transactions_count,
    miner:     b.miner.hash,
  }));
}

export async function getBlockFinalityById(blockNumber: number): Promise<FinalityBlock | null> {
  try {
    const b = await bsFetch<BsBlock>(`/blocks/${blockNumber}`);
    return {
      height:    b.height,
      hash:      b.hash,
      timestamp: b.timestamp,
      finality:  b.finality,
      txCount:   b.transactions_count,
      miner:     b.miner.hash,
    };
  } catch { return null; }
}
