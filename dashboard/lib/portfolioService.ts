/**
 * portfolioService.ts — Module 5 (Address Portfolio Tracker) data layer.
 *
 * Sources:
 *   - Native balance: RPC eth_getBalance (reuses walletService client config)
 *   - Address info & transaction history: QMSScan Blockscout v2 API
 *   - ERC-20 metadata/balances: eth_call via viem readContract (verified ABI)
 *
 * Honesty rules:
 *   - Only tokens with deployed code AND readable name/symbol/decimals are shown.
 *   - Manually imported tokens are labelled as such.
 *   - No token prices, no USD totals (no verified price source).
 *   - localStorage stores tracked addresses + imported token records only —
 *     never private keys or secrets.
 */

import { createPublicClient, http, isAddress, formatUnits, type Chain } from "viem";
import { getQmsBalance } from "./walletService";

const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC_URL = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL ?? "https://qms-testnet.drpc.org";
const BLOCKSCOUT_BASE = "https://testnet.qmsscan.io/api/v2";
export const EXPLORER_ADDRESS_URL = "https://testnet.qmsscan.io/address/";

const qmsChain: Chain = {
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: { default: { http: [PRIMARY_RPC] }, public: { http: [PRIMARY_RPC] } },
};

function makeClient() {
  return createPublicClient({ chain: qmsChain, transport: http(PRIMARY_RPC, { timeout: 15_000 }) });
}

// ─── Address validation ──────────────────────────────────────────────────────

export function isValidEvmAddress(input: string): boolean {
  return typeof input === "string" && input.trim().length > 0 && isAddress(input.trim());
}

// ─── Tracked addresses (localStorage, non-sensitive) ─────────────────────────

export interface TrackedAddress {
  address: string;
  label?: string;
  addedAt: number; // unix ms
}

const ADDRESS_KEY = "qms_tracked_addresses";

export function loadTrackedAddresses(): TrackedAddress[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ADDRESS_KEY);
    const parsed = raw ? JSON.parse(raw) as TrackedAddress[] : [];
    return Array.isArray(parsed) ? parsed.filter(t => isValidEvmAddress(t.address)) : [];
  } catch { return []; }
}

export function saveTrackedAddress(entry: TrackedAddress): TrackedAddress[] {
  const list = loadTrackedAddresses();
  if (!list.some(t => t.address.toLowerCase() === entry.address.toLowerCase())) {
    list.unshift(entry);
  }
  localStorage.setItem(ADDRESS_KEY, JSON.stringify(list));
  return list;
}

export function removeTrackedAddress(address: string): TrackedAddress[] {
  const list = loadTrackedAddresses().filter(t => t.address.toLowerCase() !== address.toLowerCase());
  localStorage.setItem(ADDRESS_KEY, JSON.stringify(list));
  return list;
}

// ─── Address info + native balance ───────────────────────────────────────────

export interface AddressInfo {
  address:        string;
  balanceQms:     string;
  txCount:        number | null;
  isContract:     boolean | null;
  blockscoutUrl:  string;
}

interface BsAddress {
  coin_balance?:      string;
  transactions_count?: number;
  is_contract?:       boolean;
}

export async function fetchAddressInfo(address: string): Promise<AddressInfo> {
  const normalized = address.trim();
  const [balance, info] = await Promise.all([
    getQmsBalance(normalized),
    fetch(`${BLOCKSCOUT_BASE}/addresses/${normalized}`, {
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/json" },
    })
      .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json() as Promise<BsAddress>; })
      .catch(() => null),
  ]);

  return {
    address:       normalized,
    balanceQms:    balance,
    txCount:       typeof info?.transactions_count === "number" ? info.transactions_count : null,
    isContract:    typeof info?.is_contract === "boolean" ? info.is_contract : null,
    blockscoutUrl: `${EXPLORER_ADDRESS_URL}${normalized}`,
  };
}

// ─── Transaction history ─────────────────────────────────────────────────────

export interface PortfolioTx {
  hash:        string;
  from:        string;
  to:          string | null;
  valueWei:    string;
  valueQms:    string;
  blockNumber: number | null;
  timestamp:   string;
  direction:   "in" | "out";
  status:      string | null;
  method:      string | null;
}

interface BsTx {
  hash:         string;
  from:         { hash: string };
  to:           { hash: string } | null;
  value:        string;
  block_number: number | null;
  timestamp:    string;
  status:       string | null;
  method:       string | null;
}

function weiToQms(wei: string): string {
  try {
    if (!wei || wei === "0") return "0";
    return formatUnits(BigInt(wei), 18);
  } catch { return "—"; }
}

export async function fetchAddressTransactions(address: string, limit = 25): Promise<PortfolioTx[]> {
  const normalized = address.trim();
  const lower = normalized.toLowerCase();
  const res = await fetch(`${BLOCKSCOUT_BASE}/addresses/${normalized}/transactions`, {
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Blockscout address txs → HTTP ${res.status}`);
  const json = await res.json() as { items?: BsTx[] };
  const items = Array.isArray(json.items) ? json.items : [];

  return items.slice(0, limit).map(t => ({
    hash:        t.hash,
    from:        t.from?.hash ?? "",
    to:          t.to?.hash ?? null,
    valueWei:    t.value ?? "0",
    valueQms:    weiToQms(t.value ?? "0"),
    blockNumber: t.block_number ?? null,
    timestamp:   t.timestamp,
    direction:   (t.from?.hash ?? "").toLowerCase() === lower ? "out" : "in",
    status:      t.status ?? null,
    method:      t.method ?? null,
  }));
}

// ─── ERC-20 token records (localStorage, non-sensitive) ───────────────────────

export interface TokenRecord {
  address:    string;
  symbol:     string;
  name:       string;
  decimals:   number;
  importedAt: number; // unix ms
  manual:     true;
}

const TOKEN_KEY = "qms_tracked_tokens";

export function loadTokenRecords(): TokenRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    const parsed = raw ? JSON.parse(raw) as TokenRecord[] : [];
    return Array.isArray(parsed) ? parsed.filter(t => isValidEvmAddress(t.address)) : [];
  } catch { return []; }
}

export function saveTokenRecord(record: TokenRecord): TokenRecord[] {
  const list = loadTokenRecords();
  if (!list.some(t => t.address.toLowerCase() === record.address.toLowerCase())) {
    list.unshift(record);
  }
  localStorage.setItem(TOKEN_KEY, JSON.stringify(list));
  return list;
}

export function removeTokenRecord(address: string): TokenRecord[] {
  const list = loadTokenRecords().filter(t => t.address.toLowerCase() !== address.toLowerCase());
  localStorage.setItem(TOKEN_KEY, JSON.stringify(list));
  return list;
}

// ─── ERC-20 on-chain reads (verified ABI definitions) ─────────────────────────

const ERC20_ABI = [
  { type: "function", name: "name",     stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "symbol",   stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
] as const;

export interface Erc20Metadata {
  name:     string;
  symbol:   string;
  decimals: number;
}

export interface TokenVerification {
  /** bytecode present at the address (eth_getCode non-empty) */
  codePresent:  boolean | null;
  /** Blockscout is_contract flag when reachable */
  isContract:   boolean | null;
  /** Blockscout verified-source flag when reachable */
  sourceVerified: boolean | null;
}

export async function verifyTokenContract(address: string): Promise<TokenVerification> {
  const normalized = address.trim();
  const client = makeClient();

  let codePresent: boolean | null = null;
  try {
    const code = await client.getCode({ address: normalized as `0x${string}` });
    codePresent = typeof code === "string" && code.length > 2;
  } catch {
    try {
      const fb = createPublicClient({ chain: qmsChain, transport: http(FALLBACK_RPC_URL, { timeout: 15_000 }) });
      const code = await fb.getCode({ address: normalized as `0x${string}` });
      codePresent = typeof code === "string" && code.length > 2;
    } catch { codePresent = null; }
  }

  let isContract: boolean | null = null;
  let sourceVerified: boolean | null = null;
  try {
    const res = await fetch(`${BLOCKSCOUT_BASE}/addresses/${normalized}`, {
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const json = await res.json() as { is_contract?: boolean; is_verified?: boolean };
      isContract     = typeof json.is_contract === "boolean" ? json.is_contract : null;
      sourceVerified = typeof json.is_verified === "boolean" ? json.is_verified : null;
    }
  } catch { /* explorer metadata unreachable — leave null */ }

  return { codePresent, isContract, sourceVerified };
}

export async function fetchErc20Metadata(address: string): Promise<Erc20Metadata> {
  const normalized = address.trim();
  const client = makeClient();
  const [name, symbol, decimals] = await Promise.all([
    client.readContract({ address: normalized as `0x${string}`, abi: ERC20_ABI, functionName: "name" }) as Promise<string>,
    client.readContract({ address: normalized as `0x${string}`, abi: ERC20_ABI, functionName: "symbol" }) as Promise<string>,
    client.readContract({ address: normalized as `0x${string}`, abi: ERC20_ABI, functionName: "decimals" }) as Promise<number>,
  ]);
  if (typeof name !== "string" || typeof symbol !== "string" || typeof decimals !== "number") {
    throw new Error("Token did not return readable ERC-20 metadata.");
  }
  return { name, symbol, decimals };
}

export async function fetchErc20Balance(token: TokenRecord, holder: string): Promise<string> {
  const client = makeClient();
  const balance = await client.readContract({
    address: token.address as `0x${string}`,
    abi:      ERC20_ABI,
    functionName: "balanceOf",
    args:     [holder as `0x${string}`],
  }) as bigint;
  return formatUnits(balance, token.decimals);
}
