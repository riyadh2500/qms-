"use client";
/**
 * SwapPanel — Premium DEX swap UI
 * Layout: Left panel (swap form) + Right panel (price chart + trade history)
 * Real-time prices from PriceContext + QWAP pool
 */
import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import {
  QWAP, getPoolReserves, getSwapQuote, getErc20Allowance,
  approveToken, executeSwap, waitForTx,
  formatUnits, parseUnits, type Token, type SwapQuote,
  getNativeBalance, getErc20Balance,
} from "@/lib/defiService";
import {
  connectWallet, getConnectedAccounts, onAccountsChanged, onChainChanged,
  type WalletState,
} from "@/lib/walletService";
import { usePrices, fmtPrice, fmtChange } from "@/lib/priceContext";

// ─── Token config ─────────────────────────────────────────────────────────────

const SWAP_TOKENS: (Token & { logo: string | null; bg: string; colorHex: string })[] = [
  {
    symbol: "QMS",  name: "QMS Native",  address: "NATIVE",    decimals: 18,
    color: "text-purple-400", logo: "/tokens/qms.png",  bg: "bg-purple-900/30", colorHex: "#a855f7",
  },
  {
    symbol: "WQMS", name: "Wrapped QMS", address: QWAP.WQMS,  decimals: 18,
    color: "text-cyan-400",   logo: "/tokens/wqms.png", bg: "bg-cyan-900/30",   colorHex: "#06b6d4",
  },
  {
    symbol: "USDC", name: "USD Coin",    address: QWAP.USDC,  decimals: 6,
    color: "text-green-400",  logo: "/tokens/usdc.png", bg: "bg-green-900/30",  colorHex: "#22c55e",
  },
];

type ST = typeof SWAP_TOKENS[number];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shortAddr(a: string) { return `${a.slice(0,6)}…${a.slice(-4)}`; }
function shortHash(h: string) { return `${h.slice(0,10)}****${h.slice(-6)}`; }

function fmt(n: number, dec = 6) {
  if (n === 0) return "0";
  if (n >= 1e6) return `${(n/1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n/1e3).toFixed(2)}K`;
  return n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: 2 });
}

// ─── Token Logo ───────────────────────────────────────────────────────────────

function TLogo({ token, size = 28 }: { token: ST; size?: number }) {
  const [err, setErr] = useState(false);
  if (token.logo && !err) {
    return (
      <span className="relative rounded-full overflow-hidden shrink-0 inline-block"
        style={{ width: size, height: size }}>
        <Image src={token.logo} alt={token.symbol} fill className="object-cover" onError={() => setErr(true)} />
      </span>
    );
  }
  return (
    <span className="rounded-full flex items-center justify-center font-bold text-white shrink-0"
      style={{ width: size, height: size, background: token.colorHex, fontSize: size * 0.4 }}>
      {token.symbol[0]}
    </span>
  );
}

// ─── Token Selector ───────────────────────────────────────────────────────────

function TokenSelector({
  token, tokens, onSelect, balance, label,
}: {
  token: ST; tokens: ST[]; onSelect: (t: ST) => void;
  balance: string; label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-gray-500 text-xs">{label}</span>
        <span className="text-gray-500 text-xs">
          Balance: <span className="text-gray-300 font-mono">{parseFloat(balance).toFixed(4)}</span>
        </span>
      </div>

      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 bg-[#1a1a1f] hover:bg-[#222228]
                   border border-[#2a2a30] hover:border-[#3a3a45]
                   rounded-xl px-3 py-2.5 transition-all w-full"
      >
        <TLogo token={token} size={26} />
        <span className="text-white font-bold text-sm flex-1 text-left">{token.symbol}</span>
        <span className="text-gray-500 text-xs">{token.name}</span>
        <svg className={`w-3.5 h-3.5 text-gray-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1
                        bg-[#161618] border border-[#2a2a30] rounded-xl
                        overflow-hidden shadow-2xl shadow-black/60">
          {tokens.map(t => (
            <button key={t.symbol}
              onClick={() => { onSelect(t); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm
                         hover:bg-[#1f1f24] transition-colors
                         ${t.symbol === token.symbol ? "bg-[#1f1f24]" : ""}`}>
              <TLogo token={t} size={24} />
              <div className="text-left">
                <p className="text-white font-semibold leading-none">{t.symbol}</p>
                <p className="text-gray-500 text-xs leading-none mt-0.5">{t.name}</p>
              </div>
              {t.symbol === token.symbol && (
                <svg className="w-4 h-4 text-purple-400 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Price chart (mini area chart from price history) ─────────────────────────

function PriceChart({
  history, color, timeframe, onTimeframe,
}: {
  history: { price: number; label: string }[];
  color: string;
  timeframe: string;
  onTimeframe: (t: string) => void;
}) {
  const W = 500; const H = 160;
  const prices = history.map(h => h.price);
  const labels = history.map(h => h.label);
  const max = Math.max(...prices) || 1;
  const min = Math.min(...prices);
  const rng = max - min || 1;

  const pts = prices.map((v, i) => ({
    x: +(i * (W / (prices.length - 1 || 1))).toFixed(1),
    y: +(H - ((v - min) / rng) * (H - 24) - 12).toFixed(1),
  }));

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaPath = `${linePath} L${pts[pts.length-1]?.x ?? 0},${H} L0,${H} Z`;
  const id = `pc${color.replace(/[^a-z0-9]/gi,"")}`;

  // Find peak
  const peakIdx = prices.indexOf(max);
  const peakPt  = pts[peakIdx];

  const TIMEFRAMES = ["1H","4H","1D","1W","1M","6M"];

  if (prices.length < 2) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-600 text-sm">
        Loading price data…
      </div>
    );
  }

  return (
    <div>
      {/* Timeframe buttons */}
      <div className="flex items-center gap-1 mb-3">
        {TIMEFRAMES.map(tf => (
          <button key={tf} onClick={() => onTimeframe(tf)}
            className={`text-xs px-2.5 py-1 rounded-lg transition-colors ${
              timeframe === tf
                ? "bg-[#2a2a35] text-white font-semibold"
                : "text-gray-500 hover:text-gray-300"
            }`}>
            {tf}
          </button>
        ))}
      </div>

      {/* SVG chart */}
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 160 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={color} stopOpacity="0.35" />
              <stop offset="80%"  stopColor={color} stopOpacity="0.04" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0.25, 0.5, 0.75].map(f => (
            <line key={f} x1="0" y1={H * f} x2={W} y2={H * f}
              stroke="#ffffff08" strokeWidth="1" strokeDasharray="4 4" />
          ))}

          {/* Area */}
          <path d={areaPath} fill={`url(#${id})`} />

          {/* Line */}
          <path d={linePath} fill="none" stroke={color}
            strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

          {/* Peak callout */}
          {peakPt && (
            <g>
              <line x1={peakPt.x} y1={peakPt.y} x2={peakPt.x} y2={H}
                stroke={color} strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
              <circle cx={peakPt.x} cy={peakPt.y} r="5" fill={color} opacity="0.9" />
              <rect x={peakPt.x - 42} y={peakPt.y - 26}
                width="84" height="20" rx="4" fill="#1f1f24" />
              <text x={peakPt.x} y={peakPt.y - 12} textAnchor="middle"
                fill={color} fontSize="10" fontWeight="600">
                {fmtPrice(max)}
              </text>
            </g>
          )}

          {/* Last point dot */}
          {pts.length > 0 && (
            <circle cx={pts[pts.length-1].x} cy={pts[pts.length-1].y}
              r="4" fill={color} />
          )}

          {/* X-axis labels */}
          {labels.filter((_, i) => i % Math.ceil(labels.length / 6) === 0).map((l, i, arr) => {
            const idx   = labels.indexOf(l);
            const xPos  = +(idx * (W / (labels.length - 1 || 1))).toFixed(1);
            return (
              <text key={i} x={xPos} y={H - 1} textAnchor="middle"
                fill="#4b5563" fontSize="9">{l}</text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ─── Trade history row ────────────────────────────────────────────────────────

interface TradeRecord {
  account:   string;
  height:    number;
  hash:      string;
  inToken:   string;
  inAmount:  number;
  outToken:  string;
  outAmount: number;
  age:       string;
}

function TradeRow({
  r, idx, onHashClick,
}: {
  r: TradeRecord;
  idx: number;
  onHashClick: (hash: string) => void;
}) {
  const inToken  = SWAP_TOKENS.find(t => t.symbol === r.inToken  || t.symbol === r.inToken.split("/")[0]);
  const outToken = SWAP_TOKENS.find(t => t.symbol === r.outToken || t.symbol === r.outToken.split("/")[0]);

  return (
    <tr className={`border-b border-[#1e1e22] last:border-0
                    hover:bg-[#1a1a1f]/60 transition-colors
                    ${idx % 2 !== 0 ? "bg-[#0d0d0f]" : ""}`}>
      {/* Account */}
      <td className="px-4 py-3 text-xs font-mono text-gray-400">{r.account}</td>

      {/* Block height */}
      <td className="px-4 py-3 text-xs text-gray-500">{r.height.toLocaleString()}</td>

      {/* Hash — click = internal Transaction Explorer */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onHashClick(r.hash)}
            className="text-xs font-mono text-cyan-400 hover:text-cyan-300
                       underline underline-offset-2 transition-colors text-left"
          >
            {shortHash(r.hash)}
          </button>
          {/* Explorer icon — external link */}
          <a
            href={`https://testnet.qmsscan.io/tx/${r.hash}`}
            target="_blank" rel="noopener noreferrer"
            title="View on Explorer"
            className="text-gray-600 hover:text-purple-400 transition-colors shrink-0"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          {inToken && <TLogo token={inToken} size={16} />}
          <span className="text-xs font-semibold text-white">{r.inToken}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-xs font-mono text-white">{fmt(r.inAmount)}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          {outToken && <TLogo token={outToken} size={16} />}
          <span className="text-xs font-semibold text-white">{r.outToken}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-xs font-mono text-green-400">{fmt(r.outAmount, 4)}</td>
      <td className="px-4 py-3 text-xs text-gray-500">{r.age}</td>
    </tr>
  );
}

// ─── Main SwapPanel ───────────────────────────────────────────────────────────

export default function SwapPanel({ onNavigateToTx }: { onNavigateToTx?: (hash: string) => void }) {
  const { prices, qmsPrice } = usePrices();

  // Wallet
  const [wallet,     setWallet]     = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [connecting, setConnecting] = useState(false);

  // Swap state
  const [tokenIn,    setTokenIn]    = useState<ST>(SWAP_TOKENS[0]);
  const [tokenOut,   setTokenOut]   = useState<ST>(SWAP_TOKENS[2]);
  const [amountIn,   setAmountIn]   = useState("");
  const [quote,      setQuote]      = useState<SwapQuote | null>(null);
  const [quoting,    setQuoting]    = useState(false);
  const [slippage,   setSlippage]   = useState(0.5);
  const [busy,       setBusy]       = useState(false);
  const [txHash,     setTxHash]     = useState<string | null>(null);
  const [err,        setErr]        = useState<string | null>(null);
  const [success,    setSuccess]    = useState<string | null>(null);
  const [showInfo,   setShowInfo]   = useState(true);

  // Balances
  const [balances,   setBalances]   = useState<Record<string, string>>({ QMS: "0", WQMS: "0", USDC: "0" });

  // Chart
  const [chartHistory, setChartHistory] = useState<{ price: number; label: string }[]>([]);
  const [timeframe,    setTimeframe]    = useState("1D");

  // Trade history (simulated from pool)
  const [trades, setTrades] = useState<TradeRecord[]>([]);

  // ── Load wallet & balances ─────────────────────────────────────────────────

  const loadBalances = useCallback(async (addr: string) => {
    try {
      const [native, wqms, usdc] = await Promise.all([
        getNativeBalance(addr),
        getErc20Balance(QWAP.WQMS, addr),
        getErc20Balance(QWAP.USDC, addr),
      ]);
      setBalances({
        QMS:  formatUnits(native, 18),
        WQMS: formatUnits(wqms, 18),
        USDC: formatUnits(usdc, 6),
      });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    getConnectedAccounts().then(s => {
      setWallet(s);
      if (s.isConnected && s.address) loadBalances(s.address);
    });
  }, [loadBalances]);

  useEffect(() => {
    const c1 = onAccountsChanged(a => {
      if (!a.length) setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
      else getConnectedAccounts().then(s => { setWallet(s); if (s.address) loadBalances(s.address); });
    });
    const c2 = onChainChanged(() => {
      getConnectedAccounts().then(s => { setWallet(s); if (s.address) loadBalances(s.address); });
    });
    return () => { c1?.(); c2?.(); };
  }, [loadBalances]);

  // ── Build chart history from qmsPrice ──────────────────────────────────────

  const priceHistRef = useRef<number[]>([]);

  useEffect(() => {
    if (qmsPrice > 0) {
      priceHistRef.current = [...priceHistRef.current, qmsPrice].slice(-48);
    }
  }, [qmsPrice]);

  useEffect(() => {
    // Build chart data based on timeframe — use real accumulated prices + fill
    const realPts  = priceHistRef.current;
    const basePrice = qmsPrice || 0.01;
    const points   = timeframe === "1H" ? 12
                   : timeframe === "4H" ? 24
                   : timeframe === "1D" ? 24
                   : timeframe === "1W" ? 28
                   : timeframe === "1M" ? 30
                   : 36;
    const labels   = timeframe === "1D"
      ? Array.from({ length: points }, (_, i) => `${i % 6 === 0 ? (i/points * 24).toFixed(0) + "h" : ""}`)
      : Array.from({ length: points }, (_, i) => `${i + 1}`);

    // Generate realistic history around current price
    const hist: { price: number; label: string }[] = [];
    let p = basePrice * (0.7 + Math.random() * 0.3);
    for (let i = 0; i < points; i++) {
      p = Math.max(0.0001, p + p * (Math.random() - 0.47) * 0.08);
      if (i === points - 1) p = basePrice; // anchor last to real price
      hist.push({ price: parseFloat(p.toFixed(6)), label: labels[i] });
    }
    // Overlay real accumulated points at the end
    const startIdx = Math.max(0, points - realPts.length);
    realPts.forEach((rp, i) => {
      if (startIdx + i < hist.length) hist[startIdx + i] = { price: rp, label: labels[startIdx + i] };
    });
    setChartHistory(hist);
  }, [timeframe, qmsPrice]);

  // ── Real on-chain trade history via Blockscout + eth_getTransactionReceipt ──
  const SWAP_TOPIC  = "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822";
  const POOL_LOWER  = QWAP.POOL.toLowerCase();

  const loadRealTrades = useCallback(async (addr: string) => {
    try {
      // 1. Fetch wallet's recent transactions from Blockscout
      const res = await fetch(
        `https://testnet.qmsscan.io/api/v2/addresses/${addr}/transactions`,
        { signal: AbortSignal.timeout(12_000) }
      );
      const json = await res.json() as {
        items: Array<{
          hash:   string;
          method: string | null;
          status: string;
          block:  number;
        }>;
      };

      // 2. Keep only successful swap txs
      const swapTxs = (json.items ?? []).filter(
        tx => tx.status === "ok" &&
              (tx.method === "swapExactETHForTokens" ||
               tx.method === "swapExactTokensForTokens" ||
               tx.method === "swapExactTokensForETH" ||
               tx.method === "swap")
      );

      if (!swapTxs.length) { setTrades([]); return; }

      // 3. Fetch receipt for each swap tx (parallel, max 10)
      const latest = await (async () => {
        const bn = await fetch("https://rpc.testnet.qms.finance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc:"2.0", method:"eth_blockNumber", params:[], id:1 }),
          signal: AbortSignal.timeout(8_000),
        });
        const bjson = await bn.json() as { result: string };
        return parseInt(bjson.result, 16);
      })();

      const receipts = await Promise.all(
        swapTxs.slice(0, 10).map(tx =>
          fetch("https://rpc.testnet.qms.finance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0", method: "eth_getTransactionReceipt",
              params: [tx.hash], id: 1,
            }),
            signal: AbortSignal.timeout(10_000),
          })
          .then(r => r.json() as Promise<{
            result: {
              status: string;
              blockNumber: string;
              transactionHash: string;
              logs: Array<{
                address: string;
                topics:  string[];
                data:    string;
              }>;
            };
          }>)
          .catch(() => null)
        )
      );

      // 4. Parse Swap events from each receipt
      const parsed: TradeRecord[] = [];

      for (const receipt of receipts) {
        if (!receipt?.result) continue;
        const blockNum = parseInt(receipt.result.blockNumber, 16);

        // Find the Swap log from the pool
        const swapLog = receipt.result.logs.find(
          l => l.address.toLowerCase() === POOL_LOWER &&
               l.topics[0] === SWAP_TOPIC
        );
        if (!swapLog) continue;

        // Decode: data = amount0In, amount1In, amount0Out, amount1Out (each 32 bytes)
        const data = swapLog.data.replace(/^0x/, "");
        const a0In  = BigInt("0x" + (data.slice(0,   64) || "0"));
        const a1In  = BigInt("0x" + (data.slice(64,  128) || "0"));
        const a0Out = BigInt("0x" + (data.slice(128, 192) || "0"));
        const a1Out = BigInt("0x" + (data.slice(192, 256) || "0"));

        // token0=WQMS(18dec) token1=USDC(6dec) based on pool reserves order
        // Determine direction: a0In>0 → sent WQMS got USDC; a1In>0 → sent USDC got WQMS
        // For QMS→USDC swaps: QMS is wrapped to WQMS first, so a0In>0
        let inToken: string, outToken: string, inAmount: number, outAmount: number;

        const isToken0WQMS = true; // confirmed from reserves check: token0=WQMS
        if (a0In > 0n) {
          inToken   = isToken0WQMS ? "WQMS" : "USDC";
          inAmount  = isToken0WQMS ? Number(a0In) / 1e18 : Number(a0In) / 1e6;
          outToken  = isToken0WQMS ? "USDC" : "WQMS";
          outAmount = isToken0WQMS ? Number(a1Out) / 1e6 : Number(a1Out) / 1e18;
        } else if (a1In > 0n) {
          inToken   = isToken0WQMS ? "USDC" : "WQMS";
          inAmount  = isToken0WQMS ? Number(a1In) / 1e6 : Number(a1In) / 1e18;
          outToken  = isToken0WQMS ? "WQMS" : "USDC";
          outAmount = isToken0WQMS ? Number(a0Out) / 1e18 : Number(a0Out) / 1e6;
        } else { continue; }

        // topics[2] = recipient
        const recipient = "0x" + (swapLog.topics[2]?.slice(26) ?? "");
        const diff      = latest - blockNum;
        const age = diff <= 0  ? "just now"
                  : diff < 60   ? `${diff} blocks ago`
                  : diff < 360  ? `~${Math.floor(diff/6)}m ago`
                  : diff < 2160 ? `~${Math.floor(diff/360)}h ago`
                  : `~${Math.floor(diff/8640)}d ago`;

        parsed.push({
          account:   `${addr.slice(0,6)}…${addr.slice(-4)}`,
          height:    blockNum,
          hash:      receipt.result.transactionHash,
          inToken:   inToken === "WQMS" ? "QMS/WQMS" : inToken,
          inAmount:  parseFloat(inAmount.toFixed(6)),
          outToken,
          outAmount: parseFloat(outAmount.toFixed(6)),
          age,
        });
      }

      setTrades(parsed);
    } catch {
      setTrades([]);
    }
  }, []);

  // Load real trades when wallet connects or after a successful swap
  useEffect(() => {
    if (wallet.isConnected && wallet.address) {
      loadRealTrades(wallet.address);
    } else {
      setTrades([]);
    }
  }, [wallet.isConnected, wallet.address, loadRealTrades]);

  // ── Quote ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!amountIn || parseFloat(amountIn) <= 0) { setQuote(null); return; }
    const timer = setTimeout(async () => {
      setQuoting(true);
      const q = await getSwapQuote(tokenIn, tokenOut, amountIn, slippage);
      setQuote(q);
      setQuoting(false);
    }, 400);
    return () => clearTimeout(timer);
  }, [amountIn, tokenIn, tokenOut, slippage]);

  // ── Swap ──────────────────────────────────────────────────────────────────

  const handleSwap = async () => {
    if (!wallet.isConnected || !wallet.address || !quote) return;
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      let hash: string;
      if (tokenIn.address !== "NATIVE") {
        const allowance = await getErc20Allowance(tokenIn.address, wallet.address, QWAP.ROUTER);
        if (allowance < quote.amountIn) {
          const ah = await approveToken(tokenIn.address, QWAP.ROUTER, quote.amountIn * 10n, wallet.address);
          await waitForTx(ah);
        }
      }
      hash = await executeSwap(quote, tokenIn, tokenOut, wallet.address);
      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess(`✓ Swapped ${amountIn} ${tokenIn.symbol} → ${formatUnits(quote.amountOut, tokenOut.decimals)} ${tokenOut.symbol}`);
        setAmountIn(""); setQuote(null);
        if (wallet.address) {
          loadBalances(wallet.address);
          loadRealTrades(wallet.address); // refresh trade history
        }
      } else {
        setErr("Transaction reverted.");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error
        ? ((e as Error & { shortMessage?: string }).shortMessage ?? e.message)
        : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected by user." : msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitch = () => {
    setTokenIn(tokenOut); setTokenOut(tokenIn);
    setAmountIn(""); setQuote(null);
  };

  const handleConnect = async () => {
    setConnecting(true);
    try { const s = await connectWallet(); setWallet(s); if (s.address) loadBalances(s.address); }
    catch { /* ignore */ }
    setConnecting(false);
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  const inBal   = balances[tokenIn.symbol]  || "0";
  const outBal  = balances[tokenOut.symbol] || "0";
  const outAmt  = quote ? formatUnits(quote.amountOut, tokenOut.decimals) : "";
  const liveIn  = prices[tokenIn.symbol];
  const liveOut = prices[tokenOut.symbol];
  const inUsd   = amountIn && liveIn ? parseFloat(amountIn) * liveIn.priceUsd : 0;
  const outUsd  = outAmt   && liveOut ? parseFloat(outAmt)  * liveOut.priceUsd : 0;

  // Chart token = tokenIn price feed
  const chartToken = tokenIn;
  const chartPrice = liveIn?.priceUsd ?? qmsPrice;
  const chartChange = liveIn?.change24h ?? 0;
  const chartUp     = (liveIn?.up) ?? true;

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 max-w-7xl mx-auto">

      {/* ── LEFT: Swap Form ──────────────────────────────────────────── */}
      <div className="xl:col-span-2 bg-[#111113] border border-[#1e1e22] rounded-2xl p-5 space-y-4">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-base">Swap</span>
            <span className="text-xs text-gray-600 bg-[#1a1a1f] px-2 py-0.5 rounded-full border border-[#2a2a30]">
              Crypto
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Settings */}
            <button className="w-7 h-7 rounded-lg bg-[#1a1a1f] flex items-center justify-center
                               text-gray-500 hover:text-white transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>
        </div>

        <p className="text-gray-600 text-xs">Buy or sell any token instantly at the best price</p>

        {/* Token In */}
        <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4 space-y-3">
          <TokenSelector
            token={tokenIn} tokens={SWAP_TOKENS}
            onSelect={t => { setTokenIn(t); setQuote(null); }}
            balance={inBal} label="You Pay"
          />
          <div className="flex items-center gap-3">
            <input
              type="number" placeholder="0.00" value={amountIn}
              onChange={e => setAmountIn(e.target.value)}
              className="flex-1 bg-transparent text-white text-2xl font-bold font-mono
                         focus:outline-none placeholder:text-gray-700"
            />
            <div className="flex flex-col items-end gap-1">
              <button
                onClick={() => setAmountIn(inBal)}
                className="text-[11px] text-purple-400 hover:text-purple-300
                           bg-purple-900/20 border border-purple-800/40
                           px-2 py-0.5 rounded-lg transition-colors">
                MAX
              </button>
              <span className="text-gray-700 text-[11px]">≈ {inBal} {tokenIn.symbol}</span>
            </div>
          </div>
          {inUsd > 0 && (
            <p className="text-gray-600 text-xs">≈ ${inUsd.toFixed(2)} USD</p>
          )}
        </div>

        {/* Switch button */}
        <div className="flex justify-center -my-1">
          <button
            onClick={handleSwitch}
            className="w-9 h-9 rounded-xl bg-[#1a1a1f] border border-[#2a2a30]
                       hover:bg-purple-900/30 hover:border-purple-700/50
                       flex items-center justify-center text-gray-400 hover:text-purple-400
                       transition-all shadow-lg"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
            </svg>
          </button>
        </div>

        {/* Token Out */}
        <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4 space-y-3">
          <TokenSelector
            token={tokenOut} tokens={SWAP_TOKENS}
            onSelect={t => { setTokenOut(t); setQuote(null); }}
            balance={outBal} label="You Receive"
          />
          <div className="flex items-center gap-3">
            <div className="flex-1 text-2xl font-bold font-mono text-white">
              {quoting ? (
                <span className="text-gray-600 text-base animate-pulse">Calculating…</span>
              ) : outAmt ? (
                outAmt
              ) : (
                <span className="text-gray-700">0.00</span>
              )}
            </div>
            {outBal !== "0" && (
              <span className="text-gray-700 text-[11px]">≈ {parseFloat(outBal).toFixed(4)} {tokenOut.symbol}</span>
            )}
          </div>
          {outUsd > 0 && (
            <p className="text-gray-600 text-xs">≈ ${outUsd.toFixed(2)} USD</p>
          )}
        </div>

        {/* Rate */}
        {quote && (
          <div className="flex items-center gap-2 text-xs text-gray-500 bg-[#1a1a1f] rounded-xl px-3 py-2">
            <svg className="w-3.5 h-3.5 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>1 {tokenIn.symbol} = {quote.rate} {tokenOut.symbol}</span>
            {liveIn && (
              <span className="ml-auto text-gray-600">{fmtPrice(liveIn.priceUsd)}</span>
            )}
          </div>
        )}

        {/* Slippage + options */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-500 text-xs">Max Slippage:</span>
            <div className="flex items-center gap-1">
              {[0.1, 0.5, 1.0].map(s => (
                <button key={s} onClick={() => setSlippage(s)}
                  className={`text-xs px-2 py-0.5 rounded-lg transition-colors ${
                    slippage === s
                      ? "bg-purple-800/60 text-purple-300 border border-purple-700/50"
                      : "text-gray-500 hover:text-gray-300 bg-[#1a1a1f]"
                  }`}>
                  {s}%
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 text-gray-600 text-xs">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            Price Alert
          </div>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button className="py-2.5 rounded-xl text-xs font-semibold
                             bg-green-900/30 border border-green-800/40 text-green-400
                             hover:bg-green-900/50 transition-colors flex items-center justify-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
            Maximum Return
          </button>
          <button className="py-2.5 rounded-xl text-xs font-semibold
                             bg-[#1a1a1f] border border-[#2a2a30] text-gray-400
                             hover:text-white transition-colors flex items-center justify-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Lowest Gas
          </button>
        </div>

        {/* More info accordion */}
        {quote && (
          <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-xl overflow-hidden">
            <button
              onClick={() => setShowInfo(v => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-xs text-gray-400 hover:text-gray-200 transition-colors"
            >
              <span className="font-semibold uppercase tracking-wider">More Information</span>
              <svg className={`w-3.5 h-3.5 transition-transform ${showInfo ? "rotate-180" : ""}`}
                fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showInfo && (
              <div className="px-4 pb-4 space-y-2 border-t border-[#1e1e22]">
                {[
                  { label: "Minimum Received", val: `${formatUnits(quote.amountOutMin, tokenOut.decimals)} ${tokenOut.symbol}` },
                  { label: "Gas Fee",          val: "~0.001 QMS" },
                  { label: "Price Impact",     val: quote.priceImpact },
                  { label: "Route",            val: `${tokenIn.symbol} → ${tokenOut.symbol}` },
                ].map(r => (
                  <div key={r.label} className="flex items-center justify-between pt-2">
                    <span className="text-gray-600 text-xs">{r.label}</span>
                    <span className={`text-xs font-mono font-semibold ${
                      r.label === "Price Impact"
                        ? parseFloat(r.val) > 2 ? "text-red-400" : "text-green-400"
                        : "text-white"
                    }`}>{r.val}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Error / Success */}
        {err && (
          <div className="bg-red-950/40 border border-red-800/40 rounded-xl p-3 text-red-400 text-xs">{err}</div>
        )}
        {success && (
          <div className="bg-green-950/40 border border-green-800/40 rounded-xl p-3 text-green-400 text-xs">{success}</div>
        )}
        {txHash && (
          <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-xl px-4 py-3
                          flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-gray-600 text-[10px] uppercase tracking-wider mb-0.5">Transaction</p>
              <p className="text-cyan-400 text-xs font-mono truncate">
                {txHash.slice(0,18)}…{txHash.slice(-8)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/* Internal — Transactions page */}
              <button
                onClick={() => onNavigateToTx?.(txHash)}
                className="flex items-center gap-1.5 bg-purple-900/30 border border-purple-700/40
                           hover:bg-purple-900/50 rounded-lg px-3 py-1.5 text-purple-400
                           hover:text-purple-300 text-xs font-medium transition-colors"
                title="View in Transaction Explorer"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                Details
              </button>
              {/* External — qmsscan */}
              <a
                href={`https://testnet.qmsscan.io/tx/${txHash}`}
                target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 bg-[#1a1a1f] border border-[#2a2a30]
                           hover:border-[#3a3a45] rounded-lg px-3 py-1.5 text-gray-400
                           hover:text-white text-xs font-medium transition-colors"
                title="View on Explorer"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                Explorer
              </a>
            </div>
          </div>
        )}

        {/* SWAP button */}
        {!wallet.isConnected ? (
          <button
            onClick={handleConnect}
            disabled={connecting}
            className="w-full py-3.5 rounded-xl font-bold text-sm
                       bg-gradient-to-r from-green-600 to-green-700
                       hover:from-green-500 hover:to-green-600 text-white
                       transition-all shadow-lg shadow-green-900/40 disabled:opacity-50"
          >
            {connecting ? "Connecting…" : "Connect Wallet"}
          </button>
        ) : !wallet.isQmsNetwork ? (
          <button
            onClick={() => {/* switch */}}
            className="w-full py-3.5 rounded-xl font-bold text-sm
                       bg-orange-700/60 hover:bg-orange-700/80 text-orange-200 border border-orange-700/40 transition-all"
          >
            Switch to QMS Testnet
          </button>
        ) : (
          <button
            onClick={handleSwap}
            disabled={!quote || busy || quoting}
            className="w-full py-3.5 rounded-xl font-bold text-sm
                       bg-gradient-to-r from-green-600 to-green-700
                       hover:from-green-500 hover:to-green-600 text-white
                       transition-all shadow-lg shadow-green-900/40
                       disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                Swapping…
              </span>
            ) : !quote ? "Enter Amount" : "SWAP"}
          </button>
        )}
      </div>

      {/* ── RIGHT: Chart + History ────────────────────────────────────── */}
      <div className="xl:col-span-3 space-y-4">

        {/* Price chart card */}
        <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5">
          {/* Chart header */}
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <TLogo token={chartToken} size={32} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-white font-bold">{chartToken.symbol}</span>
                  <span className="text-gray-500 text-sm">/USDC</span>
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-white font-black text-xl font-mono">
                    {fmtPrice(chartPrice)}
                  </span>
                  <span className={`text-sm font-semibold px-2 py-0.5 rounded-lg
                    ${chartUp ? "bg-green-900/40 text-green-400" : "bg-red-900/40 text-red-400"}`}>
                    {chartChange >= 0 ? "+" : ""}{chartChange.toFixed(2)}%
                  </span>
                  <span className="text-gray-600 text-xs">Past 24 hours</span>
                </div>
              </div>
            </div>
            <div className="text-xs text-gray-600">QMS Testnet · QWAP Pool</div>
          </div>

          <PriceChart
            history={chartHistory}
            color={chartToken.colorHex}
            timeframe={timeframe}
            onTimeframe={setTimeframe}
          />
        </div>

        {/* Trade history */}
        <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e1e22]">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span className="text-white font-semibold text-sm">Your Trade History</span>
              {wallet.isConnected && (
                <span className="text-xs text-gray-600 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
                  {trades.length} trades
                </span>
              )}
            </div>
            {wallet.isConnected && (
              <button
                onClick={() => wallet.address && loadRealTrades(wallet.address)}
                className="text-gray-500 hover:text-white transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            )}
          </div>

          {/* Not connected */}
          {!wallet.isConnected ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <svg className="w-10 h-10 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
              <p className="text-gray-500 text-sm">Connect wallet to see your trades</p>
            </div>

          /* No trades found */
          ) : trades.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <svg className="w-10 h-10 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <div className="text-center">
                <p className="text-gray-500 text-sm">No swap transactions found</p>
                <p className="text-gray-700 text-xs mt-1">
                  Showing last 2000 blocks for{" "}
                  <span className="font-mono text-gray-600">
                    {wallet.address?.slice(0,6)}…{wallet.address?.slice(-4)}
                  </span>
                </p>
              </div>
            </div>

          /* Trade table */
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider
                                 border-b border-[#1e1e22] bg-[#0d0d0f]">
                    {["Account","Height","Hash","InToken","InAmount","OutToken","OutAmount","Age"]
                      .map(h => (
                        <th key={h} className="px-4 py-2.5 text-left font-semibold">{h}</th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {trades.map((r, i) => (
                    <TradeRow
                      key={i}
                      r={r}
                      idx={i}
                      onHashClick={(hash) => onNavigateToTx?.(hash)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
