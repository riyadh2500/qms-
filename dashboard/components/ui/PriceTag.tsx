"use client";
/**
 * PriceTag — inline real-time price badge for any token.
 * Usage: <PriceTag symbol="QMS" />
 *        <PriceTag symbol="WQMS" showChange />
 *        <PriceTag symbol="QMS" amount={5.3} /> ← shows USD value of 5.3 QMS
 */
import { usePrices, fmtPrice, fmtChange } from "@/lib/priceContext";

interface PriceTagProps {
  symbol:      string;
  amount?:     number;   // if given, shows amount * price
  showChange?: boolean;
  className?:  string;
  size?:       "sm" | "md" | "lg";
}

export default function PriceTag({
  symbol, amount, showChange = false, className = "", size = "md",
}: PriceTagProps) {
  const { prices, isLoading } = usePrices();
  const p = prices[symbol];

  const textSize = size === "sm" ? "text-[11px]" : size === "lg" ? "text-base" : "text-xs";

  if (isLoading) {
    return (
      <span className={`inline-block h-3.5 w-14 bg-white/10 rounded animate-pulse ${className}`} />
    );
  }

  if (!p || p.priceUsd === 0) {
    return <span className={`text-gray-600 ${textSize} ${className}`}>—</span>;
  }

  const displayPrice = amount != null ? p.priceUsd * amount : p.priceUsd;

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className={`font-mono font-bold ${textSize} text-white`}>
        {fmtPrice(displayPrice)}
      </span>
      {showChange && (
        <span className={`${textSize} font-semibold ${p.up ? "text-green-400" : "text-red-400"}`}>
          {fmtChange(p.change24h)}
        </span>
      )}
    </span>
  );
}
