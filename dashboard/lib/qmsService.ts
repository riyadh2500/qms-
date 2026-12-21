import { createPublicClient, http, type Chain, type Block } from "viem";

// ─── RPC endpoints ────────────────────────────────────────────────────────────

const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL    ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";

// ─── Chain Config ─────────────────────────────────────────────────────────────

const qmsTestnet: Chain = {
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: {
    default: { http: [PRIMARY_RPC] },
    public:  { http: [PRIMARY_RPC] },
  },
};

// ─── Viem client (used for block fetching) ────────────────────────────────────

function makeClient(rpcUrl: string) {
  return createPublicClient({
    chain: qmsTestnet,
    transport: http(rpcUrl, { timeout: 15_000, retryCount: 1, retryDelay: 800 }),
  });
}

async function withFallback<T>(fn: (client: ReturnType<typeof makeClient>) => Promise<T>): Promise<T> {
  try {
    return await fn(makeClient(PRIMARY_RPC));
  } catch (primaryErr) {
    console.warn("[qmsService] Primary RPC failed, trying fallback:", primaryErr);
    return fn(makeClient(FALLBACK_RPC));
  }
}

// ─── Raw JSON-RPC (bypasses viem for transaction calls) ───────────────────────
// QMS testnet returns type as "0x0" hex string instead of viem-expected "legacy",
// which causes viem's getTransaction to throw. We call the RPC directly instead.

async function rawRpc<T = unknown>(method: string, params: unknown[]): Promise<T> {
  const body    = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  const headers = { "Content-Type": "application/json" };

  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json() as { result?: T; error?: { message: string } };
      if (json.error) throw new Error(json.error.message);
      if (json.result === undefined || json.result === null) throw new Error("null result");
      return json.result;
    } catch (e) {
      if (url === FALLBACK_RPC) throw e;
      console.warn(`[qmsService] ${url} failed for ${method}, retrying fallback`);
    }
  }
  throw new Error(`${method} exhausted all RPCs`);
}

// ─── Hex helpers ──────────────────────────────────────────────────────────────

function hexToBigInt(hex: string | null | undefined): bigint {
  if (!hex || hex === "0x") return 0n;
  return BigInt(hex);
}

function hexToNumber(hex: string | null | undefined): number {
  if (!hex || hex === "0x") return 0;
  return parseInt(hex, 16);
}

function normaliseTxType(typeHex: string | null | undefined): string {
  // QMS testnet returns "0x0", "0x1", "0x2" etc.
  const map: Record<string, string> = {
    "0x0": "0", "0x1": "1", "0x2": "2", "0x3": "3",
    "legacy": "0", "eip2930": "1", "eip1559": "2", "eip4844": "3",
  };
  if (!typeHex) return "0";
  return map[typeHex.toLowerCase()] ?? typeHex;
}

// ─── Exported Types ───────────────────────────────────────────────────────────

export interface NetworkStatus {
  blockNumber: number;
  chainId: number;
  isConnected: boolean;
  lastUpdated: string;
}

export interface BlockSummary {
  number: number;
  hash: string;
  parentHash: string;
  timestamp: number;
  transactionCount: number;
  gasUsed: string;
  gasLimit: string;
  miner: string;
}

export interface TransactionDetail {
  hash: string;
  blockNumber: number;
  from: string;
  to: string | null;
  value: bigint;
  gas: bigint;
  gasPrice: bigint | null;
  input: string;
  nonce: number;
  transactionIndex: number | null;
  type: string;
}

export interface NetworkStatistics {
  latestBlockNumber: number;
  /** null when testnet timestamps are not distinct enough to calculate */
  avgBlockTime: number | null;
  totalTransactions: number;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function blockToSummary(block: Block): BlockSummary {
  return {
    number:           Number(block.number   ?? 0n),
    hash:             block.hash            ?? "",
    parentHash:       block.parentHash,
    timestamp:        Number(block.timestamp),
    transactionCount: Array.isArray(block.transactions) ? block.transactions.length : 0,
    gasUsed:          block.gasUsed.toString(),
    gasLimit:         block.gasLimit.toString(),
    miner:            block.miner,
  };
}

async function fetchBlocksBatched(
  client: ReturnType<typeof makeClient>,
  start: bigint,
  count: number,
  batchSize = 5,
): Promise<Block[]> {
  const results: Block[] = [];
  for (let offset = 0; offset < count; offset += batchSize) {
    const batch: Promise<Block>[] = [];
    for (let i = offset; i < Math.min(offset + batchSize, count); i++) {
      const target = start - BigInt(i);
      if (target < 0n) break;
      batch.push(client.getBlock({ blockNumber: target, includeTransactions: false }));
    }
    const settled = await Promise.allSettled(batch);
    for (const s of settled) {
      if (s.status === "fulfilled") results.push(s.value);
    }
  }
  return results;
}

function calcAvgBlockTime(blocks: Block[]): number | null {
  const sorted = [...blocks].sort((a, b) => Number((b.number ?? 0n) - (a.number ?? 0n)));
  const diffs: number[] = [];
  for (let i = 0; i < Math.min(sorted.length - 1, 9); i++) {
    const diff = Number(sorted[i].timestamp) - Number(sorted[i + 1].timestamp);
    if (diff > 0) diffs.push(diff);
  }
  if (diffs.length === 0) return null;
  return Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 10) / 10;
}

// ─── Raw TX response shape from QMS RPC ──────────────────────────────────────

interface RawTx {
  hash:             string;
  blockNumber:      string | null;
  from:             string;
  to:               string | null;
  value:            string;
  gas:              string;
  gasPrice:         string | null;
  maxFeePerGas?:    string | null;
  input:            string;
  nonce:            string;
  transactionIndex: string | null;
  type:             string | null;
}

function rawTxToDetail(tx: RawTx): TransactionDetail {
  const gasPrice = tx.gasPrice ?? tx.maxFeePerGas ?? null;
  return {
    hash:             tx.hash,
    blockNumber:      hexToNumber(tx.blockNumber ?? "0x0"),
    from:             tx.from,
    to:               tx.to ?? null,
    value:            hexToBigInt(tx.value),
    gas:              hexToBigInt(tx.gas),
    gasPrice:         gasPrice ? hexToBigInt(gasPrice) : null,
    input:            tx.input ?? "0x",
    nonce:            hexToNumber(tx.nonce),
    transactionIndex: tx.transactionIndex ? hexToNumber(tx.transactionIndex) : null,
    type:             normaliseTxType(tx.type),
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getNetworkStatus(): Promise<NetworkStatus> {
  try {
    const [blockNumber, chainId] = await withFallback((c) =>
      Promise.all([c.getBlockNumber(), c.getChainId()])
    );
    return {
      blockNumber: Number(blockNumber),
      chainId:     Number(chainId),
      isConnected: true,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return { blockNumber: 0, chainId: 0, isConnected: false, lastUpdated: new Date().toISOString() };
  }
}

export async function getLatestBlocks(count: number): Promise<BlockSummary[]> {
  return withFallback(async (client) => {
    const latest = await client.getBlockNumber();
    const blocks = await fetchBlocksBatched(client, latest, count);
    return blocks.map(blockToSummary);
  });
}

export async function getBlockByNumber(blockNumber: bigint): Promise<BlockSummary> {
  return withFallback(async (client) => {
    const block = await client.getBlock({ blockNumber, includeTransactions: false });
    return blockToSummary(block);
  });
}

export async function getBlockByHash(hash: string): Promise<BlockSummary> {
  return withFallback(async (client) => {
    const block = await client.getBlock({ blockHash: hash as `0x${string}`, includeTransactions: false });
    return blockToSummary(block);
  });
}

/** Uses raw JSON-RPC instead of viem because QMS testnet returns type as "0x0"
 *  which viem's type parser does not accept. */
export async function getTransactionByHash(hash: string): Promise<TransactionDetail> {
  const tx = await rawRpc<RawTx>("eth_getTransactionByHash", [hash]);
  return rawTxToDetail(tx);
}

/** Uses raw JSON-RPC for the same reason as getTransactionByHash. */
export async function getBlockTransactions(blockNumber: bigint): Promise<TransactionDetail[]> {
  const hexNum = "0x" + blockNumber.toString(16);
  const block = await rawRpc<{ transactions: RawTx[] }>(
    "eth_getBlockByNumber",
    [hexNum, true],
  );
  if (!Array.isArray(block.transactions)) return [];
  return block.transactions.map(rawTxToDetail);
}

export async function getNetworkStatistics(): Promise<NetworkStatistics> {
  return withFallback(async (client) => {
    const latestNumber = await client.getBlockNumber();
    const blocks       = await fetchBlocksBatched(client, latestNumber, 20);
    const avgBlockTime = calcAvgBlockTime(blocks);
    const totalTransactions = blocks.reduce(
      (sum, b) => sum + (Array.isArray(b.transactions) ? b.transactions.length : 0),
      0,
    );
    return { latestBlockNumber: Number(latestNumber), avgBlockTime, totalTransactions };
  });
}
