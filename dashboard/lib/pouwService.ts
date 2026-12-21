/**
 * pouwService.ts
 * Fetches Proof-of-Useful-Work data from QMS Testnet via:
 *   - QMSScan Blockscout v2 API (confirmed available)
 *
 * QMS v1 uses randomly generated QUBO problems.
 * The QUBO instance itself (matrix) is NOT available via the public API —
 * it can only be downloaded via the block explorer UI (.mtx.gz file).
 * We clearly label anything unavailable as "Not Available".
 */

const BLOCKSCOUT_BASE = "https://testnet.qmsscan.io/api/v2";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PoUWBlockData {
  blockHeight:        number;
  blockHash:          string;
  timestamp:          string;
  finality:           "finalized" | "unfinalized" | "unknown";
  miner:              string;

  // PoUW consensus data
  nonce:              number;    // winning nonce (chunk counter)
  nonceHex:           string;
  difficulty:         number;    // expected chunks to win
  problemType:        "QUBO";    // QMS v1 always uses QUBO

  // Reward breakdown (all in wei as strings)
  minerReward:        string;
  burntReward:        string;
  finalizationProof:  string;
  finalizationReward: string;
  totalReward:        string;

  // QUBO instance details — NOT available via public API
  quboInstanceHash:   null;    // only on block explorer UI
  quboObjectiveValue: null;    // only on block explorer UI
  quboSolution:       null;    // only on block explorer UI

  // Transaction count
  txCount:            number;
  gasUsed:            string;
  gasLimit:           string;
}

export interface PoUWNetworkStats {
  latestBlock:         number;
  avgDifficulty:       number | null;
  avgNonce:            number | null;
  minerAddresses:      string[];
  totalBlocksSampled:  number;
}

// ─── Blockscout v2 response shapes ───────────────────────────────────────────

interface BsBlockDetail {
  height:             number;
  hash:               string;
  timestamp:          string;
  finality:           "finalized" | "unfinalized";
  miner:              { hash: string };
  nonce:              string;
  difficulty:         string | number;
  transactions_count: number;
  gas_used:           string;
  gas_limit:          string;
  reward_breakdown:   {
    miner:              string;
    burnt:              string;
    finalization:       string;
    finalization_proof: string;
  };
  rewards: Array<{ reward: string; type: string }>;
}

interface BsBlockList {
  items:            BsBlockDetail[];
  next_page_params: unknown;
}

async function bsFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BLOCKSCOUT_BASE}${path}`, {
    signal:  AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Blockscout ${path} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

function bsBlockToPoUW(b: BsBlockDetail): PoUWBlockData {
  const nonce      = parseInt(b.nonce ?? "0x0", 16);
  const difficulty = typeof b.difficulty === "number"
    ? b.difficulty
    : parseInt(String(b.difficulty || "0"), 10);

  const totalReward = b.rewards?.[0]?.reward ?? "0";

  return {
    blockHeight:        b.height,
    blockHash:          b.hash,
    timestamp:          b.timestamp,
    finality:           b.finality,
    miner:              b.miner.hash,
    nonce,
    nonceHex:           b.nonce,
    difficulty,
    problemType:        "QUBO",
    minerReward:        b.reward_breakdown?.miner             ?? "0",
    burntReward:        b.reward_breakdown?.burnt             ?? "0",
    finalizationProof:  b.reward_breakdown?.finalization_proof ?? "0",
    finalizationReward: b.reward_breakdown?.finalization       ?? "0",
    totalReward,
    quboInstanceHash:   null,
    quboObjectiveValue: null,
    quboSolution:       null,
    txCount:            b.transactions_count,
    gasUsed:            b.gas_used   ?? "0",
    gasLimit:           b.gas_limit  ?? "0",
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getLatestPoUWBlocks(limit = 20): Promise<PoUWBlockData[]> {
  const list = await bsFetch<BsBlockList>("/blocks?type=block");
  return list.items.slice(0, limit).map(bsBlockToPoUW);
}

export async function getPoUWBlockByNumber(blockNumber: number): Promise<PoUWBlockData> {
  const b = await bsFetch<BsBlockDetail>(`/blocks/${blockNumber}`);
  return bsBlockToPoUW(b);
}

export async function getPoUWNetworkStats(): Promise<PoUWNetworkStats> {
  const list = await bsFetch<BsBlockList>("/blocks?type=block");
  const blocks = list.items.slice(0, 50);

  const difficulties = blocks
    .map(b => typeof b.difficulty === "number" ? b.difficulty : parseInt(String(b.difficulty || "0"), 10))
    .filter(d => d > 0);

  const nonces = blocks
    .map(b => parseInt(b.nonce ?? "0x0", 16))
    .filter(n => n > 0);

  const minerSet = new Set(blocks.map(b => b.miner.hash));

  const latestBlock = blocks[0]?.height ?? 0;

  return {
    latestBlock,
    avgDifficulty:      difficulties.length > 0
      ? Math.round(difficulties.reduce((a, b) => a + b, 0) / difficulties.length)
      : null,
    avgNonce:           nonces.length > 0
      ? Math.round(nonces.reduce((a, b) => a + b, 0) / nonces.length)
      : null,
    minerAddresses:     Array.from(minerSet),
    totalBlocksSampled: blocks.length,
  };
}

/** Format wei to QMS with 4 decimal places */
export function formatWeiToQms(wei: string): string {
  if (!wei || wei === "0") return "0 QMS";
  try {
    const n = BigInt(wei);
    const whole = n / 10n ** 18n;
    const frac  = n % 10n ** 18n;
    if (frac === 0n) return `${whole} QMS`;
    const fracStr = frac.toString().padStart(18, "0").slice(0, 4);
    return `${whole}.${fracStr} QMS`;
  } catch { return "— QMS"; }
}
