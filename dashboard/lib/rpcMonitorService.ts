/**
 * rpcMonitorService.ts
 * Measures client-observed RPC response times and connectivity.
 * All latency values are client-to-server round-trip times, not official network latency.
 */

export const PRIMARY_RPC  = "https://rpc.testnet.qms.finance";
export const FALLBACK_RPC = "https://qms-testnet.drpc.org";
export const QMS_CHAIN_ID = 19480;

// ─── Types ────────────────────────────────────────────────────────────────────

export type RpcStatus = "online" | "offline" | "slow" | "unknown";

export interface RpcEndpointResult {
  url:            string;
  status:         RpcStatus;
  latencyMs:      number | null;
  blockNumber:    number | null;
  chainId:        number | null;
  chainIdMatch:   boolean;
  error:          string | null;
  checkedAt:      number; // unix ms
}

export interface DiagnosticResult {
  method:     string;
  success:    boolean;
  latencyMs:  number | null;
  result:     string | null;
  error:      string | null;
}

export interface HistoryEntry {
  timestamp:        number; // unix ms
  primaryLatencyMs: number | null;
  backupLatencyMs:  number | null;
  primaryOnline:    boolean;
  backupOnline:     boolean;
}

export interface MonitorSnapshot {
  primary:   RpcEndpointResult;
  backup:    RpcEndpointResult;
  activeRpc: "primary" | "backup" | "none";
  checkedAt: number;
}

// ─── In-memory history (max 60 entries, ~15 min at 15s intervals) ─────────────

const MAX_HISTORY = 60;
let _history: HistoryEntry[] = [];

export function getHistory(): HistoryEntry[] {
  return [..._history];
}

function pushHistory(entry: HistoryEntry) {
  _history = [entry, ..._history].slice(0, MAX_HISTORY);
}

// ─── Core probe ───────────────────────────────────────────────────────────────

async function probeRpc(url: string): Promise<RpcEndpointResult> {
  const start = performance.now();
  const body  = JSON.stringify({ jsonrpc: "2.0", method: "eth_blockNumber", params: [], id: 1 });

  try {
    const res = await fetch(url, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal:  AbortSignal.timeout(10_000),
    });

    const latencyMs = Math.round(performance.now() - start);

    if (!res.ok) {
      return { url, status: "offline", latencyMs, blockNumber: null, chainId: null, chainIdMatch: false, error: `HTTP ${res.status}`, checkedAt: Date.now() };
    }

    const json = await res.json() as { result?: string; error?: { message: string } };
    if (json.error) {
      return { url, status: "offline", latencyMs, blockNumber: null, chainId: null, chainIdMatch: false, error: json.error.message, checkedAt: Date.now() };
    }

    const blockNumber = json.result ? parseInt(json.result, 16) : null;

    // Also fetch chainId
    const chainRes = await fetch(url, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ jsonrpc: "2.0", method: "eth_chainId", params: [], id: 2 }),
      signal:  AbortSignal.timeout(5_000),
    });
    const chainJson = await chainRes.json() as { result?: string };
    const chainId   = chainJson.result ? parseInt(chainJson.result, 16) : null;

    const status: RpcStatus = latencyMs > 3000 ? "slow" : "online";

    return {
      url, status, latencyMs, blockNumber, chainId,
      chainIdMatch: chainId === QMS_CHAIN_ID,
      error:        null,
      checkedAt:    Date.now(),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      url, status: "offline", latencyMs,
      blockNumber: null, chainId: null, chainIdMatch: false,
      error: msg, checkedAt: Date.now(),
    };
  }
}

// ─── Full snapshot ────────────────────────────────────────────────────────────

export async function checkAllEndpoints(): Promise<MonitorSnapshot> {
  const [primary, backup] = await Promise.all([
    probeRpc(PRIMARY_RPC),
    probeRpc(FALLBACK_RPC),
  ]);

  pushHistory({
    timestamp:        Date.now(),
    primaryLatencyMs: primary.latencyMs,
    backupLatencyMs:  backup.latencyMs,
    primaryOnline:    primary.status !== "offline",
    backupOnline:     backup.status !== "offline",
  });

  const activeRpc =
    primary.status !== "offline" ? "primary" :
    backup.status  !== "offline" ? "backup"  : "none";

  return { primary, backup, activeRpc, checkedAt: Date.now() };
}

// ─── Diagnostics — test individual methods ────────────────────────────────────

interface RpcRequest { method: string; params: unknown[] }

const DIAGNOSTIC_METHODS: RpcRequest[] = [
  { method: "eth_chainId",         params: [] },
  { method: "eth_blockNumber",     params: [] },
  { method: "eth_getBlockByNumber", params: ["latest", false] },
  { method: "eth_gasPrice",        params: [] },
  { method: "eth_getBalance",      params: ["0x0000000000000000000000000000000000000000", "latest"] },
];

export async function runDiagnostics(rpcUrl: string): Promise<DiagnosticResult[]> {
  const results: DiagnosticResult[] = [];

  for (const req of DIAGNOSTIC_METHODS) {
    const start = performance.now();
    try {
      const res = await fetch(rpcUrl, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ jsonrpc: "2.0", ...req, id: 1 }),
        signal:  AbortSignal.timeout(8_000),
      });
      const latencyMs = Math.round(performance.now() - start);
      const json = await res.json() as { result?: unknown; error?: { message: string } };

      if (json.error) {
        results.push({ method: req.method, success: false, latencyMs, result: null, error: json.error.message });
      } else {
        const resultStr = typeof json.result === "object"
          ? JSON.stringify(json.result).slice(0, 80) + "…"
          : String(json.result ?? "null");
        results.push({ method: req.method, success: true, latencyMs, result: resultStr, error: null });
      }
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start);
      results.push({ method: req.method, success: false, latencyMs, result: null, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}

// ─── Stats computed from history ──────────────────────────────────────────────

export interface RpcStats {
  totalChecks:     number;
  successCount:    number;
  failureCount:    number;
  successRate:     number; // 0-100
  avgLatencyMs:    number | null;
  minLatencyMs:    number | null;
  maxLatencyMs:    number | null;
}

export function computeStats(entries: HistoryEntry[], rpc: "primary" | "backup"): RpcStats {
  if (entries.length === 0) return { totalChecks: 0, successCount: 0, failureCount: 0, successRate: 0, avgLatencyMs: null, minLatencyMs: null, maxLatencyMs: null };

  const latencies: number[] = [];
  let success = 0;

  for (const e of entries) {
    const online   = rpc === "primary" ? e.primaryOnline   : e.backupOnline;
    const latency  = rpc === "primary" ? e.primaryLatencyMs : e.backupLatencyMs;
    if (online) success++;
    if (latency !== null && latency > 0) latencies.push(latency);
  }

  return {
    totalChecks:  entries.length,
    successCount: success,
    failureCount: entries.length - success,
    successRate:  Math.round((success / entries.length) * 100),
    avgLatencyMs: latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
    minLatencyMs: latencies.length > 0 ? Math.min(...latencies) : null,
    maxLatencyMs: latencies.length > 0 ? Math.max(...latencies) : null,
  };
}
