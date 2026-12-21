/**
 * activityService.ts — Module 6 (Ecosystem Activity Feed) data layer.
 *
 * Sources (all live):
 *   - QMSScan Blockscout v2: /blocks (block + PoUW fields), /transactions (tx,
 *     method, contract-creation detection via created_contract)
 *   - JSON-RPC finalized tag: finalized block milestone events
 *
 * Every feed item is derived from a real API response. Nothing is fabricated.
 */

const BLOCKSCOUT_BASE = "https://testnet.qmsscan.io/api/v2";
const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ActivityKind = "block" | "pouw" | "transaction" | "deployment" | "finalized";

export interface ActivityItem {
  id:          string;
  kind:        ActivityKind;
  blockNumber: number | null;
  txHash:      string | null;
  address:     string | null;
  timestampMs: number;
  detail:      string;
}

export interface ActivityFeedResult {
  items: ActivityItem[];
  errors: string[];
  fetchedAt: number;
}

// ─── Raw response shapes ──────────────────────────────────────────────────────

interface BsBlock {
  height:             number;
  hash:               string;
  timestamp:          string;
  miner:              { hash: string };
  nonce:              string;
  difficulty:         string | number;
  transactions_count: number;
  gas_used:           string;
  finality:           "finalized" | "unfinalized";
}

interface BsTx {
  hash:             string;
  from:             { hash: string };
  to:               { hash: string } | null;
  value:            string;
  block_number:     number | null;
  timestamp:        string;
  method:           string | null;
  created_contract: { hash: string } | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function bsFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BLOCKSCOUT_BASE}${path}`, {
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Blockscout ${path} → HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function rpcFinalizedBlock(): Promise<number | null> {
  const body = JSON.stringify({ jsonrpc: "2.0", method: "eth_getBlockByNumber", params: ["finalized", false], id: 1 });
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const json = await res.json() as { result?: { number?: string } };
      if (json.result?.number) return parseInt(json.result.number, 16);
    } catch { /* try fallback */ }
  }
  return null;
}

function difficultyOf(b: BsBlock): number {
  return typeof b.difficulty === "number" ? b.difficulty : parseInt(String(b.difficulty || "0"), 10) || 0;
}

function weiToQmsShort(wei: string): string {
  try {
    const n = BigInt(wei || "0");
    const whole = n / 10n ** 18n;
    const frac = (n % 10n ** 18n).toString().padStart(18, "0").slice(0, 4);
    return frac === "0000" ? `${whole}` : `${whole}.${frac}`;
  } catch { return "0"; }
}

// ─── Feed assembly with a short TTL cache ────────────────────────────────────

const CACHE_TTL_MS = 10_000;
let _cache: { at: number; data: ActivityFeedResult } | null = null;

export async function fetchActivityFeed(force = false): Promise<ActivityFeedResult> {
  const now = Date.now();
  if (!force && _cache && now - _cache.at < CACHE_TTL_MS) return _cache.data;

  const errors: string[] = [];
  const items: ActivityItem[] = [];

  const blocksPromise = bsFetch<{ items: BsBlock[] }>("/blocks?type=block")
    .then(list => ({ list }))
    .catch(e => { errors.push(`blocks: ${e instanceof Error ? e.message : String(e)}`); return { list: { items: [] as BsBlock[] } }; });

  const txsPromise = bsFetch<{ items: BsTx[] }>("/transactions")
    .then(list => ({ list }))
    .catch(e => { errors.push(`transactions: ${e instanceof Error ? e.message : String(e)}`); return { list: { items: [] as BsTx[] } }; });

  const finalizedPromise = rpcFinalizedBlock()
    .then(n => ({ finalized: n }))
    .catch(() => ({ finalized: null as number | null }));

  const [{ list: blocksRes }, { list: txsRes }, { finalized }] = await Promise.all([blocksPromise, txsPromise, finalizedPromise]);

  // Latest blocks (PoUW detail included) — take the 8 most recent
  for (const b of blocksRes.items.slice(0, 8)) {
    const ts = Date.parse(b.timestamp);
    items.push({
      id:          `block-${b.height}-${b.hash.slice(0, 10)}`,
      kind:        "block",
      blockNumber: b.height,
      txHash:      null,
      address:     b.miner?.hash ?? null,
      timestampMs: Number.isNaN(ts) ? now : ts,
      detail:      `Block #${b.height} · ${b.transactions_count} txs · ${b.finality}`,
    });
    items.push({
      id:          `pouw-${b.height}-${b.hash.slice(0, 10)}`,
      kind:        "pouw",
      blockNumber: b.height,
      txHash:      null,
      address:     b.miner?.hash ?? null,
      timestampMs: Number.isNaN(ts) ? now : ts,
      detail:      `PoUW block #${b.height} · difficulty ${difficultyOf(b)} · nonce ${b.nonce} · gas ${b.gas_used}`,
    });
  }

  // Latest transactions and detectable contract deployments — take 12 most recent
  for (const t of txsRes.items.slice(0, 12)) {
    const ts = Date.parse(t.timestamp);
    const created = t.created_contract;
    const isDeployment = created !== null && created !== undefined;

    items.push({
      id:          `tx-${t.hash}`,
      kind:        isDeployment ? "deployment" : "transaction",
      blockNumber: t.block_number ?? null,
      txHash:      t.hash,
      address:     t.from?.hash ?? null,
      timestampMs: Number.isNaN(ts) ? now : ts,
      detail: isDeployment
        ? `Contract deployed at ${created?.hash ?? "unknown address"} by ${t.from?.hash ?? "unknown"}`
        : `${t.method ?? "transfer"} · ${weiToQmsShort(t.value)} QMS from ${t.from?.hash ?? "?"} → ${t.to?.hash ?? "contract creation"}`,
    });
  }

  // Finalized milestone
  if (finalized !== null) {
    items.push({
      id:          `finalized-${finalized}`,
      kind:        "finalized",
      blockNumber: finalized,
      txHash:      null,
      address:     null,
      timestampMs: now,
      detail:      `Finality milestone — block #${finalized} finalized`,
    });
  }

  items.sort((a, b) => b.timestampMs - a.timestampMs);

  const data: ActivityFeedResult = { items, errors, fetchedAt: now };
  _cache = { at: now, data };
  return data;
}

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  block:       "Blocks",
  pouw:        "PoUW",
  transaction: "Transactions",
  deployment:  "Deployments",
  finalized:   "Finalized",
};
