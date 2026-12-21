"use client";
/**
 * priceContext.tsx
 * Global real-time price feed from QWAP WQMS/USDC pool.
 * Fetches every 15s. Provides prices everywhere via React context.
 *
 * Prices:
 *   QMS  = WQMS price (same underlying asset)
 *   WQMS = USDC reserve / WQMS reserve
 *   USDC = $1.00 (stablecoin)
 *   LP   = pool TVL / totalSupply
 */
import React, {
  createContext, useContext, useState, useEffect, useCallback, useRef,
} from "react";
import { QWAP } from "@/lib/defiService";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TokenPrice {
  symbol:    string;
  priceUsd:  number;      // USD price
  change24h: number;      // % change (from first fetch vs latest)
  up:        boolean;
}

export interface PriceFeed {
  prices:       Record<string, TokenPrice>;
  qmsPrice:     number;   // shortcut: QMS/WQMS USD price
  lastUpdated:  Date | null;
  isLoading:    boolean;
  error:        string | null;
  refresh:      () => void;
}

const DEFAULT: PriceFeed = {
  prices:      {},
  qmsPrice:    0,
  lastUpdated: null,
  isLoading:   true,
  error:       null,
  refresh:     () => {},
};

// ─── Context ──────────────────────────────────────────────────────────────────

const PriceCtx = createContext<PriceFeed>(DEFAULT);

export function usePrices(): PriceFeed {
  return useContext(PriceCtx);
}

// ─── RPC helper ───────────────────────────────────────────────────────────────

const PRIMARY  = "https://rpc.testnet.qms.finance";
const FALLBACK = "https://qms-testnet.drpc.org";

async function ethCall(to: string, data: string): Promise<string> {
  const body = JSON.stringify({
    jsonrpc: "2.0", method: "eth_call",
    params: [{ to, data }, "latest"], id: 1,
  });
  for (const url of [PRIMARY, FALLBACK]) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      const j = await r.json() as { result?: string; error?: { message: string } };
      if (j.error) continue;
      return j.result ?? "0x";
    } catch { /* next endpoint */ }
  }
  throw new Error("RPC unavailable");
}

// ─── Fetch pool data ──────────────────────────────────────────────────────────

interface PoolData {
  qmsPrice:    number;
  wqmsPrice:   number;
  lpPrice:     number;
  reserve0:    bigint;
  reserve1:    bigint;
  totalSupply: bigint;
  token0:      string;
}

async function fetchPoolData(): Promise<PoolData> {
  const [resHex, t0Hex, tsHex] = await Promise.all([
    ethCall(QWAP.POOL, "0x0902f1ac"),  // getReserves()
    ethCall(QWAP.POOL, "0x0dfe1681"),  // token0()
    ethCall(QWAP.POOL, "0x18160ddd"),  // totalSupply()
  ]);

  const r  = resHex.slice(2);
  const r0 = BigInt("0x" + (r.slice(0, 64)  || "0"));
  const r1 = BigInt("0x" + (r.slice(64, 128)|| "0"));
  const t0 = "0x" + t0Hex.slice(-40);
  const ts = BigInt(tsHex || "0x0");

  const isT0WQMS = t0.toLowerCase() === QWAP.WQMS.toLowerCase();
  const rWqms = Number(isT0WQMS ? r0 : r1) / 1e18;
  const rUsdc = Number(isT0WQMS ? r1 : r0) / 1e6;

  if (rWqms === 0) return { qmsPrice: 0, wqmsPrice: 0, lpPrice: 0, reserve0: r0, reserve1: r1, totalSupply: ts, token0: t0 };

  const price = rUsdc / rWqms;
  const tvl   = rWqms * price + rUsdc;
  const lpPx  = Number(ts) > 0 ? tvl / (Number(ts) / 1e18) : 0;

  return {
    qmsPrice:  price,
    wqmsPrice: price,
    lpPrice:   lpPx,
    reserve0:  r0,
    reserve1:  r1,
    totalSupply: ts,
    token0:    t0,
  };
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PriceProvider({ children }: { children: React.ReactNode }) {
  const [prices,      setPrices]      = useState<Record<string, TokenPrice>>({});
  const [qmsPrice,    setQmsPrice]    = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isLoading,   setIsLoading]   = useState(true);
  const [error,       setError]       = useState<string | null>(null);

  // Keep first-fetch prices for 24h change simulation
  const firstPrices = useRef<Record<string, number>>({});

  const fetchPrices = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchPoolData();

      const rawPrices: Record<string, number> = {
        QMS:  data.qmsPrice,
        WQMS: data.wqmsPrice,
        USDC: 1.0,
        LP:   data.lpPrice,
      };

      // Store first prices for change calculation
      if (Object.keys(firstPrices.current).length === 0) {
        firstPrices.current = { ...rawPrices };
      }

      const newPrices: Record<string, TokenPrice> = {};
      for (const [sym, price] of Object.entries(rawPrices)) {
        const first  = firstPrices.current[sym] ?? price;
        const change = first > 0 ? ((price - first) / first) * 100 : 0;
        newPrices[sym] = {
          symbol:   sym,
          priceUsd: price,
          change24h: change,
          up:       change >= 0,
        };
      }

      setPrices(newPrices);
      setQmsPrice(data.qmsPrice);
      setLastUpdated(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Price feed unavailable");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrices();
    const timer = setInterval(fetchPrices, 15_000);
    return () => clearInterval(timer);
  }, [fetchPrices]);

  return (
    <PriceCtx.Provider value={{
      prices,
      qmsPrice,
      lastUpdated,
      isLoading,
      error,
      refresh: fetchPrices,
    }}>
      {children}
    </PriceCtx.Provider>
  );
}

// ─── Utility hooks ────────────────────────────────────────────────────────────

/** Get price for a single token symbol */
export function useTokenPrice(symbol: string): TokenPrice | null {
  const { prices } = usePrices();
  return prices[symbol] ?? null;
}

/** Format USD price nicely */
export function fmtPrice(p: number): string {
  if (p === 0)       return "—";
  if (p >= 1000)     return `$${p.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (p >= 1)        return `$${p.toFixed(4)}`;
  if (p >= 0.0001)   return `$${p.toFixed(6)}`;
  return `$${p.toExponential(3)}`;
}

/** Format % change */
export function fmtChange(pct: number): string {
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
}
