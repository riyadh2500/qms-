"use client";
import { useState, useEffect, useCallback } from "react";
import {
  QWAP, TOKENS, type Token, type TokenBalance, type SwapQuote, type PoolReserves, type LiquidityPosition,
  getAllBalances, getPoolReserves, getLiquidityPosition,
  getSwapQuote, getErc20Allowance,
  approveToken, wrapQms, unwrapWqms, executeSwap,
  sendToken, addLiquidity, removeLiquidity,
  waitForTx, formatUnits, parseUnits,
} from "@/lib/defiService";
import {
  connectWallet, disconnectWallet, getConnectedAccounts,
  switchToQmsTestnet, onAccountsChanged, onChainChanged,
  QMS_CHAIN_ID, type WalletState,
} from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";
import PriceTag from "@/components/ui/PriceTag";
import { usePrices } from "@/lib/priceContext";

// ─── Sub-panel type ───────────────────────────────────────────────────────────

type DefiTab = "wallet" | "swap" | "send" | "receive" | "liquidity";

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 ${className ?? ""}`}>
      {children}
    </div>
  );
}

function PanelTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-5">
      <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center shrink-0">{icon}</div>
      <h3 className="text-white font-semibold text-sm">{title}</h3>
    </div>
  );
}

function ActionBtn({ onClick, disabled, loading, children, variant = "primary" }: {
  onClick: () => void; disabled?: boolean; loading?: boolean;
  children: React.ReactNode; variant?: "primary" | "secondary";
}) {
  const styles = {
    primary:   "bg-gradient-to-r from-purple-700 to-purple-900 hover:from-purple-600 hover:to-purple-800 text-white",
    secondary: "bg-[#1f1f24] border border-[#2a2a30] text-gray-300 hover:text-white hover:bg-[#2a2a30]",
  };
  return (
    <button onClick={onClick} disabled={disabled || loading}
      className={`w-full py-2.5 rounded-xl text-sm font-medium disabled:opacity-40 transition-all ${styles[variant]}`}>
      {loading ? (
        <span className="flex items-center justify-center gap-2">
          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
          Working…
        </span>
      ) : children}
    </button>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-[#1f1f24] last:border-0">
      <span className="text-gray-500 text-xs">{label}</span>
      <span className={`text-xs ${mono ? "font-mono text-cyan-400" : "text-white"}`}>{value}</span>
    </div>
  );
}

function MsgBox({ msg, type }: { msg: string | null; type: "error" | "success" }) {
  if (!msg) return null;
  const styles = type === "error"
    ? "bg-red-900/20 border-red-800/40 text-red-400"
    : "bg-green-900/20 border-green-800/40 text-green-400";
  return (
    <div className={`border rounded-xl p-3 text-xs mt-3 ${styles}`}>{msg}</div>
  );
}

function TxLink({ hash }: { hash: string }) {
  return (
    <a href={`https://testnet.qmsscan.io/tx/${hash}`} target="_blank" rel="noopener noreferrer"
      className="text-xs text-purple-400 hover:text-purple-300 font-mono break-all underline underline-offset-2">
      {hash.slice(0, 16)}…{hash.slice(-8)} ↗
    </a>
  );
}

function TokenSelect({ tokens, selected, onSelect, label }: {
  tokens: Token[]; selected: Token; onSelect: (t: Token) => void; label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2.5 text-sm text-white hover:border-purple-700 transition-colors">
        <span className={`font-semibold ${selected.color}`}>{selected.symbol}</span>
        <svg className={`w-4 h-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-20 w-full mt-1 bg-[#161618] border border-[#2a2a30] rounded-xl overflow-hidden shadow-xl">
          {tokens.map(t => (
            <button key={t.symbol} onClick={() => { onSelect(t); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm hover:bg-[#1a1a1f] transition-colors ${t.symbol === selected.symbol ? "bg-[#1a1a1f]" : ""}`}>
              <span className={`font-semibold w-12 ${t.color}`}>{t.symbol}</span>
              <span className="text-gray-400 text-xs">{t.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Wallet Tab ───────────────────────────────────────────────────────────────

function WalletTab({ wallet, balances, loading, onConnect, onDisconnect, onSwitch }:{
  wallet: WalletState; balances: TokenBalance[]; loading: boolean;
  onConnect: () => void; onDisconnect: () => void; onSwitch: () => void;
}) {
  return (
    <div className="space-y-4">
      <Panel>
        <PanelTitle icon={
          <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        } title="Wallet Connection" />

        {!wallet.isConnected ? (
          <ActionBtn onClick={onConnect}>Connect MetaMask</ActionBtn>
        ) : (
          <div className="space-y-3">
            <div className="bg-[#1a1a1f] rounded-xl p-3 space-y-1">
              <InfoRow label="Address" value={wallet.address!} mono />
              <InfoRow label="Network" value={wallet.isQmsNetwork ? "QMS Testnet (19480)" : "Wrong Network"} />
              <InfoRow label="Status" value="Connected ✓" />
            </div>
            {!wallet.isQmsNetwork && (
              <ActionBtn onClick={onSwitch} variant="secondary">Switch to QMS Testnet</ActionBtn>
            )}
            <ActionBtn onClick={onDisconnect} variant="secondary">Disconnect</ActionBtn>
          </div>
        )}
      </Panel>

      {wallet.isConnected && (
        <Panel>
          <PanelTitle icon={
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          } title="Token Balances" />
          {loading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => <div key={i} className="h-10 bg-[#1a1a1f] rounded-xl animate-pulse" />)}
            </div>
          ) : (
            <div className="space-y-2">
              {balances.map(b => (
                <div key={b.symbol} className="flex items-center justify-between bg-[#1a1a1f] rounded-xl px-4 py-3">
                  <span className={`text-sm font-semibold ${TOKENS.find(t=>t.symbol===b.symbol)?.color ?? "text-white"}`}>{b.symbol}</span>
                  <div className="text-right">
                    <span className="text-white font-mono text-sm block">{b.formatted}</span>
                    <PriceTag symbol={b.symbol} amount={parseFloat(b.formatted)} size="sm" className="text-gray-500" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

// ─── Swap Tab ─────────────────────────────────────────────────────────────────

function SwapTab({ wallet, balances, onBalanceRefresh }: {
  wallet: WalletState; balances: TokenBalance[]; onBalanceRefresh: () => void;
}) {
  const swappableTokens = TOKENS;
  const [tokenIn,  setTokenIn]  = useState<Token>(TOKENS[0]); // QMS
  const [tokenOut, setTokenOut] = useState<Token>(TOKENS[2]); // USDC
  const [amountIn, setAmountIn] = useState("");
  const [quote,    setQuote]    = useState<SwapQuote | null>(null);
  const [quoting,  setQuoting]  = useState(false);
  const [slippage, setSlippage] = useState(0.5);
  const [busy,     setBusy]     = useState(false);
  const [txHash,   setTxHash]   = useState<string | null>(null);
  const [err,      setErr]      = useState<string | null>(null);
  const [success,  setSuccess]  = useState<string | null>(null);

  const inBalance = balances.find(b => b.symbol === tokenIn.symbol)?.formatted ?? "0";

  useEffect(() => {
    if (!amountIn || parseFloat(amountIn) <= 0) { setQuote(null); return; }
    const timer = setTimeout(async () => {
      setQuoting(true);
      const q = await getSwapQuote(tokenIn, tokenOut, amountIn, slippage);
      setQuote(q);
      setQuoting(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [amountIn, tokenIn, tokenOut, slippage]);

  const handleSwitch = () => {
    setTokenIn(tokenOut);
    setTokenOut(tokenIn);
    setAmountIn("");
    setQuote(null);
  };

  const handleSwap = async () => {
    if (!wallet.isConnected || !wallet.address || !quote) return;
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      let hash: string;

      // All cases now handled inside executeSwap based on tokenIn+tokenOut
      if (tokenIn.address !== "NATIVE" && tokenOut.address !== "NATIVE") {
        // ERC20→ERC20: need approval
        const allowance = await getErc20Allowance(tokenIn.address, wallet.address, QWAP.ROUTER);
        if (allowance < quote.amountIn) {
          const appHash = await approveToken(tokenIn.address, QWAP.ROUTER, quote.amountIn * 10n, wallet.address);
          await waitForTx(appHash);
        }
      }
      hash = await executeSwap(quote, tokenIn, tokenOut, wallet.address);

      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess(`Swapped ${amountIn} ${tokenIn.symbol} → ${formatUnits(quote.amountOut, tokenOut.decimals)} ${tokenOut.symbol}`);
        setAmountIn(""); setQuote(null);
        onBalanceRefresh();
      } else {
        setErr("Transaction reverted.");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? (e as Error & { shortMessage?: string }).shortMessage ?? e.message : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected by user." : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <PanelTitle icon={
        <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
        </svg>
      } title="Swap" />

      {!wallet.isConnected ? (
        <p className="text-gray-500 text-sm text-center py-6">Connect wallet to swap</p>
      ) : (
        <div className="space-y-3">
          {/* Token In */}
          <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 space-y-2">
            <TokenSelect tokens={swappableTokens} selected={tokenIn} onSelect={t => { setTokenIn(t); setQuote(null); }} label="From" />
            <div className="flex items-center gap-2">
              <input
                type="number" placeholder="0.0" value={amountIn}
                onChange={e => setAmountIn(e.target.value)}
                className="flex-1 bg-transparent text-white text-lg font-mono focus:outline-none"
              />
              <button onClick={() => setAmountIn(inBalance)}
                className="text-xs text-purple-400 hover:text-purple-300 bg-purple-900/20 px-2 py-1 rounded-lg">MAX</button>
            </div>
            <p className="text-xs text-gray-600">Balance: {inBalance} {tokenIn.symbol}</p>
          </div>

          {/* Switch button */}
          <div className="flex justify-center">
            <button onClick={handleSwitch}
              className="w-8 h-8 bg-[#2a2a30] hover:bg-purple-900/40 rounded-full flex items-center justify-center text-gray-400 hover:text-purple-400 transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
              </svg>
            </button>
          </div>

          {/* Token Out */}
          <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 space-y-2">
            <TokenSelect tokens={swappableTokens} selected={tokenOut} onSelect={t => { setTokenOut(t); setQuote(null); }} label="To" />
            <div className="text-lg font-mono text-white">
              {quoting ? (
                <span className="text-gray-500 text-sm animate-pulse">Calculating…</span>
              ) : quote ? (
                formatUnits(quote.amountOut, tokenOut.decimals)
              ) : "0.0"}
            </div>
          </div>

          {/* Quote details */}
          {quote && (
            <div className="bg-[#1a1a1f] rounded-xl p-3 space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-gray-500">Rate</span><span className="text-white">1 {tokenIn.symbol} = {quote.rate} {tokenOut.symbol}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Price Impact</span><span className={parseFloat(quote.priceImpact) > 2 ? "text-red-400" : "text-green-400"}>{quote.priceImpact}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Min Received</span><span className="text-white">{formatUnits(quote.amountOutMin, tokenOut.decimals)} {tokenOut.symbol}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Slippage</span><span className="text-white">{slippage}%</span></div>
            </div>
          )}

          {/* Slippage */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Slippage:</span>
            {[0.1, 0.5, 1.0].map(s => (
              <button key={s} onClick={() => setSlippage(s)}
                className={`text-xs px-2 py-1 rounded-lg transition-colors ${slippage === s ? "bg-purple-700 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
                {s}%
              </button>
            ))}
          </div>

          <ActionBtn onClick={handleSwap} loading={busy} disabled={!quote || busy || !wallet.isQmsNetwork}>
            {!wallet.isQmsNetwork ? "Wrong Network" : !quote ? "Enter Amount" : `Swap ${tokenIn.symbol} → ${tokenOut.symbol}`}
          </ActionBtn>

          {txHash && <div className="mt-2"><TxLink hash={txHash} /></div>}
          <MsgBox msg={err} type="error" />
          <MsgBox msg={success} type="success" />
        </div>
      )}
    </Panel>
  );
}

// ─── Send Tab ─────────────────────────────────────────────────────────────────

function SendTab({ wallet, balances, onBalanceRefresh }: {
  wallet: WalletState; balances: TokenBalance[]; onBalanceRefresh: () => void;
}) {
  const [token,   setToken]   = useState<Token>(TOKENS[0]);
  const [toAddr,  setToAddr]  = useState("");
  const [amount,  setAmount]  = useState("");
  const [busy,    setBusy]    = useState(false);
  const [txHash,  setTxHash]  = useState<string | null>(null);
  const [err,     setErr]     = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const bal = balances.find(b => b.symbol === token.symbol);

  const handleSend = async () => {
    if (!wallet.address || !toAddr || !amount) return;
    if (!toAddr.match(/^0x[0-9a-fA-F]{40}$/)) { setErr("Invalid address."); return; }
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      let hash: string;
      const amountBig = parseUnits(amount, token.decimals);
      if (token.address === "NATIVE") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const eth = (window as any).ethereum;
        hash = await eth.request({
          method: "eth_sendTransaction",
          params: [{ from: wallet.address, to: toAddr, value: "0x" + amountBig.toString(16) }],
        });
      } else {
        hash = await sendToken(token.address, toAddr, amountBig, wallet.address);
      }
      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess(`Sent ${amount} ${token.symbol} to ${toAddr.slice(0,10)}…`);
        setAmount(""); setToAddr("");
        onBalanceRefresh();
      } else {
        setErr("Transaction reverted.");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? (e as Error & { shortMessage?: string }).shortMessage ?? e.message : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected." : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <PanelTitle icon={
        <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
        </svg>
      } title="Send" />

      {!wallet.isConnected ? (
        <p className="text-gray-500 text-sm text-center py-6">Connect wallet to send</p>
      ) : (
        <div className="space-y-3">
          <TokenSelect tokens={TOKENS} selected={token} onSelect={setToken} label="Token" />

          {bal && (
            <p className="text-xs text-gray-500">Balance: <span className="text-white">{bal.formatted} {token.symbol}</span></p>
          )}

          <div>
            <label className="text-xs text-gray-500 block mb-1">Recipient Address</label>
            <input value={toAddr} onChange={e => setToAddr(e.target.value)} placeholder="0x..."
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-gray-500">Amount</label>
              {bal && <button onClick={() => setAmount(bal.formatted)} className="text-xs text-purple-400 hover:text-purple-300">MAX</button>}
            </div>
            <input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.0" type="number"
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700" />
          </div>

          {toAddr && amount && (
            <div className="bg-[#1a1a1f] rounded-xl p-3 space-y-1">
              <InfoRow label="To" value={toAddr.slice(0,14) + "…" + toAddr.slice(-6)} mono />
              <InfoRow label="Amount" value={`${amount} ${token.symbol}`} />
            </div>
          )}

          <ActionBtn onClick={handleSend} loading={busy} disabled={!toAddr || !amount || busy}>
            Send {token.symbol}
          </ActionBtn>

          {txHash && <div className="mt-2"><TxLink hash={txHash} /></div>}
          <MsgBox msg={err} type="error" />
          <MsgBox msg={success} type="success" />
        </div>
      )}
    </Panel>
  );
}

// ─── Receive Tab ──────────────────────────────────────────────────────────────

function ReceiveTab({ wallet, balances }: { wallet: WalletState; balances: TokenBalance[] }) {
  return (
    <Panel>
      <PanelTitle icon={
        <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
        </svg>
      } title="Receive" />

      {!wallet.isConnected ? (
        <p className="text-gray-500 text-sm text-center py-6">Connect wallet to see your address</p>
      ) : (
        <div className="space-y-4">
          {/* QR placeholder */}
          <div className="flex justify-center">
            <div className="w-40 h-40 bg-white rounded-2xl flex items-center justify-center">
              <div className="text-center">
                <div className="grid grid-cols-7 gap-0.5 p-2">
                  {Array.from({ length: 49 }, (_, i) => (
                    <div key={i} className={`w-4 h-4 rounded-sm ${
                      [0,1,2,3,4,5,6,7,13,14,20,21,27,28,34,35,41,42,43,44,45,46,48,
                       10,16,22,24,30,36,38,2,9,15,23,31,39,47].includes(i)
                        ? "bg-black" : "bg-white"
                    }`} />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3">
            <p className="text-xs text-gray-500 mb-2">Your Address</p>
            <div className="flex items-center gap-2">
              <p className="text-xs font-mono text-cyan-400 break-all flex-1">{wallet.address}</p>
              <CopyButton text={wallet.address!} />
            </div>
          </div>

          <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3">
            <p className="text-xs text-gray-500 mb-2">Network</p>
            <p className="text-sm text-white">QMS Testnet — Chain 19480</p>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-gray-500 uppercase tracking-wider">Your Balances</p>
            {balances.map(b => (
              <div key={b.symbol} className="flex items-center justify-between bg-[#1a1a1f] rounded-xl px-4 py-3">
                <span className={`text-sm font-semibold ${TOKENS.find(t=>t.symbol===b.symbol)?.color ?? "text-white"}`}>{b.symbol}</span>
                <span className="text-white font-mono text-sm">{b.formatted}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

// ─── Liquidity Tab ────────────────────────────────────────────────────────────

function LiquidityTab({ wallet, balances, onBalanceRefresh }: {
  wallet: WalletState; balances: TokenBalance[]; onBalanceRefresh: () => void;
}) {
  const [mode,     setMode]     = useState<"add" | "remove">("add");
  const [wqmsAmt,  setWqmsAmt]  = useState("");
  const [usdcAmt,  setUsdcAmt]  = useState("");
  const [lpPct,    setLpPct]    = useState("100");
  const [reserves, setReserves] = useState<PoolReserves | null>(null);
  const [position, setPosition] = useState<LiquidityPosition | null>(null);
  const [poolLoading, setPoolLoading] = useState(false);
  const [busy,     setBusy]     = useState(false);
  const [txHash,   setTxHash]   = useState<string | null>(null);
  const [err,      setErr]      = useState<string | null>(null);
  const [success,  setSuccess]  = useState<string | null>(null);
  const [slippage, setSlippage] = useState(0.5);

  const wqmsBal = balances.find(b => b.symbol === "WQMS");
  const usdcBal = balances.find(b => b.symbol === "USDC");

  const loadPool = useCallback(async () => {
    setPoolLoading(true);
    try {
      const [r, pos] = await Promise.all([
        getPoolReserves(),
        wallet.address ? getLiquidityPosition(wallet.address) : Promise.resolve(null),
      ]);
      setReserves(r);
      setPosition(pos);
    } catch { /* ignore */ }
    setPoolLoading(false);
  }, [wallet.address]);

  useEffect(() => { loadPool(); }, [loadPool]);

  // Auto-calculate USDC when WQMS entered (maintain pool ratio)
  useEffect(() => {
    if (!wqmsAmt || !reserves || mode !== "add") return;
    try {
      const wqmsIsToken0 = reserves.token0.toLowerCase() === QWAP.WQMS.toLowerCase();
      const resWqms = wqmsIsToken0 ? reserves.reserve0 : reserves.reserve1;
      const resUsdc = wqmsIsToken0 ? reserves.reserve1 : reserves.reserve0;
      if (resWqms === 0n) return;
      const wqmsIn  = parseUnits(wqmsAmt, 18);
      const usdcOut = (wqmsIn * resUsdc) / resWqms;
      setUsdcAmt(formatUnits(usdcOut, 6));
    } catch { /* ignore */ }
  }, [wqmsAmt, reserves, mode]);

  const handleAdd = async () => {
    if (!wallet.address || !wqmsAmt || !usdcAmt) return;
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      const wqmsBig = parseUnits(wqmsAmt, 18);
      const usdcBig = parseUnits(usdcAmt, 6);
      const slippageMul = BigInt(Math.floor((1 - slippage / 100) * 10000));
      const wqmsMin = (wqmsBig * slippageMul) / 10000n;
      const usdcMin = (usdcBig * slippageMul) / 10000n;

      // Approve both
      const [wqmsAllow, usdcAllow] = await Promise.all([
        getErc20Allowance(QWAP.WQMS, wallet.address, QWAP.ROUTER),
        getErc20Allowance(QWAP.USDC, wallet.address, QWAP.ROUTER),
      ]);

      if (wqmsAllow < wqmsBig) {
        const h = await approveToken(QWAP.WQMS, QWAP.ROUTER, wqmsBig * 10n, wallet.address);
        await waitForTx(h);
      }
      if (usdcAllow < usdcBig) {
        const h = await approveToken(QWAP.USDC, QWAP.ROUTER, usdcBig * 10n, wallet.address);
        await waitForTx(h);
      }

      const hash = await addLiquidity(wqmsBig, usdcBig, wqmsMin, usdcMin, wallet.address);
      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess("Liquidity added successfully!");
        setWqmsAmt(""); setUsdcAmt("");
        loadPool(); onBalanceRefresh();
      } else { setErr("Transaction reverted."); }
    } catch (e: unknown) {
      const msg = e instanceof Error ? (e as Error & { shortMessage?: string }).shortMessage ?? e.message : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected." : msg);
    } finally { setBusy(false); }
  };

  const handleRemove = async () => {
    if (!wallet.address || !position || position.lpBalance === 0n) return;
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      const pct     = BigInt(Math.floor(parseFloat(lpPct)));
      const lpAmt   = (position.lpBalance * pct) / 100n;
      const slippageMul = BigInt(Math.floor((1 - slippage / 100) * 10000));
      const wqmsMin = (parseUnits(position.token0Amount, 18) * pct * slippageMul) / 10000n / 100n;
      const usdcMin = (parseUnits(position.token1Amount, 6)  * pct * slippageMul) / 10000n / 100n;

      // Approve LP token
      const lpAllow = await getErc20Allowance(QWAP.POOL, wallet.address, QWAP.ROUTER);
      if (lpAllow < lpAmt) {
        const h = await approveToken(QWAP.POOL, QWAP.ROUTER, lpAmt * 10n, wallet.address);
        await waitForTx(h);
      }

      const hash = await removeLiquidity(lpAmt, wqmsMin, usdcMin, wallet.address);
      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess("Liquidity removed!");
        loadPool(); onBalanceRefresh();
      } else { setErr("Transaction reverted."); }
    } catch (e: unknown) {
      const msg = e instanceof Error ? (e as Error & { shortMessage?: string }).shortMessage ?? e.message : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected." : msg);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      {/* Pool Stats */}
      <Panel>
        <PanelTitle icon={
          <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        } title="WQMS / USDC Pool" />

        {poolLoading ? (
          <div className="space-y-2">{[1,2,3].map(i=><div key={i} className="h-8 bg-[#1a1a1f] rounded-xl animate-pulse"/>)}</div>
        ) : reserves ? (
          <div className="space-y-1">
            <InfoRow label="WQMS Reserve" value={formatUnits(reserves.reserve0, 18)} />
            <InfoRow label="USDC Reserve" value={formatUnits(reserves.reserve1, 6)} />
            <InfoRow label="Total LP Supply" value={formatUnits(reserves.totalSupply, 18)} />
            {position && position.lpBalance > 0n && (
              <>
                <div className="border-t border-[#1f1f24] mt-2 pt-2">
                  <p className="text-xs text-purple-400 mb-1">Your Position</p>
                </div>
                <InfoRow label="LP Tokens" value={position.lpFormatted} />
                <InfoRow label="Pool Share" value={position.share} />
                <InfoRow label="WQMS Value" value={position.token0Amount} />
                <InfoRow label="USDC Value" value={position.token1Amount} />
              </>
            )}
          </div>
        ) : (
          <p className="text-gray-500 text-xs text-center py-3">Could not load pool data</p>
        )}
      </Panel>

      {/* Add / Remove */}
      <Panel>
        <div className="flex gap-2 mb-4">
          {(["add", "remove"] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${mode === m ? "bg-purple-700 text-white" : "bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>
              {m === "add" ? "Add Liquidity" : "Remove Liquidity"}
            </button>
          ))}
        </div>

        {!wallet.isConnected ? (
          <p className="text-gray-500 text-sm text-center py-4">Connect wallet</p>
        ) : mode === "add" ? (
          <div className="space-y-3">
            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs text-gray-500">WQMS Amount</label>
                {wqmsBal && <button onClick={() => setWqmsAmt(wqmsBal.formatted)} className="text-xs text-purple-400">MAX</button>}
              </div>
              <input value={wqmsAmt} onChange={e => setWqmsAmt(e.target.value)} type="number" placeholder="0.0"
                className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700" />
              {wqmsBal && <p className="text-xs text-gray-600 mt-1">Balance: {wqmsBal.formatted}</p>}
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs text-gray-500">USDC Amount (auto-calculated)</label>
                {usdcBal && <button onClick={() => setUsdcAmt(usdcBal.formatted)} className="text-xs text-purple-400">MAX</button>}
              </div>
              <input value={usdcAmt} onChange={e => setUsdcAmt(e.target.value)} type="number" placeholder="0.0"
                className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700" />
              {usdcBal && <p className="text-xs text-gray-600 mt-1">Balance: {usdcBal.formatted}</p>}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Slippage:</span>
              {[0.1,0.5,1.0].map(s=>(
                <button key={s} onClick={() => setSlippage(s)}
                  className={`text-xs px-2 py-1 rounded-lg ${slippage===s?"bg-purple-700 text-white":"bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>{s}%</button>
              ))}
            </div>
            <ActionBtn onClick={handleAdd} loading={busy} disabled={!wqmsAmt || !usdcAmt || busy}>
              Add Liquidity
            </ActionBtn>
          </div>
        ) : (
          <div className="space-y-3">
            {position && position.lpBalance > 0n ? (
              <>
                <div className="bg-[#1a1a1f] rounded-xl p-3 space-y-1">
                  <InfoRow label="Your LP" value={position.lpFormatted} />
                  <InfoRow label="Share" value={position.share} />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Remove % of position</label>
                  <div className="flex gap-2 mb-2">
                    {["25","50","75","100"].map(p=>(
                      <button key={p} onClick={() => setLpPct(p)}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition-colors ${lpPct===p?"bg-purple-700 text-white":"bg-[#1a1a1f] text-gray-400 hover:text-white"}`}>{p}%</button>
                    ))}
                  </div>
                  <input value={lpPct} onChange={e => setLpPct(e.target.value)} type="number" min="1" max="100"
                    className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-700" />
                </div>
                <ActionBtn onClick={handleRemove} loading={busy} disabled={busy} variant="secondary">
                  Remove {lpPct}% Liquidity
                </ActionBtn>
              </>
            ) : (
              <p className="text-gray-500 text-sm text-center py-4">No liquidity position found</p>
            )}
          </div>
        )}

        {txHash && <div className="mt-2"><TxLink hash={txHash} /></div>}
        <MsgBox msg={err} type="error" />
        <MsgBox msg={success} type="success" />
      </Panel>
    </div>
  );
}

// ─── Main DefiPanel ───────────────────────────────────────────────────────────

interface DefiPanelProps {
  initialTab?: DefiTab;
}

export default function DefiPanel({ initialTab = "wallet" }: DefiPanelProps) {
  const [activeTab, setActiveTab]   = useState<DefiTab>(initialTab);
  const [wallet,    setWallet]      = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [balances,  setBalances]    = useState<TokenBalance[]>([]);
  const [balLoading, setBalLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const refreshBalances = useCallback(async (addr: string) => {
    setBalLoading(true);
    try {
      const bals = await getAllBalances(addr);
      setBalances(bals);
    } catch { /* ignore */ }
    setBalLoading(false);
  }, []);

  useEffect(() => {
    getConnectedAccounts().then(state => {
      setWallet(state);
      if (state.isConnected && state.address) refreshBalances(state.address);
    });
  }, [refreshBalances]);

  useEffect(() => {
    const cleanup1 = onAccountsChanged(accounts => {
      if (accounts.length === 0) {
        setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
        setBalances([]);
      } else {
        getConnectedAccounts().then(state => {
          setWallet(state);
          if (state.isConnected && state.address) refreshBalances(state.address);
        });
      }
    });
    const cleanup2 = onChainChanged(() => {
      getConnectedAccounts().then(state => {
        setWallet(state);
        if (state.isConnected && state.address) refreshBalances(state.address);
      });
    });
    return () => { cleanup1?.(); cleanup2?.(); };
  }, [refreshBalances]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const state = await connectWallet();
      setWallet(state);
      if (state.isConnected && state.address) refreshBalances(state.address);
    } catch { /* ignore */ }
    setConnecting(false);
  };

  const handleDisconnect = () => {
    disconnectWallet();
    setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
    setBalances([]);
  };

  const handleSwitch = async () => {
    await switchToQmsTestnet();
    const state = await getConnectedAccounts();
    setWallet(state);
  };

  const tabs: { id: DefiTab; label: string; icon: string }[] = [
    { id: "wallet",    label: "Wallet",    icon: "💳" },
    { id: "swap",      label: "Swap",      icon: "🔄" },
    { id: "send",      label: "Send",      icon: "📤" },
    { id: "receive",   label: "Receive",   icon: "📥" },
    { id: "liquidity", label: "Liquidity", icon: "💧" },
  ];

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">DeFi — QWAP</h2>
          <p className="text-gray-500 text-xs mt-0.5">QMS Testnet 2 · Powered by QWAP DEX</p>
        </div>
        {wallet.isConnected && (
          <div className="flex items-center gap-1.5 bg-[#161618] border border-[#1f1f24] rounded-xl px-3 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
            <span className="text-xs text-gray-300 font-mono">{wallet.address?.slice(0,6)}…{wallet.address?.slice(-4)}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-[#161618] border border-[#1f1f24] rounded-2xl p-1">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-medium transition-all ${
              activeTab === t.id
                ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white"
                : "text-gray-400 hover:text-white"
            }`}>
            <span>{t.icon}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === "wallet"    && <WalletTab wallet={wallet} balances={balances} loading={balLoading || connecting} onConnect={handleConnect} onDisconnect={handleDisconnect} onSwitch={handleSwitch} />}
      {activeTab === "swap"      && <SwapTab wallet={wallet} balances={balances} onBalanceRefresh={() => wallet.address && refreshBalances(wallet.address)} />}
      {activeTab === "send"      && <SendTab wallet={wallet} balances={balances} onBalanceRefresh={() => wallet.address && refreshBalances(wallet.address)} />}
      {activeTab === "receive"   && <ReceiveTab wallet={wallet} balances={balances} />}
      {activeTab === "liquidity" && <LiquidityTab wallet={wallet} balances={balances} onBalanceRefresh={() => wallet.address && refreshBalances(wallet.address)} />}
    </div>
  );
}
