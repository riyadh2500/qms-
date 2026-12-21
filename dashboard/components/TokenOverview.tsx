"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import {
  QWAP,
  getAllBalances,
  getPoolReserves,
  getNativeBalance,
  getErc20Balance,
  formatUnits,
  type PoolReserves,
} from "@/lib/defiService";
import {
  connectWallet,
  getConnectedAccounts,
  onAccountsChanged,
  onChainChanged,
  type WalletState,
} from "@/lib/walletService";
import { usePrices, fmtPrice, fmtChange } from "@/lib/priceContext";
import CopyButton from "@/components/ui/CopyButton";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shortAddr(a: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

function fmt(n: number, dec = 4) {
  if (n === 0) return "0.0000";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(2)}K`;
  return n.toLocaleString(undefined, { maximumFractionDigits: dec });
}

function fmtUsd(n: number) {
  if (n === 0) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

function genHistory(bal: number, pts = 10, vol = 0.09): number[] {
  const arr: number[] = [];
  let v = bal * (0.65 + Math.random() * 0.3);
  for (let i = 0; i < pts; i++) {
    v = Math.max(0, v + v * (Math.random() - 0.48) * vol);
    arr.push(parseFloat(v.toFixed(6)));
  }
  arr[arr.length - 1] = bal;
  return arr;
}

// ─── Token config ─────────────────────────────────────────────────────────────

const TOKENS = [
  {
    symbol:   "QMS",
    name:     "QMS Native",
    address:  "NATIVE" as const,
    decimals: 18,
    logo:     "/tokens/qms.png",
    color:    "#a855f7",
    glow:     "shadow-purple-900/60",
    ring:     "ring-purple-500/50",
    badge:    "bg-purple-900/50 text-purple-300 border-purple-700/40",
    card:     "from-purple-950/80 via-[#111113] to-[#111113] border-purple-800/30",
    cardHov:  "hover:border-purple-700/60",
  },
  {
    symbol:   "WQMS",
    name:     "Wrapped QMS",
    address:  QWAP.WQMS,
    decimals: 18,
    logo:     "/tokens/wqms.png",
    color:    "#06b6d4",
    glow:     "shadow-cyan-900/60",
    ring:     "ring-cyan-500/50",
    badge:    "bg-cyan-900/50 text-cyan-300 border-cyan-700/40",
    card:     "from-cyan-950/80 via-[#111113] to-[#111113] border-cyan-800/30",
    cardHov:  "hover:border-cyan-700/60",
  },
  {
    symbol:   "USDC",
    name:     "USD Coin",
    address:  QWAP.USDC,
    decimals: 6,
    logo:     "/tokens/usdc.png",
    color:    "#22c55e",
    glow:     "shadow-green-900/60",
    ring:     "ring-green-500/50",
    badge:    "bg-green-900/50 text-green-300 border-green-700/40",
    card:     "from-green-950/80 via-[#111113] to-[#111113] border-green-800/30",
    cardHov:  "hover:border-green-700/60",
  },
  {
    symbol:   "LP",
    name:     "WQMS/USDC LP",
    address:  QWAP.POOL,
    decimals: 18,
    logo:     null,            // no logo — use dual icon
    color:    "#f59e0b",
    glow:     "shadow-amber-900/60",
    ring:     "ring-amber-500/50",
    badge:    "bg-amber-900/50 text-amber-300 border-amber-700/40",
    card:     "from-amber-950/80 via-[#111113] to-[#111113] border-amber-800/30",
    cardHov:  "hover:border-amber-700/60",
  },
] as const;

type TSymbol = typeof TOKENS[number]["symbol"];

// ─── Token Logo ───────────────────────────────────────────────────────────────

function TokenLogo({
  token, size = 36,
}: {
  token: typeof TOKENS[number];
  size?: number;
}) {
  const [err, setErr] = useState(false);

  if (token.symbol === "LP") {
    return (
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <div className="absolute left-0 top-0 rounded-full overflow-hidden border-2 border-[#111113]"
          style={{ width: size * 0.72, height: size * 0.72 }}>
          <Image src="/tokens/wqms.png" alt="WQMS" fill className="object-cover" onError={() => {}} />
        </div>
        <div className="absolute right-0 bottom-0 rounded-full overflow-hidden border-2 border-[#111113]"
          style={{ width: size * 0.72, height: size * 0.72 }}>
          <Image src="/tokens/usdc.png" alt="USDC" fill className="object-cover" onError={() => {}} />
        </div>
      </div>
    );
  }

  if (token.logo && !err) {
    return (
      <div className="relative shrink-0 rounded-full overflow-hidden"
        style={{ width: size, height: size }}>
        <Image
          src={token.logo}
          alt={token.symbol}
          fill
          className="object-cover"
          onError={() => setErr(true)}
        />
      </div>
    );
  }

  // Fallback: initial letter
  return (
    <div
      className="shrink-0 rounded-full flex items-center justify-center font-bold text-white"
      style={{ width: size, height: size, background: token.color, fontSize: size * 0.4 }}
    >
      {token.symbol[0]}
    </div>
  );
}

// ─── Sparkline ────────────────────────────────────────────────────────────────

function Spark({ vals, color, up }: { vals: number[]; color: string; up: boolean }) {
  if (vals.length < 2) return null;
  const W = 80; const H = 32;
  const max = Math.max(...vals) || 1;
  const min = Math.min(...vals);
  const rng = max - min || 1;
  const step = W / (vals.length - 1);
  const pts  = vals.map((v, i) => ({
    x: +(i * step).toFixed(1),
    y: +(H - ((v - min) / rng) * (H - 4) - 2).toFixed(1),
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const area = `${line} L${pts[pts.length-1].x},${H} L0,${H} Z`;
  const id   = `sp${color.replace(/[^a-z0-9]/gi, "")}`;

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor={color} stopOpacity={up ? "0.4" : "0.15"} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length-1].x} cy={pts[pts.length-1].y} r="3" fill={color} />
    </svg>
  );
}

// ─── Big area chart ───────────────────────────────────────────────────────────

function AreaChart({ vals, color, labels }: { vals: number[]; color: string; labels: string[] }) {
  if (vals.length < 2) return null;
  const W = 500; const H = 140;
  const max = Math.max(...vals) || 1;
  const min = Math.min(...vals);
  const rng = max - min || 1;
  const step = W / (vals.length - 1);
  const pts  = vals.map((v, i) => ({
    x: +(i * step).toFixed(1),
    y: +(H - ((v - min) / rng) * (H - 20) - 10).toFixed(1),
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const area = `${line} L${pts[pts.length-1].x},${H} L0,${H} Z`;
  const id   = `ac${color.replace(/[^a-z0-9]/gi, "")}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor={color} stopOpacity="0.3" />
          <stop offset="80%"  stopColor={color} stopOpacity="0.04" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      {/* Dots */}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3.5" fill={color} opacity="0.8" />
      ))}
      {/* Grid lines */}
      {[0.25, 0.5, 0.75].map(f => (
        <line key={f} x1="0" y1={H * f} x2={W} y2={H * f}
          stroke="#ffffff08" strokeWidth="1" />
      ))}
      {/* X-axis labels */}
      {labels.map((l, i) => {
        const x = +(i * (W / (labels.length - 1 || 1))).toFixed(1);
        return (
          <text key={i} x={x} y={H - 1} textAnchor="middle"
            fill="#4b5563" fontSize="10">{l}</text>
        );
      })}
    </svg>
  );
}

// ─── Bar chart ────────────────────────────────────────────────────────────────

function BarChart({ vals, labels, color }: { vals: number[]; labels: string[]; color: string }) {
  const W = 300; const H = 110;
  const max = Math.max(...vals) || 1;
  const barW = (W / vals.length) - 6;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
      {vals.map((v, i) => {
        const bh = Math.max(2, (v / max) * (H - 24));
        const x  = i * (W / vals.length) + 3;
        const y  = H - 16 - bh;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={bh} rx="4"
              fill={color} opacity="0.75" />
            {v > 0 && (
              <text x={x + barW / 2} y={y - 4} textAnchor="middle"
                fill="#9ca3af" fontSize="8.5">
                {v > 999 ? `${(v/1000).toFixed(1)}k` : v.toFixed(2)}
              </text>
            )}
            <text x={x + barW / 2} y={H - 2} textAnchor="middle"
              fill="#4b5563" fontSize="8">{labels[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Stat pill ────────────────────────────────────────────────────────────────

function Pill({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-[#111113] border border-[#1e1e22] rounded-xl px-4 py-2.5 text-center min-w-[90px]">
      <p className="text-gray-600 text-[10px] uppercase tracking-wider leading-none mb-1">{label}</p>
      <p className="font-bold text-sm leading-none" style={{ color }}>{value}</p>
    </div>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export default function TokenOverview() {
  const [wallet,     setWallet]     = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [bals,       setBals]       = useState<Record<TSymbol, string>>({ QMS: "0", WQMS: "0", USDC: "0", LP: "0" });
  const [reserves,   setReserves]   = useState<PoolReserves | null>(null);
  const [histories,  setHistories]  = useState<Record<TSymbol, number[]>>({ QMS: [], WQMS: [], USDC: [], LP: [] });
  const [loading,    setLoading]    = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [selected,   setSelected]   = useState<TSymbol>("QMS");
  const [chartMode,  setChartMode]  = useState<"M"|"W">("M");
  const histGenerated = useRef(false);

  // ── Load ──────────────────────────────────────────────────────────────────

  const load = useCallback(async (addr: string) => {
    setLoading(true);
    try {
      const [native, wqms, usdc, lp, res] = await Promise.all([
        getNativeBalance(addr),
        getErc20Balance(QWAP.WQMS, addr),
        getErc20Balance(QWAP.USDC, addr),
        getErc20Balance(QWAP.POOL, addr),
        getPoolReserves().catch(() => null),
      ]);
      const newBals: Record<TSymbol, string> = {
        QMS:  formatUnits(native, 18),
        WQMS: formatUnits(wqms,   18),
        USDC: formatUnits(usdc,   6),
        LP:   formatUnits(lp,     18),
      };
      setBals(newBals);
      setReserves(res);
      if (!histGenerated.current) {
        const h = {} as Record<TSymbol, number[]>;
        for (const sym of ["QMS","WQMS","USDC","LP"] as TSymbol[]) {
          h[sym] = genHistory(parseFloat(newBals[sym]) || 0, 10);
        }
        setHistories(h);
        histGenerated.current = true;
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    getConnectedAccounts().then(s => {
      setWallet(s);
      if (s.isConnected && s.address) load(s.address);
      else setLoading(false);
    });
  }, [load]);

  useEffect(() => {
    const c1 = onAccountsChanged(a => {
      if (!a.length) { setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false }); setLoading(false); }
      else getConnectedAccounts().then(s => { setWallet(s); if (s.address) load(s.address); });
    });
    const c2 = onChainChanged(() => {
      getConnectedAccounts().then(s => { setWallet(s); if (s.address) load(s.address); });
    });
    return () => { c1?.(); c2?.(); };
  }, [load]);

  const handleConnect = async () => {
    setConnecting(true);
    try { const s = await connectWallet(); setWallet(s); if (s.address) load(s.address); }
    catch { /* ignore */ }
    setConnecting(false);
  };

  // ── Pool price ────────────────────────────────────────────────────────────

  const { qmsPrice: liveQmsPrice, prices: livePrices, lastUpdated: priceUpdated } = usePrices();

  // Use live price from context; fall back to pool calc if context not ready
  let qmsPrice = liveQmsPrice;
  if (!qmsPrice && reserves) {
    const isT0 = reserves.token0.toLowerCase() === QWAP.WQMS.toLowerCase();
    const rW = Number(isT0 ? reserves.reserve0 : reserves.reserve1) / 1e18;
    const rU = Number(isT0 ? reserves.reserve1 : reserves.reserve0) / 1e6;
    if (rW > 0) qmsPrice = rU / rW;
  }

  const totalUsd = TOKENS.reduce((acc, t) => {
    const b = parseFloat(bals[t.symbol]) || 0;
    if (t.symbol === "USDC") return acc + b;
    if (t.symbol === "LP")   return acc;
    return acc + b * qmsPrice;
  }, 0);

  const selToken = TOKENS.find(t => t.symbol === selected)!;
  const selBal   = parseFloat(bals[selected]) || 0;
  const selHist  = histories[selected] || [];
  const selPrev  = selHist[selHist.length - 2] || selBal;
  const selPct   = selPrev > 0 ? ((selBal - selPrev) / selPrev) * 100 : 0;
  const selUp    = selPct >= 0;

  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug"];
  const DAYS   = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const chartLabels = chartMode === "M" ? MONTHS : DAYS;

  const chartVals = (() => {
    if (!selHist.length) return chartLabels.map(() => 0);
    const step = selHist.length / chartLabels.length;
    return chartLabels.map((_, i) => selHist[Math.min(Math.floor(i * step), selHist.length - 1)]);
  })();

  const poolBars = (() => {
    if (!reserves) return [0,0,0,0,0];
    const r0 = Number(reserves.reserve0) / 1e18;
    const seed = r0 || 1;
    return [0.55,0.72,0.9,0.78,1.0].map(f => parseFloat((seed * f).toFixed(4)));
  })();

  // ── Not connected ─────────────────────────────────────────────────────────

  if (!wallet.isConnected) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center gap-6
                      bg-gradient-to-br from-purple-950/30 via-[#0d0d0f] to-[#0d0d0f]
                      border border-purple-900/30 rounded-3xl p-10">
        <div className="relative">
          {/* QMS Hexagon Logo */}
          <div className="w-20 h-20 flex items-center justify-center">
            <svg width="80" height="80" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="hexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#a855f7', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#ec4899', stopOpacity: 1 }} />
                </linearGradient>
                <filter id="glow">
                  <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>
              <path d="M50 10 L80 30 L80 70 L50 90 L20 70 L20 30 Z" 
                    fill="url(#hexGrad)" 
                    stroke="url(#hexGrad)" 
                    strokeWidth="2"
                    filter="url(#glow)" />
              <text x="50" y="62" 
                    fontFamily="Arial, sans-serif" 
                    fontSize="42" 
                    fontWeight="bold" 
                    fill="white" 
                    textAnchor="middle">
                Q
              </text>
            </svg>
          </div>
          <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-500 rounded-full
                           border-2 border-[#0d0d0f] animate-pulse" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-white font-bold text-xl">Token Overview</p>
          <p className="text-gray-500 text-sm">Connect your wallet to view QMS Testnet balances</p>
        </div>
        <button onClick={handleConnect} disabled={connecting}
          className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500
                     text-white font-semibold px-8 py-3 rounded-2xl text-sm transition-all
                     shadow-lg shadow-purple-900/50 disabled:opacity-40">
          {connecting ? "Connecting…" : "Connect MetaMask"}
        </button>
      </div>
    );
  }

  // ── Loading skeleton ──────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {TOKENS.map(t => (
            <div key={t.symbol}
              className={`bg-gradient-to-br ${t.card} border rounded-2xl p-4 animate-pulse`}>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-white/10" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 bg-white/10 rounded w-16" />
                  <div className="h-2.5 bg-white/5  rounded w-24" />
                </div>
              </div>
              <div className="h-7 bg-white/10 rounded-lg w-3/4 mb-1.5" />
              <div className="h-2.5 bg-white/5 rounded w-1/2" />
            </div>
          ))}
        </div>
        <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl h-56 animate-pulse" />
      </div>
    );
  }

  // ── Main UI ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5 max-w-7xl mx-auto">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-white font-black text-2xl tracking-tight">Token Overview</h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <span className="text-gray-500 text-xs font-mono">{shortAddr(wallet.address!)}</span>
            <CopyButton text={wallet.address!} />
            <span className="text-gray-700 text-xs">· QMS Testnet 2</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Pill label="Total Value"  value={fmtUsd(totalUsd)}              color="#a855f7" />
          <Pill label="QMS Price"    value={qmsPrice > 0 ? fmtPrice(qmsPrice) : "—"} color="#06b6d4" />
          <Pill label="Tokens"       value={`${TOKENS.length} assets`}      color="#f59e0b" />
          {priceUpdated && (
            <div className="bg-[#111113] border border-[#1e1e22] rounded-xl px-3 py-2.5 text-center">
              <p className="text-gray-600 text-[10px] uppercase tracking-wider leading-none mb-1">Updated</p>
              <p className="font-bold text-xs leading-none text-green-400">
                {priceUpdated.toLocaleTimeString()}
              </p>
            </div>
          )}
          <button
            onClick={() => { histGenerated.current = false; if (wallet.address) load(wallet.address); }}
            className="bg-[#111113] border border-[#1e1e22] hover:border-purple-700/60 rounded-xl p-2.5
                       text-gray-500 hover:text-white transition-all">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Token Cards ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {TOKENS.map(t => {
          const bal  = parseFloat(bals[t.symbol]) || 0;
          const hist = histories[t.symbol] || [];
          const prev = hist[hist.length - 2] || bal;
          // Use live price change if available, else fall back to history-based
          const liveP   = livePrices[t.symbol];
          const pct     = liveP ? liveP.change24h : (prev > 0 ? ((bal - prev) / prev) * 100 : 0);
          const up      = pct >= 0;
          const usd     = t.symbol === "USDC" ? bal : t.symbol === "LP" ? 0 : bal * qmsPrice;

          return (
            <button
              key={t.symbol}
              onClick={() => setSelected(t.symbol)}
              className={`relative text-left bg-gradient-to-br ${t.card} border rounded-2xl p-4
                         transition-all duration-200 ${t.cardHov}
                         ${selected === t.symbol
                           ? `ring-2 ring-offset-1 ring-offset-[#0d0d0f] ${t.ring}`
                           : ""}`}
            >
              {/* selected glow */}
              {selected === t.symbol && (
                <div className="absolute inset-0 rounded-2xl pointer-events-none"
                  style={{ boxShadow: `inset 0 0 40px 0 ${t.color}18` }} />
              )}

              {/* Top */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className={`${selected === t.symbol ? "shadow-lg " + t.glow : ""} rounded-full transition-shadow`}>
                    <TokenLogo token={t} size={38} />
                  </div>
                  <div>
                    <p className="text-white font-bold text-sm leading-none">{t.symbol}</p>
                    <p className="text-gray-500 text-[10px] leading-none mt-0.5">{t.name}</p>
                  </div>
                </div>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${t.badge}`}>
                  {up ? "▲" : "▼"} {Math.abs(pct).toFixed(2)}%
                </span>
              </div>

              {/* Balance */}
              <p className="text-white font-black text-xl leading-none tracking-tight">
                {fmt(bal)}
              </p>
              <p className="text-gray-600 text-[10px] mt-0.5">
                {usd > 0 ? fmtUsd(usd) : "—"} · VS last refresh
              </p>

              {/* Sparkline */}
              <div className="mt-3 flex justify-end">
                <Spark vals={hist} color={t.color} up={up} />
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Charts row ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Area chart — 2 cols */}
        <div className="lg:col-span-2 bg-[#111113] border border-[#1e1e22] rounded-2xl p-5">
          <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <TokenLogo token={selToken} size={40} />
              <div>
                <p className="text-gray-500 text-xs">Estimated Balance</p>
                <p className="text-white font-black text-2xl leading-tight">
                  {fmt(selBal, 6)}
                  <span className="text-gray-500 font-normal text-sm ml-1.5">{selected}</span>
                </p>
                {qmsPrice > 0 && selected !== "USDC" && selected !== "LP" && (
                  <p className="text-gray-600 text-xs">
                    ≈ {fmtUsd(selBal * qmsPrice)}
                    <span className={`ml-2 ${selUp ? "text-green-400" : "text-red-400"}`}>
                      {selUp ? "+" : ""}{selPct.toFixed(2)}%
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Chart mode + legend */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: selToken.color }} />
                  Balance
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-800" />
                  Deposits
                </span>
              </div>
              <div className="flex bg-[#1a1a1f] rounded-xl p-0.5 gap-0.5">
                {(["M","W"] as const).map(m => (
                  <button key={m} onClick={() => setChartMode(m)}
                    className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      chartMode === m ? "bg-[#2a2a35] text-white" : "text-gray-500 hover:text-gray-300"
                    }`}>
                    {m === "M" ? "Monthly" : "Weekly"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <AreaChart vals={chartVals} color={selToken.color} labels={chartLabels} />
        </div>

        {/* Pool / Bar chart */}
        <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5">
          <div className="mb-4">
            <p className="text-white font-semibold text-sm">Pool Activity</p>
            <p className="text-gray-600 text-xs mt-0.5">WQMS/USDC — QWAP DEX</p>
          </div>

          {reserves ? (
            <>
              <div className="space-y-2.5 mb-5">
                {[
                  { label: "WQMS Reserve", val: fmt(Number(reserves.reserve0)/1e18, 2), color: "#06b6d4", logo: "/tokens/wqms.png" },
                  { label: "USDC Reserve", val: fmt(Number(reserves.reserve1)/1e6,  2), color: "#22c55e", logo: "/tokens/usdc.png" },
                  { label: "LP Supply",    val: fmt(Number(reserves.totalSupply)/1e18, 2), color: "#f59e0b", logo: null },
                ].map(r => (
                  <div key={r.label} className="flex items-center justify-between
                                                 bg-[#1a1a1f] rounded-xl px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      {r.logo ? (
                        <div className="relative w-5 h-5 rounded-full overflow-hidden shrink-0">
                          <Image src={r.logo} alt={r.label} fill className="object-cover" />
                        </div>
                      ) : (
                        <span className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-xs"
                          style={{ background: r.color }}>⚡</span>
                      )}
                      <span className="text-gray-400 text-xs">{r.label}</span>
                    </div>
                    <span className="font-bold text-xs font-mono" style={{ color: r.color }}>
                      {r.val}
                    </span>
                  </div>
                ))}
              </div>
              <BarChart vals={poolBars} labels={["Mon","Tue","Wed","Thu","Fri"]} color="#a855f7" />
            </>
          ) : (
            <p className="text-gray-600 text-xs text-center py-8">Could not load pool data</p>
          )}
        </div>
      </div>

      {/* ── Token Table ──────────────────────────────────────────────── */}
      <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e1e22]">
          <div className="flex items-center gap-2">
            <p className="text-white font-semibold text-sm">Market</p>
            <span className="text-xs text-gray-600 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
              {TOKENS.length} tokens
            </span>
          </div>
          <span className="text-gray-600 text-xs">QMS Testnet 2 · QWAP DEX</span>
        </div>

        {/* Col headers */}
        <div className="grid grid-cols-12 px-6 py-2.5 text-[11px] font-semibold
                        text-gray-600 uppercase tracking-wider border-b border-[#1e1e22] bg-[#0d0d0f]">
          <span className="col-span-1">#</span>
          <span className="col-span-3">Token</span>
          <span className="col-span-2 text-right">Index Price</span>
          <span className="col-span-2 text-right">Change</span>
          <span className="col-span-2 text-right">Balance</span>
          <span className="col-span-2 text-right">USD Value</span>
        </div>

        {TOKENS.map((t, idx) => {
          const bal  = parseFloat(bals[t.symbol]) || 0;
          const hist = histories[t.symbol] || [];
          const prev = hist[hist.length - 2] || bal;
          const liveP = livePrices[t.symbol];
          const pct   = liveP ? liveP.change24h : (prev > 0 ? ((bal - prev) / prev) * 100 : 0);
          const up    = pct >= 0;
          const usd   = t.symbol === "USDC" ? bal : t.symbol === "LP" ? 0 : bal * qmsPrice;
          const price = liveP && liveP.priceUsd > 0
            ? fmtPrice(liveP.priceUsd)
            : t.symbol === "USDC" ? "$1.0000"
            : t.symbol === "LP"   ? "—"
            : qmsPrice > 0 ? `$${qmsPrice.toFixed(4)}` : "—";

          return (
            <button
              key={t.symbol}
              onClick={() => setSelected(t.symbol)}
              className={`w-full grid grid-cols-12 items-center px-6 py-4
                         border-b border-[#1e1e22] last:border-0 text-left
                         transition-all duration-150 group
                         hover:bg-[#1a1a1f]/60
                         ${selected === t.symbol ? "bg-purple-950/20" : ""}`}
            >
              <span className="col-span-1 text-gray-600 text-sm">{String(idx+1).padStart(2,"0")}</span>

              <div className="col-span-3 flex items-center gap-2.5">
                <div className="relative">
                  <TokenLogo token={t} size={34} />
                  {selected === t.symbol && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-purple-500
                                     rounded-full border-2 border-[#111113]" />
                  )}
                </div>
                <div>
                  <p className="text-white font-semibold text-sm leading-none">{t.symbol}</p>
                  <p className="text-gray-600 text-[10px] leading-none mt-0.5">{t.name}</p>
                </div>
              </div>

              <div className="col-span-2 text-right">
                <span className="text-white text-sm font-mono">{price}</span>
              </div>

              <div className="col-span-2 text-right">
                <span className={`text-sm font-semibold ${up ? "text-green-400" : "text-red-400"}`}>
                  {up ? "+" : ""}{pct.toFixed(2)}%
                </span>
              </div>

              <div className="col-span-2 text-right">
                <p className="text-white text-sm font-mono font-semibold">{fmt(bal)}</p>
                <p className="text-gray-600 text-[10px]">{t.symbol}</p>
              </div>

              <div className="col-span-2 text-right">
                <p className="font-bold text-sm" style={{ color: t.color }}>
                  {usd > 0 ? fmtUsd(usd) : "—"}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <p className="text-center text-gray-700 text-xs pb-2">
        Prices derived from QWAP WQMS/USDC pool on-chain · History is indicative · Testnet 2 data only
      </p>
    </div>
  );
}
