"use client";
/**
 * PriceTicker — scrolling live price bar shown at the top of every page.
 * Uses PriceContext for real-time data.
 */
import Image from "next/image";
import { usePrices, fmtPrice, fmtChange } from "@/lib/priceContext";

const TOKEN_LOGOS: Record<string, string> = {
  QMS:  "/tokens/qms.png",
  WQMS: "/tokens/wqms.png",
  USDC: "/tokens/usdc.png",
};

const TOKEN_ORDER = ["QMS", "WQMS", "USDC", "LP"];

function TickerItem({ symbol, price, change, up }: {
  symbol: string; price: number; change: number; up: boolean;
}) {
  const logo = TOKEN_LOGOS[symbol];
  return (
    <span className="inline-flex items-center gap-2 px-5 shrink-0">
      {/* Logo */}
      {logo ? (
        <span className="relative w-4 h-4 rounded-full overflow-hidden shrink-0">
          <Image src={logo} alt={symbol} fill className="object-cover" />
        </span>
      ) : (
        <span className="w-4 h-4 rounded-full bg-amber-600 flex items-center justify-center
                         text-white text-[9px] font-bold shrink-0">⚡</span>
      )}

      {/* Symbol */}
      <span className="text-gray-300 text-xs font-semibold">{symbol}</span>

      {/* Price */}
      <span className="text-white text-xs font-mono font-bold">{fmtPrice(price)}</span>

      {/* Change */}
      <span className={`text-[11px] font-semibold ${up ? "text-green-400" : "text-red-400"}`}>
        {fmtChange(change)}
      </span>

      {/* Divider */}
      <span className="text-gray-700 ml-3">|</span>
    </span>
  );
}

export default function PriceTicker() {
  const { prices, lastUpdated, isLoading, error } = usePrices();

  const items = TOKEN_ORDER
    .map(sym => prices[sym])
    .filter(Boolean);

  // Duplicate for seamless scroll loop
  const doubled = [...items, ...items];

  return (
    <div className="w-full bg-[#0a0a0c] border-b border-[#1a1a1f] overflow-hidden relative"
      style={{ height: 32 }}>

      {/* Left fade */}
      <div className="absolute left-0 top-0 h-full w-16 z-10
                      bg-gradient-to-r from-[#0a0a0c] to-transparent pointer-events-none" />

      {/* Right fade */}
      <div className="absolute right-0 top-0 h-full w-16 z-10
                      bg-gradient-to-l from-[#0a0a0c] to-transparent pointer-events-none" />

      {/* Status dot far left */}
      <div className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5">
        <span className={`w-1.5 h-1.5 rounded-full ${
          error ? "bg-red-500" : isLoading ? "bg-yellow-500 animate-pulse" : "bg-green-400 animate-pulse"
        }`} />
        <span className="text-gray-600 text-[10px] font-medium uppercase tracking-wider">Live</span>
      </div>

      {/* Scrolling content */}
      {isLoading ? (
        <div className="flex items-center h-full pl-20">
          <span className="text-gray-600 text-xs animate-pulse">Fetching prices…</span>
        </div>
      ) : error ? (
        <div className="flex items-center h-full pl-20">
          <span className="text-red-500 text-xs">{error}</span>
        </div>
      ) : (
        <div className="flex items-center h-full pl-20"
          style={{
            animation: "ticker-scroll 28s linear infinite",
            whiteSpace: "nowrap",
          }}>
          {doubled.map((p, i) => (
            <TickerItem
              key={i}
              symbol={p.symbol}
              price={p.priceUsd}
              change={p.change24h}
              up={p.up}
            />
          ))}
        </div>
      )}

      {/* Last updated — far right */}
      {lastUpdated && !isLoading && (
        <div className="absolute right-20 top-1/2 -translate-y-1/2 z-20">
          <span className="text-gray-700 text-[10px]">
            {lastUpdated.toLocaleTimeString()}
          </span>
        </div>
      )}

      <style>{`
        @keyframes ticker-scroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
