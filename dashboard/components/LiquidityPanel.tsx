"use client";
/**
 * LiquidityPanel — Premium DeFi Liquidity Pools UI
 * Inspired by Balancer-style pool table
 */
import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  QWAP, getPoolReserves, getLiquidityPosition,
  getErc20Balance, getErc20Allowance,
  approveToken, addLiquidity, removeLiquidity,
  waitForTx, formatUnits, parseUnits,
  type PoolReserves, type LiquidityPosition,
} from "@/lib/defiService";
import {
  connectWallet, getConnectedAccounts, onAccountsChanged, onChainChanged,
  type WalletState,
} from "@/lib/walletService";
import { usePrices, fmtPrice } from "@/lib/priceContext";
import CopyButton from "@/components/ui/CopyButton";

// ─── Reusable tx hash bar ────────────────────────────────────────────────────

function TxHashBar({ hash, onDetails }: { hash: string; onDetails?: (h: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-[#0d0d0f]
                    border border-[#1e1e22] rounded-xl px-3 py-2.5">
      <p className="text-cyan-400 text-xs font-mono truncate flex-1">
        {hash.slice(0,16)}…{hash.slice(-8)}
      </p>
      <div className="flex items-center gap-1.5 shrink-0">
        {onDetails && (
          <button onClick={() => onDetails(hash)}
            className="flex items-center gap-1 bg-purple-900/30 border border-purple-700/40
                       hover:bg-purple-900/50 rounded-lg px-2.5 py-1 text-purple-400
                       hover:text-purple-300 text-xs font-medium transition-colors">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            Details
          </button>
        )}
        <a href={`https://testnet.qmsscan.io/tx/${hash}`}
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 bg-[#1a1a1f] border border-[#2a2a30]
                     hover:border-[#3a3a45] rounded-lg px-2.5 py-1 text-gray-500
                     hover:text-white text-xs font-medium transition-colors">
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          Explorer
        </a>
      </div>
    </div>
  );
}

// ─── Pool config ──────────────────────────────────────────────────────────────

const POOLS = [
  {
    id:        "wqms-usdc",
    name:      "WQMS / USDC",
    tokens:    ["WQMS", "USDC"],
    logos:     ["/tokens/wqms.png", "/tokens/usdc.png"],
    colors:    ["#06b6d4", "#22c55e"],
    address:   QWAP.POOL,
    fee:       "0.30%",
    protocol:  "QWAP",
  },
];

type Pool = typeof POOLS[number];

function shortAddr(a: string) { return `${a.slice(0,8)}…${a.slice(-6)}`; }

function fmt(n: number, dec = 2) {
  if (n === 0) return "0";
  if (n >= 1e6) return `$${(n/1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n/1e3).toFixed(2)}K`;
  return `$${n.toFixed(dec)}`;
}

function fmtToken(n: number, dec = 4) {
  if (n === 0) return "0";
  return n.toLocaleString(undefined, { maximumFractionDigits: dec });
}

// ─── Token Logo pair ──────────────────────────────────────────────────────────

function PoolLogos({ logos, colors, size = 32 }: {
  logos: string[]; colors: string[]; size?: number;
}) {
  return (
    <div className="relative shrink-0" style={{ width: size * 1.6, height: size }}>
      {logos.map((logo, i) => (
        <div key={i}
          className="absolute rounded-full overflow-hidden border-2 border-[#111113]"
          style={{
            width: size, height: size,
            left: i * (size * 0.55),
            zIndex: logos.length - i,
          }}>
          <Image src={logo} alt={`token-${i}`} fill className="object-cover"
            onError={() => {}} />
        </div>
      ))}
    </div>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: {
  label: string; value: string; sub?: string; color: string;
}) {
  return (
    <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4">
      <p className="text-gray-600 text-xs uppercase tracking-wider mb-1">{label}</p>
      <p className="font-black text-xl" style={{ color }}>{value}</p>
      {sub && <p className="text-gray-600 text-xs mt-0.5">{sub}</p>}
    </div>
  );
}

// ─── Add Liquidity modal ──────────────────────────────────────────────────────

function AddLiquidityPanel({
  wallet, reserves, onSuccess, onNavigateToTx,
}: {
  wallet: WalletState;
  reserves: PoolReserves | null;
  onSuccess: () => void;
  onNavigateToTx?: (hash: string) => void;
}) {
  const [wqmsAmt,  setWqmsAmt]  = useState("");
  const [usdcAmt,  setUsdcAmt]  = useState("");
  const [slippage, setSlippage] = useState(0.5);
  const [busy,     setBusy]     = useState(false);
  const [err,      setErr]      = useState<string | null>(null);
  const [ok,       setOk]       = useState<string | null>(null);
  const [txHash,   setTxHash]   = useState<string | null>(null);

  const [wqmsBal, setWqmsBal] = useState("0");
  const [usdcBal, setUsdcBal] = useState("0");

  useEffect(() => {
    if (!wallet.address) return;
    Promise.all([
      getErc20Balance(QWAP.WQMS, wallet.address),
      getErc20Balance(QWAP.USDC, wallet.address),
    ]).then(([w, u]) => {
      setWqmsBal(formatUnits(w, 18));
      setUsdcBal(formatUnits(u, 6));
    });
  }, [wallet.address]);

  // Auto-calculate USDC from WQMS using pool ratio
  useEffect(() => {
    if (!wqmsAmt || !reserves) return;
    try {
      const isT0  = reserves.token0.toLowerCase() === QWAP.WQMS.toLowerCase();
      const resW  = isT0 ? reserves.reserve0 : reserves.reserve1;
      const resU  = isT0 ? reserves.reserve1 : reserves.reserve0;
      if (resW === 0n) return;
      const wIn   = parseUnits(wqmsAmt, 18);
      const uCalc = (wIn * resU) / resW;
      setUsdcAmt(formatUnits(uCalc, 6));
    } catch { /* ignore */ }
  }, [wqmsAmt, reserves]);

  const handleAdd = async () => {
    if (!wallet.address || !wqmsAmt || !usdcAmt) return;
    setErr(null); setOk(null); setTxHash(null); setBusy(true);
    try {
      const wBig = parseUnits(wqmsAmt, 18);
      const uBig = parseUnits(usdcAmt, 6);
      const mul  = BigInt(Math.floor((1 - slippage / 100) * 10000));
      const wMin = (wBig * mul) / 10000n;
      const uMin = (uBig * mul) / 10000n;

      // Approve both tokens
      const [wAllow, uAllow] = await Promise.all([
        getErc20Allowance(QWAP.WQMS, wallet.address, QWAP.ROUTER),
        getErc20Allowance(QWAP.USDC, wallet.address, QWAP.ROUTER),
      ]);
      if (wAllow < wBig) {
        const h = await approveToken(QWAP.WQMS, QWAP.ROUTER, wBig * 10n, wallet.address);
        await waitForTx(h);
      }
      if (uAllow < uBig) {
        const h = await approveToken(QWAP.USDC, QWAP.ROUTER, uBig * 10n, wallet.address);
        await waitForTx(h);
      }

      const hash = await addLiquidity(wBig, uBig, wMin, uMin, wallet.address);
      setTxHash(hash);
      const success = await waitForTx(hash);
      if (success) {
        setOk("Liquidity added successfully!");
        setWqmsAmt(""); setUsdcAmt("");
        onSuccess();
      } else { setErr("Transaction reverted."); }
    } catch (e: unknown) {
      const msg = e instanceof Error
        ? ((e as Error & { shortMessage?: string }).shortMessage ?? e.message)
        : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected." : msg);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      {/* WQMS input */}
      <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="relative w-6 h-6 rounded-full overflow-hidden shrink-0">
              <Image src="/tokens/wqms.png" alt="WQMS" fill className="object-cover" />
            </span>
            <span className="text-cyan-400 font-bold text-sm">WQMS</span>
          </div>
          <span className="text-gray-600 text-xs">
            Bal: <span className="text-gray-400">{parseFloat(wqmsBal).toFixed(4)}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input value={wqmsAmt} onChange={e => setWqmsAmt(e.target.value)}
            type="number" placeholder="0.0"
            className="flex-1 bg-transparent text-white text-xl font-bold font-mono focus:outline-none" />
          <button onClick={() => setWqmsAmt(wqmsBal)}
            className="text-xs text-purple-400 bg-purple-900/20 border border-purple-800/40 px-2 py-1 rounded-lg">
            MAX
          </button>
        </div>
      </div>

      {/* Plus icon */}
      <div className="flex justify-center">
        <div className="w-8 h-8 rounded-xl bg-[#1a1a1f] border border-[#2a2a30] flex items-center justify-center text-gray-500 font-bold">
          +
        </div>
      </div>

      {/* USDC input */}
      <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="relative w-6 h-6 rounded-full overflow-hidden shrink-0">
              <Image src="/tokens/usdc.png" alt="USDC" fill className="object-cover" />
            </span>
            <span className="text-green-400 font-bold text-sm">USDC</span>
          </div>
          <span className="text-gray-600 text-xs">
            Bal: <span className="text-gray-400">{parseFloat(usdcBal).toFixed(4)}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input value={usdcAmt} onChange={e => setUsdcAmt(e.target.value)}
            type="number" placeholder="0.0"
            className="flex-1 bg-transparent text-white text-xl font-bold font-mono focus:outline-none" />
          <button onClick={() => setUsdcBal(usdcBal)}
            className="text-xs text-purple-400 bg-purple-900/20 border border-purple-800/40 px-2 py-1 rounded-lg">
            MAX
          </button>
        </div>
        <p className="text-gray-600 text-xs mt-1">Auto-calculated from pool ratio</p>
      </div>

      {/* Slippage */}
      <div className="flex items-center gap-2">
        <span className="text-gray-500 text-xs">Slippage:</span>
        {[0.1, 0.5, 1.0].map(s => (
          <button key={s} onClick={() => setSlippage(s)}
            className={`text-xs px-2.5 py-1 rounded-lg transition-colors ${
              slippage === s ? "bg-purple-700 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"
            }`}>{s}%</button>
        ))}
      </div>

      {/* Confirm button */}
      <button onClick={handleAdd} disabled={!wqmsAmt || !usdcAmt || busy || !wallet.isConnected}
        className="w-full py-3 rounded-xl font-bold text-sm
                   bg-gradient-to-r from-cyan-700 to-cyan-800
                   hover:from-cyan-600 hover:to-cyan-700 text-white
                   transition-all disabled:opacity-40">
        {busy ? "Adding…" : "Add Liquidity"}
      </button>

      {txHash && <TxHashBar hash={txHash} onDetails={onNavigateToTx} />}
      {err && <div className="bg-red-950/40 border border-red-800/40 rounded-xl p-3 text-red-400 text-xs">{err}</div>}
      {ok  && <div className="bg-green-950/40 border border-green-800/40 rounded-xl p-3 text-green-400 text-xs">{ok}</div>}
    </div>
  );
}

// ─── Remove Liquidity panel ───────────────────────────────────────────────────

function RemoveLiquidityPanel({
  wallet, position, onSuccess, onNavigateToTx,
}: {
  wallet: WalletState;
  position: LiquidityPosition | null;
  onSuccess: () => void;
  onNavigateToTx?: (hash: string) => void;
}) {
  const [pct,     setPct]     = useState("100");
  const [slippage,setSlippage]= useState(0.5);
  const [busy,    setBusy]    = useState(false);
  const [err,     setErr]     = useState<string | null>(null);
  const [ok,      setOk]      = useState<string | null>(null);
  const [txHash,  setTxHash]  = useState<string | null>(null);

  const handleRemove = async () => {
    if (!wallet.address || !position || position.lpBalance === 0n) return;
    setErr(null); setOk(null); setTxHash(null); setBusy(true);
    try {
      const p    = BigInt(Math.floor(parseFloat(pct)));
      const lpAmt = (position.lpBalance * p) / 100n;
      const mul  = BigInt(Math.floor((1 - slippage / 100) * 10000));
      const wMin = (parseUnits(position.token0Amount, 18) * p * mul) / (10000n * 100n);
      const uMin = (parseUnits(position.token1Amount, 6)  * p * mul) / (10000n * 100n);

      // Approve LP
      const lpAllow = await getErc20Allowance(QWAP.POOL, wallet.address, QWAP.ROUTER);
      if (lpAllow < lpAmt) {
        const h = await approveToken(QWAP.POOL, QWAP.ROUTER, lpAmt * 10n, wallet.address);
        await waitForTx(h);
      }

      const hash = await removeLiquidity(lpAmt, wMin, uMin, wallet.address);
      setTxHash(hash);
      const success = await waitForTx(hash);
      if (success) {
        setOk("Liquidity removed!");
        onSuccess();
      } else { setErr("Transaction reverted."); }
    } catch (e: unknown) {
      const msg = e instanceof Error
        ? ((e as Error & { shortMessage?: string }).shortMessage ?? e.message)
        : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected." : msg);
    } finally { setBusy(false); }
  };

  if (!position || position.lpBalance === 0n) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-3">
        <svg className="w-10 h-10 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p className="text-gray-500 text-sm">No liquidity position found</p>
        <p className="text-gray-700 text-xs">Add liquidity first to see your position here</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Position summary */}
      <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4 space-y-2.5">
        <p className="text-gray-500 text-xs uppercase tracking-wider">Your Position</p>
        {[
          { label: "LP Tokens",  val: parseFloat(position.lpFormatted).toFixed(6), color: "#f59e0b" },
          { label: "Pool Share", val: position.share,                               color: "#a855f7" },
          { label: "WQMS Value", val: `${parseFloat(position.token0Amount).toFixed(4)} WQMS`, color: "#06b6d4" },
          { label: "USDC Value", val: `${parseFloat(position.token1Amount).toFixed(4)} USDC`, color: "#22c55e" },
        ].map(r => (
          <div key={r.label} className="flex items-center justify-between">
            <span className="text-gray-500 text-xs">{r.label}</span>
            <span className="text-xs font-bold font-mono" style={{ color: r.color }}>{r.val}</span>
          </div>
        ))}
      </div>

      {/* Percentage selector */}
      <div>
        <p className="text-gray-500 text-xs mb-2">Remove percentage</p>
        <div className="grid grid-cols-4 gap-2 mb-3">
          {["25","50","75","100"].map(p => (
            <button key={p} onClick={() => setPct(p)}
              className={`py-2 rounded-xl text-sm font-semibold transition-colors ${
                pct === p ? "bg-purple-700 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"
              }`}>{p}%</button>
          ))}
        </div>
        <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-xl px-4 py-3 text-center">
          <span className="text-white font-black text-2xl">{pct}%</span>
        </div>
      </div>

      {/* Slippage */}
      <div className="flex items-center gap-2">
        <span className="text-gray-500 text-xs">Slippage:</span>
        {[0.1,0.5,1.0].map(s => (
          <button key={s} onClick={() => setSlippage(s)}
            className={`text-xs px-2.5 py-1 rounded-lg ${slippage===s?"bg-purple-700 text-white":"bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
            {s}%
          </button>
        ))}
      </div>

      <button onClick={handleRemove} disabled={busy}
        className="w-full py-3 rounded-xl font-bold text-sm
                   bg-gradient-to-r from-red-800 to-red-900
                   hover:from-red-700 hover:to-red-800 text-white
                   transition-all disabled:opacity-40">
        {busy ? "Removing…" : `Remove ${pct}% Liquidity`}
      </button>

      {txHash && <TxHashBar hash={txHash} onDetails={onNavigateToTx} />}
      {err && <div className="bg-red-950/40 border border-red-800/40 rounded-xl p-3 text-red-400 text-xs">{err}</div>}
      {ok  && <div className="bg-green-950/40 border border-green-800/40 rounded-xl p-3 text-green-400 text-xs">{ok}</div>}
    </div>
  );
}

// ─── Main LiquidityPanel ──────────────────────────────────────────────────────

export default function LiquidityPanel({ onNavigateToTx }: { onNavigateToTx?: (hash: string) => void }) {
  const { qmsPrice } = usePrices();
  const [wallet,    setWallet]    = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [reserves,  setReserves]  = useState<PoolReserves | null>(null);
  const [position,  setPosition]  = useState<LiquidityPosition | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [connecting,setConnecting]= useState(false);
  const [selected,  setSelected]  = useState<Pool>(POOLS[0]);
  const [mode,      setMode]      = useState<"add" | "remove">("add");

  const loadPool = useCallback(async (addr?: string) => {
    setLoading(true);
    try {
      const [res, pos] = await Promise.all([
        getPoolReserves(),
        addr ? getLiquidityPosition(addr) : Promise.resolve(null),
      ]);
      setReserves(res);
      setPosition(pos);
    } catch (e) {
      console.error("loadPool error:", e);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    getConnectedAccounts().then(s => {
      setWallet(s);
      loadPool(s.address ?? undefined);
    });
  }, [loadPool]);

  useEffect(() => {
    const c1 = onAccountsChanged(a => {
      if (!a.length) { setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false }); loadPool(); }
      else getConnectedAccounts().then(s => { setWallet(s); loadPool(s.address ?? undefined); });
    });
    const c2 = onChainChanged(() => {
      getConnectedAccounts().then(s => { setWallet(s); loadPool(s.address ?? undefined); });
    });
    return () => { c1?.(); c2?.(); };
  }, [loadPool]);

  const handleConnect = async () => {
    setConnecting(true);
    try { const s = await connectWallet(); setWallet(s); loadPool(s.address ?? undefined); }
    catch { /* ignore */ }
    setConnecting(false);
  };

  // Pool TVL — use proper BigInt to float conversion
  const isWqmsToken0 = reserves
    ? reserves.token0.toLowerCase() === QWAP.WQMS.toLowerCase()
    : true;

  const resWqms  = reserves
    ? Number(isWqmsToken0 ? reserves.reserve0 : reserves.reserve1) / 1e18
    : 0;
  const resUsdc  = reserves
    ? Number(isWqmsToken0 ? reserves.reserve1 : reserves.reserve0) / 1e6
    : 0;
  const tvl      = resWqms * (qmsPrice || 0) + resUsdc;
  const lpSupply = reserves ? Number(reserves.totalSupply) / 1e18 : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-6">

      {/* ── Page Header ───────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0f0a1e] via-[#111113] to-[#111113]
                      border border-[#1e1e22] rounded-3xl p-8">
        {/* Background decoration */}
        <div className="absolute inset-0 opacity-20 pointer-events-none">
          <div className="absolute top-4 right-16 w-48 h-48 rounded-full bg-cyan-600 blur-3xl" />
          <div className="absolute bottom-2 right-4 w-32 h-32 rounded-full bg-purple-700 blur-2xl" />
        </div>
        <div className="relative z-10 max-w-lg">
          <h1 className="text-white font-black text-3xl mb-2">DeFi Liquidity Pools</h1>
          <p className="text-gray-400 text-sm">Built on QWAP protocol · QMS Testnet 2</p>
        </div>
      </div>

      {/* ── Stats row ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total Value Locked"
          value={tvl > 0 ? fmt(tvl) : resUsdc > 0 ? fmt(resUsdc) : "—"}
          sub="WQMS/USDC pool" color="#a855f7" />
        <StatCard label="WQMS Reserve"
          value={resWqms > 0 ? fmtToken(resWqms) : "—"}
          sub="Wrapped QMS" color="#06b6d4" />
        <StatCard label="USDC Reserve"
          value={resUsdc > 0 ? fmtToken(resUsdc) : "—"}
          sub="USD Coin" color="#22c55e" />
        <StatCard label="LP Token Supply"
          value={lpSupply > 0 ? fmtToken(lpSupply) : "—"}
          sub="Total LP tokens" color="#f59e0b" />
      </div>

      {/* ── Pool Table ────────────────────────────────────────────── */}
      <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e1e22]">
          <div className="flex items-center gap-3">
            <p className="text-white font-semibold">QMS Testnet Pools</p>
            <span className="text-xs text-gray-600 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
              {POOLS.length} pool
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input placeholder="Search token…"
              className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-1.5
                         text-xs text-white placeholder:text-gray-600 focus:outline-none focus:border-purple-700 w-36" />
          </div>
        </div>

        {/* Col headers */}
        <div className="grid grid-cols-12 px-6 py-3 text-[11px] font-semibold text-gray-600
                        uppercase tracking-wider border-b border-[#1e1e22] bg-[#0d0d0f]">
          <span className="col-span-1"></span>
          <span className="col-span-1"></span>
          <span className="col-span-3">Composition</span>
          <span className="col-span-3 text-right">Pool Value</span>
          <span className="col-span-2 text-right">Volume (24h)</span>
          <span className="col-span-2 text-right">APR</span>
        </div>

        {/* Pool rows */}
        {POOLS.map((pool, idx) => (
          <button
            key={pool.id}
            onClick={() => setSelected(pool)}
            className={`w-full grid grid-cols-12 items-center px-6 py-5
                        border-b border-[#1e1e22] last:border-0 text-left
                        transition-all hover:bg-[#1a1a1f]/60
                        ${selected.id === pool.id ? "bg-purple-950/20 border-l-2 border-l-purple-500" : ""}`}
          >
            {/* Index */}
            <div className="col-span-1 flex items-center">
              {selected.id === pool.id && (
                <div className="w-1 h-8 bg-purple-500 rounded-full mr-3" />
              )}
              <span className="text-gray-600 text-sm">{idx + 1}</span>
            </div>

            {/* Logos */}
            <div className="col-span-1">
              <PoolLogos logos={pool.logos} colors={pool.colors} size={28} />
            </div>

            {/* Composition */}
            <div className="col-span-3 flex items-center gap-2 flex-wrap">
              {pool.tokens.map((t, i) => (
                <span key={t}
                  className="text-xs font-semibold px-2 py-0.5 rounded-lg border"
                  style={{ color: pool.colors[i], borderColor: pool.colors[i] + "40", background: pool.colors[i] + "15" }}>
                  {t} 50%
                </span>
              ))}
            </div>

            {/* Pool Value */}
            <div className="col-span-3 text-right">
              <p className="text-white font-bold text-sm">
                {resUsdc > 0 ? fmt(tvl > 0 ? tvl : resUsdc) : "Loading…"}
              </p>
              <p className="text-gray-600 text-xs">{pool.fee} fee</p>
            </div>

            {/* Volume */}
            <div className="col-span-2 text-right">
              <p className="text-gray-400 text-sm">$0</p>
            </div>

            {/* APR */}
            <div className="col-span-2 text-right">
              <p className="text-green-400 font-bold text-sm">—</p>
            </div>
          </button>
        ))}
      </div>

      {/* ── Pool Detail + Action ───────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Pool info */}
        <div className="lg:col-span-2 bg-[#111113] border border-[#1e1e22] rounded-2xl p-5">
          <div className="flex items-center gap-4 mb-5">
            <PoolLogos logos={selected.logos} colors={selected.colors} size={36} />
            <div>
              <p className="text-white font-bold text-lg">{selected.name}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-gray-500 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
                  {selected.protocol}
                </span>
                <span className="text-xs text-gray-500 bg-[#1a1a1f] px-2 py-0.5 rounded-full">
                  Fee {selected.fee}
                </span>
              </div>
            </div>
            <div className="ml-auto">
              <div className="flex items-center gap-1.5">
                <span className="text-gray-500 text-xs font-mono">{shortAddr(selected.address)}</span>
                <CopyButton text={selected.address} />
                <a href={`https://testnet.qmsscan.io/address/${selected.address}`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-gray-600 hover:text-gray-300 transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Token breakdown */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            {[
              { symbol: "WQMS", logo: "/tokens/wqms.png", reserve: resWqms, color: "#06b6d4",
                usd: qmsPrice > 0 ? resWqms * qmsPrice : null },
              { symbol: "USDC", logo: "/tokens/usdc.png", reserve: resUsdc, color: "#22c55e",
                usd: resUsdc },
            ].map(t => (
              <div key={t.symbol}
                className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="relative w-7 h-7 rounded-full overflow-hidden shrink-0">
                    <Image src={t.logo} alt={t.symbol} fill className="object-cover" />
                  </span>
                  <span className="font-bold text-sm" style={{ color: t.color }}>{t.symbol}</span>
                </div>
                <p className="text-white font-black text-xl">
                  {t.reserve > 0 ? fmtToken(t.reserve, 2) : "—"}
                </p>
                <p className="text-gray-600 text-xs mt-0.5">
                  {t.usd != null && t.usd > 0 ? `≈ ${fmt(t.usd)}` : ""}
                </p>
                {/* Reserve bar */}
                <div className="mt-3 h-1.5 bg-[#1a1a1f] rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: "50%", background: t.color }} />
                </div>
                <p className="text-gray-600 text-xs mt-1">50% weight</p>
              </div>
            ))}
          </div>

      {/* Your position */}
          {wallet.isConnected && position && position.lpBalance > 0n && (
            <div className="bg-purple-950/20 border border-purple-800/30 rounded-2xl p-4">
              <p className="text-purple-400 text-xs font-semibold uppercase tracking-wider mb-3">
                Your Position
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "LP Tokens", val: position.lpFormatted,                              color: "#f59e0b" },
                  { label: "Pool Share", val: position.share,                                   color: "#a855f7" },
                  { label: "WQMS",      val: parseFloat(position.token0Amount).toFixed(6),     color: "#06b6d4" },
                  { label: "USDC",      val: parseFloat(position.token1Amount).toFixed(6),     color: "#22c55e" },
                ].map(r => (
                  <div key={r.label} className="bg-[#0d0d0f] rounded-xl p-3 text-center">
                    <p className="font-bold text-sm font-mono" style={{ color: r.color }}>{r.val}</p>
                    <p className="text-gray-600 text-xs mt-0.5">{r.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* No position yet */}
          {wallet.isConnected && position && position.lpBalance === 0n && (
            <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-xl p-4 text-center">
              <p className="text-gray-500 text-sm">No liquidity position yet</p>
              <p className="text-gray-700 text-xs mt-1">Add liquidity to this pool to see your position here</p>
            </div>
          )}

          {!wallet.isConnected && (
            <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-5 text-center">
              <p className="text-gray-500 text-sm mb-3">Connect wallet to see your position</p>
              <button onClick={handleConnect} disabled={connecting}
                className="bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition-all disabled:opacity-50">
                {connecting ? "Connecting…" : "Connect MetaMask"}
              </button>
            </div>
          )}
        </div>

        {/* Action panel */}
        <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5">
          {/* Mode toggle */}
          <div className="flex gap-2 mb-5">
            {(["add","remove"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  mode === m
                    ? m === "add"
                      ? "bg-cyan-700/60 border border-cyan-700/40 text-cyan-300"
                      : "bg-red-800/40 border border-red-800/40 text-red-300"
                    : "bg-[#1a1a1f] text-gray-500 hover:text-white"
                }`}>
                {m === "add" ? "+ Add Liquidity" : "− Remove"}
              </button>
            ))}
          </div>

          {!wallet.isConnected ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-gray-500 text-sm">Connect wallet to manage liquidity</p>
              <button onClick={handleConnect} disabled={connecting}
                className="bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition-all disabled:opacity-50">
                {connecting ? "Connecting…" : "Connect MetaMask"}
              </button>
            </div>
          ) : mode === "add" ? (
            <AddLiquidityPanel
              wallet={wallet}
              reserves={reserves}
              onSuccess={() => loadPool(wallet.address ?? undefined)}
              onNavigateToTx={onNavigateToTx}
            />
          ) : (
            <RemoveLiquidityPanel
              wallet={wallet}
              position={position}
              onSuccess={() => loadPool(wallet.address ?? undefined)}
              onNavigateToTx={onNavigateToTx}
            />
          )}
        </div>
      </div>
    </div>
  );
}
