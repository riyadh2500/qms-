/**
 * apiService.ts — Module 1 (Developer API Dashboard) service layer.
 * JSON-RPC endpoint testing against the public QMS Testnet endpoints.
 *
 * Notes:
 *  - No credentials are involved: the public RPC requires no API key.
 *  - Method support is *probed live* before a method is shown as supported.
 *  - Request/response payloads are kept in memory only (session history),
 *    never persisted to localStorage.
 */

const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL       ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";
const QMS_CHAIN_ID = 19480;

export const RPC_ENDPOINTS = [PRIMARY_RPC, FALLBACK_RPC] as const;
export type RpcEndpointName = "primary" | "backup";

export function endpointUrl(name: RpcEndpointName): string {
  return name === "primary" ? PRIMARY_RPC : FALLBACK_RPC;
}

export const NETWORK_CONFIG = {
  networkName:   "QMS Testnet",
  chainId:       QMS_CHAIN_ID,
  chainIdHex:    "0x4c18",
  currency:      { name: "QMS", symbol: "QMS", decimals: 18 },
  primaryRpc:    PRIMARY_RPC,
  backupRpc:     FALLBACK_RPC,
  blockExplorer: "https://testnet.qmsscan.io",
} as const;

// ─── Method catalogue (spec requires availability to be verified live) ────────

export interface RpcMethodSpec {
  method:         string;
  description:    string;
  /** Safe, non-mutating parameters used for the support probe. */
  probeParams:    unknown[];
  /** Params template shown in the tester UI. */
  templateParams: unknown[];
}

export const RPC_METHOD_CATALOG: RpcMethodSpec[] = [
  {
    method: "eth_chainId",
    description: "Returns the chain ID of the network.",
    probeParams: [],
    templateParams: [],
  },
  {
    method: "eth_blockNumber",
    description: "Returns the latest block height.",
    probeParams: [],
    templateParams: [],
  },
  {
    method: "eth_getBlockByNumber",
    description: "Returns a block by number tag (e.g. latest, finalized).",
    probeParams: ["latest", false],
    templateParams: ["latest", false],
  },
  {
    method: "eth_getTransactionByHash",
    description: "Returns a transaction by hash (null when unknown).",
    probeParams: ["0x" + "0".repeat(64)],
    templateParams: ["0x262071b1beb4ce93ebfbd00a3495530e134af8414bb7e4c1a8e8c2d90b6e1fd5"],
  },
  {
    method: "eth_getBalance",
    description: "Returns the native QMS balance (wei) of an address.",
    probeParams: ["0x0000000000000000000000000000000000000000", "latest"],
    templateParams: ["0xa688aa69B39f4EBF4edD464Fd0cDAbef2B3B99a9", "latest"],
  },
  {
    method: "eth_gasPrice",
    description: "Returns the current gas price in wei.",
    probeParams: [],
    templateParams: [],
  },
  {
    method: "eth_estimateGas",
    description: "Estimates the gas required for a transaction object.",
    probeParams: [{ from: "0x0000000000000000000000000000000000000001", to: "0x0000000000000000000000000000000000000002", value: "0x1" }],
    templateParams: [{ from: "0x0000000000000000000000000000000000000001", to: "0x0000000000000000000000000000000000000002", value: "0x1" }],
  },
  {
    method: "eth_call",
    description: "Executes a read-only call against an address.",
    // Zero-address target with empty calldata: dispatches the method without
    // executing third-party bytecode (reverts on router contracts).
    probeParams: [{ to: "0x0000000000000000000000000000000000000000", data: "0x" }, "latest"],
    templateParams: [{ to: "0x0000000000000000000000000000000000000000", data: "0x" }, "latest"],
  },
];

// ─── Request execution ────────────────────────────────────────────────────────

export interface ApiTestResult {
  id:         string;
  endpoint:   string;
  method:     string;
  requestBody:string;
  response:   string;
  success:    boolean;
  latencyMs:  number;
  timestamp:  number; // unix ms
  error:      string | null;
}

/** Executes a raw JSON-RPC request string against an endpoint. */
export async function executeJsonRpc(
  endpoint: string,
  requestBody: string,
): Promise<ApiTestResult> {
  const id = `api_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const started = performance.now();

  let parsed: unknown;
  try {
    parsed = JSON.parse(requestBody);
  } catch {
    return {
      id, endpoint, method: "—", requestBody,
      response: "Invalid JSON body.",
      success: false, latencyMs: 0, timestamp: Date.now(),
      error: "Request body is not valid JSON.",
    };
  }
  if (typeof parsed !== "object" || parsed === null || !("method" in parsed)) {
    return {
      id, endpoint, method: "—", requestBody,
      response: "Body must be a JSON-RPC request object with a 'method' field.",
      success: false, latencyMs: 0, timestamp: Date.now(),
      error: "Missing jsonrpc 'method'.",
    };
  }

  const method = String((parsed as { method: unknown }).method);

  try {
    const res = await fetch(endpoint, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    requestBody,
      signal:  AbortSignal.timeout(15_000),
    });
    const latencyMs = Math.round(performance.now() - started);
    const text = await res.text();

    let formatted = text;
    try { formatted = JSON.stringify(JSON.parse(text), null, 2); } catch { /* keep raw */ }

    const ok = res.ok && !text.includes('"error"');
    pushHistory({
      id, endpoint, method, requestBody,
      response: formatted.slice(0, 20_000),
      success: ok, latencyMs, timestamp: Date.now(),
      error: ok ? null : `HTTP ${res.status}`,
    });

    return {
      id, endpoint, method, requestBody,
      response: formatted.slice(0, 20_000),
      success: ok, latencyMs, timestamp: Date.now(),
      error: ok ? null : `HTTP ${res.status}`,
    };
  } catch (e) {
    const latencyMs = Math.round(performance.now() - started);
    const msg = e instanceof Error ? e.message : String(e);
    const rec: ApiTestResult = {
      id, endpoint, method, requestBody,
      response: msg, success: false, latencyMs, timestamp: Date.now(), error: msg,
    };
    pushHistory(rec);
    return rec;
  }
}

/** Convenience: builds and runs a request for a catalogued method. */
export async function executeCataloguedMethod(
  spec: RpcMethodSpec,
  endpoint: string,
  params: unknown[],
): Promise<ApiTestResult> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: spec.method, params });
  return executeJsonRpc(endpoint, body);
}

// ─── Session history (in memory only) ────────────────────────────────────────

const MAX_HISTORY = 25;
let _history: ApiTestResult[] = [];

function pushHistory(entry: ApiTestResult): void {
  _history = [entry, ..._history].slice(0, MAX_HISTORY);
}

export function getApiHistory(): ApiTestResult[] {
  return [..._history];
}

export function clearApiHistory(): void {
  _history = [];
}

// ─── Live method support probing ─────────────────────────────────────────────

export interface MethodSupport {
  method:    string;
  /** null = not checked yet */
  supported: boolean | null;
  checkedAt: number | null;
  note:      string | null;
}

async function probeMethod(spec: RpcMethodSpec, endpoint: string): Promise<MethodSupport> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: spec.method, params: spec.probeParams });
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      return { method: spec.method, supported: false, checkedAt: Date.now(), note: `HTTP ${res.status}` };
    }
    const json = await res.json() as { result?: unknown; error?: { message?: string } };
    if (json.error) {
      return { method: spec.method, supported: false, checkedAt: Date.now(), note: json.error.message ?? "JSON-RPC error" };
    }
    // A present result field (including null for unknown hashes) means the method exists.
    return { method: spec.method, supported: true, checkedAt: Date.now(), note: json.result === null ? "supported (probe returned null)" : null };
  } catch (e) {
    return { method: spec.method, supported: false, checkedAt: Date.now(), note: e instanceof Error ? e.message : String(e) };
  }
}

export async function probeMethodSupport(endpoint = PRIMARY_RPC): Promise<MethodSupport[]> {
  const results: MethodSupport[] = [];
  // Sequential on purpose — avoids bursts against the public endpoint.
  for (const spec of RPC_METHOD_CATALOG) {
    results.push(await probeMethod(spec, endpoint));
  }
  return results;
}
