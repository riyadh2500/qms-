/**
 * contractAnalyticsService.ts — Module 4 (Smart Contract Analytics) data layer.
 *
 * Scope (honest): analytics cover the LOCAL Deployed Contract Library saved in
 * this browser (Phase 5) plus interaction records logged by the Contract
 * Interaction view. These are NOT network-wide indexed statistics; per-contract
 * chain facts (creation block, gas used, code presence) are fetched live per
 * saved address when a detail view is opened.
 *
 * localStorage keys hold non-sensitive records only.
 */

import { loadContractLibrary, type SavedContract } from "./contractService";

const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";

// ─── Interaction log (recorded by Contract Interaction going forward) ────────

export interface InteractionRecord {
  id:              string;
  contractAddress: string;
  functionName:    string;
  kind:            "read" | "write";
  success:         boolean;
  txHash:          string | null;
  at:              number; // unix ms
}

const INTERACTION_KEY = "qms_contract_interactions";
const MAX_INTERACTIONS = 200;

export function loadInteractionLog(): InteractionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(INTERACTION_KEY);
    const parsed = raw ? JSON.parse(raw) as InteractionRecord[] : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function logInteraction(record: Omit<InteractionRecord, "id" | "at">): void {
  if (typeof window === "undefined") return;
  const entry: InteractionRecord = {
    ...record,
    id: `ix_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
  };
  const list = [entry, ...loadInteractionLog()].slice(0, MAX_INTERACTIONS);
  try { localStorage.setItem(INTERACTION_KEY, JSON.stringify(list)); } catch { /* quota */ }
}

// ─── Summary over the local library ──────────────────────────────────────────

export interface ContractAnalyticsSummary {
  totalSaved:        number;
  withAbi:           number;
  withTxHash:        number;
  totalInteractions: number;
  readInteractions:  number;
  writeInteractions: number;
  firstDeploymentAt: number | null;
  lastDeploymentAt:  number | null;
}

export function computeContractSummary(): ContractAnalyticsSummary {
  const library = loadContractLibrary();
  const interactions = loadInteractionLog();
  const dates = library.map(c => c.deployedAt).filter(n => typeof n === "number");

  return {
    totalSaved:        library.length,
    withAbi:           library.filter(c => Array.isArray(c.abi) && c.abi.length > 0).length,
    withTxHash:        library.filter(c => Boolean(c.txHash)).length,
    totalInteractions: interactions.length,
    readInteractions:  interactions.filter(i => i.kind === "read").length,
    writeInteractions: interactions.filter(i => i.kind === "write").length,
    firstDeploymentAt: dates.length > 0 ? Math.min(...dates) : null,
    lastDeploymentAt:  dates.length > 0 ? Math.max(...dates) : null,
  };
}

export interface DeploymentHistoryEntry {
  id:         string;
  name:       string;
  address:    string;
  txHash:     string | null;
  deployedAt: number;
  chainId:    number;
  hasAbi:     boolean;
}

export function computeDeploymentHistory(): DeploymentHistoryEntry[] {
  return loadContractLibrary()
    .map(c => ({
      id: c.id, name: c.name, address: c.address,
      txHash: c.txHash ?? null, deployedAt: c.deployedAt,
      chainId: c.chainId, hasAbi: Array.isArray(c.abi) && c.abi.length > 0,
    }))
    .sort((a, b) => b.deployedAt - a.deployedAt);
}

/** Read/write interaction counts grouped per contract address (lowercase). */
export function logInteractionCountsFor(): Record<string, { reads: number; writes: number }> {
  const out: Record<string, { reads: number; writes: number }> = {};
  for (const r of loadInteractionLog()) {
    const key = r.contractAddress.toLowerCase();
    const cur = out[key] ?? { reads: 0, writes: 0 };
    if (r.kind === "read") cur.reads += 1; else cur.writes += 1;
    out[key] = cur;
  }
  return out;
}

// ─── Live per-contract chain facts ───────────────────────────────────────────

export interface ContractChainDetail {
  address:          string;
  codePresent:       boolean | null;
  creationBlock:     number | null;
  creationTxHash:    string | null;
  creationInputBytes: number | null;
  gasUsed:           string | null;
  explorerUrl:       string;
}

async function rpc<T>(method: string, params: unknown[]): Promise<T | null> {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const json = await res.json() as { result?: T; error?: unknown };
      if (json.error) continue;
      return (json.result ?? null) as T | null;
    } catch { /* fallback */ }
  }
  return null;
}

interface RawTx { blockNumber?: string | null; input?: string | null; hash?: string }
interface RawReceipt { contractAddress?: string | null; gasUsed?: string | null; status?: string | null }

export async function fetchContractChainDetail(saved: SavedContract): Promise<ContractChainDetail> {
  const [code, tx, receipt] = await Promise.all([
    rpc<string>("eth_getCode", [saved.address, "latest"]),
    saved.txHash ? rpc<RawTx>("eth_getTransactionByHash", [saved.txHash]) : Promise.resolve(null),
    saved.txHash ? rpc<RawReceipt>("eth_getTransactionReceipt", [saved.txHash]) : Promise.resolve(null),
  ]);

  const creationBlock = tx?.blockNumber ? parseInt(tx.blockNumber, 16) : null;
  const input = tx?.input ?? null;
  const creationInputBytes = input && input.length > 2 ? Math.round((input.length - 2) / 2) : (input ? 0 : null);

  return {
    address:           saved.address,
    codePresent:       typeof code === "string" ? code.length > 2 : null,
    creationBlock,
    creationTxHash:    saved.txHash ?? null,
    creationInputBytes,
    gasUsed:           receipt?.gasUsed ?? null,
    explorerUrl:       `https://testnet.qmsscan.io/address/${saved.address}`,
  };
}
