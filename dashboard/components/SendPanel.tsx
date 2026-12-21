"use client";
/**
 * SendPanel — Premium full-page Send tokens UI
 * Supports QMS (native), WQMS, USDC
 */
import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  QWAP, getNativeBalance, getErc20Balance,
  sendToken, waitForTx, formatUnits, parseUnits,
} from "@/lib/defiService";
import {
  connectWallet, getConnectedAccounts,
  onAccountsChanged, onChainChanged,
  type WalletState,
} from "@/lib/walletService";
import { usePrices, fmtPrice } from "@/lib/priceContext";
import CopyButton from "@/components/ui/CopyButton";

// ─── Token config ─────────────────────────────────────────────────────────────

const SEND_TOKENS = [
  { symbol: "QMS",  name: "QMS Native",  address: "NATIVE" as const, decimals: 18, logo: "/tokens/qms.png",  color: "#a855f7" },
  { symbol: "WQMS", name: "Wrapped QMS", address: QWAP.WQMS,          decimals: 18, logo: "/tokens/wqms.png", color: "#06b6d4" },
  { symbol: "USDC", name: "USD Coin",    address: QWAP.USDC,          decimals: 6,  logo: "/tokens/usdc.png", color: "#22c55e" },
];
type ST = typeof SEND_TOKENS[number];

function shortAddr(a: string) { return `${a.slice(0,8)}…${a.slice(-6)}`; }

// ─── Token Logo ───────────────────────────────────────────────────────────────

function TLogo({ token, size = 32 }: { token: ST; size?: number }) {
  const [err, setErr] = useState(false);
  if (!err) {
    return (
      <span className="relative rounded-full overflow-hidden shrink-0 inline-block"
        style={{ width: size, height: size }}>
        <Image src={token.logo} alt={token.symbol} fill className="object-cover"
          onError={() => setErr(true)} />
      </span>
    );
  }
  return (
    <span className="rounded-full flex items-center justify-center font-bold text-white shrink-0"
      style={{ width: size, height: size, background: token.color, fontSize: size * 0.4 }}>
      {token.symbol[0]}
    </span>
  );
}

// ─── Token Selector ───────────────────────────────────────────────────────────

function TokenSelector({ token, tokens, onSelect, balance }: {
  token: ST; tokens: ST[]; onSelect: (t: ST) => void; balance: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 bg-[#0d0d0f] border border-[#1e1e22]
                   hover:border-[#2a2a35] rounded-2xl px-4 py-3.5 transition-colors">
        <TLogo token={token} size={36} />
        <div className="flex-1 text-left">
          <p className="text-white font-bold text-sm">{token.symbol}</p>
          <p className="text-gray-500 text-xs">{token.name}</p>
        </div>
        <div className="text-right mr-2">
          <p className="text-gray-500 text-xs">Available</p>
          <p className="text-white text-sm font-mono font-semibold">
            {parseFloat(balance).toFixed(4)}
          </p>
        </div>
        <svg className={`w-4 h-4 text-gray-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-[#111113] border border-[#1e1e22]
                        rounded-2xl overflow-hidden shadow-2xl">
          {tokens.map(t => (
            <button key={t.symbol} onClick={() => { onSelect(t); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3.5 hover:bg-[#1a1a1f]
                         transition-colors ${t.symbol === token.symbol ? "bg-[#1a1a1f]" : ""}`}>
              <TLogo token={t} size={28} />
              <div className="flex-1 text-left">
                <p className="text-white font-semibold text-sm">{t.symbol}</p>
                <p className="text-gray-500 text-xs">{t.name}</p>
              </div>
              {t.symbol === token.symbol && (
                <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function SendPanel({ onNavigateToTx }: { onNavigateToTx?: (hash: string) => void }) {
  const { prices } = usePrices();

  const [wallet,    setWallet]    = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [token,     setToken]     = useState<ST>(SEND_TOKENS[0]);
  const [balances,  setBalances]  = useState<Record<string, string>>({ QMS: "0", WQMS: "0", USDC: "0" });
  const [toAddr,    setToAddr]    = useState("");
  const [amount,    setAmount]    = useState("");
  const [connecting,setConnecting]= useState(false);
  const [busy,      setBusy]      = useState(false);
  const [txHash,    setTxHash]    = useState<string | null>(null);
  const [err,       setErr]       = useState<string | null>(null);
  const [success,   setSuccess]   = useState<string | null>(null);
  const [addrErr,   setAddrErr]   = useState<string | null>(null);

  // ── Load balances ─────────────────────────────────────────────────────────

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

  const handleConnect = async () => {
    setConnecting(true);
    try { const s = await connectWallet(); setWallet(s); if (s.address) loadBalances(s.address); }
    catch { /* ignore */ }
    setConnecting(false);
  };

  // ── Validate address on input ─────────────────────────────────────────────

  const handleAddrChange = (val: string) => {
    setToAddr(val);
    if (!val) { setAddrErr(null); return; }
    if (!val.match(/^0x[0-9a-fA-F]{40}$/)) setAddrErr("Invalid Ethereum address");
    else setAddrErr(null);
  };

  // ── Send ──────────────────────────────────────────────────────────────────

  const handleSend = async () => {
    if (!wallet.address || !toAddr || !amount) return;
    if (!toAddr.match(/^0x[0-9a-fA-F]{40}$/)) { setErr("Invalid address."); return; }
    const bal = parseFloat(balances[token.symbol] || "0");
    if (parseFloat(amount) > bal) { setErr("Insufficient balance."); return; }
    setErr(null); setSuccess(null); setTxHash(null); setBusy(true);
    try {
      let hash: string;
      const amountBig = parseUnits(amount, token.decimals);
      if (token.address === "NATIVE") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const eth = (window as any).ethereum;
        if (!eth) throw new Error("MetaMask not found");
        hash = await eth.request({
          method: "eth_sendTransaction",
          params: [{ from: wallet.address, to: toAddr, value: "0x" + amountBig.toString(16) }],
        }) as string;
      } else {
        hash = await sendToken(token.address, toAddr, amountBig, wallet.address);
      }
      setTxHash(hash);
      const ok = await waitForTx(hash);
      if (ok) {
        setSuccess(`✓ Sent ${amount} ${token.symbol} to ${shortAddr(toAddr)}`);
        setAmount(""); setToAddr("");
        loadBalances(wallet.address);
      } else {
        setErr("Transaction reverted.");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error
        ? ((e as Error & { shortMessage?: string }).shortMessage ?? e.message)
        : String(e);
      setErr(msg.includes("4001") || msg.toLowerCase().includes("reject") ? "Rejected by user." : msg);
    } finally { setBusy(false); }
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  const bal       = balances[token.symbol] || "0";
  const livePrice = prices[token.symbol];
  const amountNum = parseFloat(amount) || 0;
  const usdVal    = livePrice ? amountNum * livePrice.priceUsd : 0;
  const isValidAddr = toAddr.match(/^0x[0-9a-fA-F]{40}$/) !== null;
  const canSend   = wallet.isConnected && wallet.isQmsNetwork && toAddr && amount
                    && isValidAddr && !busy && amountNum > 0
                    && amountNum <= parseFloat(bal);

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-2xl mx-auto space-y-4">

      {/* ── Header ───────────────────────────────────────────────── */}
      <div>
        <h1 className="text-white font-black text-xl">Send</h1>
        <p className="text-gray-500 text-xs mt-0.5">
          Transfer tokens to any address on QMS Testnet 2
        </p>
      </div>

      {/* ── Not connected ────────────────────────────────────────── */}
      {!wallet.isConnected ? (
        <div className="bg-[#111113] border border-[#1e1e22] rounded-3xl p-10
                        flex flex-col items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-600 to-orange-800
                          flex items-center justify-center shadow-xl shadow-orange-900/40">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-white font-semibold">Connect Wallet to Send</p>
            <p className="text-gray-500 text-sm mt-1">Your MetaMask wallet is required to send tokens</p>
          </div>
          <button onClick={handleConnect} disabled={connecting}
            className="bg-gradient-to-r from-purple-700 to-purple-900 hover:from-purple-600 hover:to-purple-800
                       text-white font-semibold px-8 py-3 rounded-2xl text-sm transition-all
                       shadow-lg shadow-purple-900/40 disabled:opacity-50">
            {connecting ? "Connecting…" : "Connect MetaMask"}
          </button>
        </div>
      ) : (
        <div className="space-y-4">

          {/* ── From card ─────────────────────────────────────────── */}
          <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5 space-y-4">
            <p className="text-gray-500 text-xs uppercase tracking-wider font-semibold">From</p>

            {/* Wallet info */}
            <div className="flex items-center gap-3 bg-[#0d0d0f] border border-[#1e1e22] rounded-xl px-4 py-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600
                              flex items-center justify-center text-white font-bold text-sm shrink-0">
                {wallet.address!.slice(2, 4).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-mono font-semibold truncate">
                  {shortAddr(wallet.address!)}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${wallet.isQmsNetwork ? "bg-green-400" : "bg-orange-400"}`} />
                  <p className="text-gray-500 text-xs">
                    {wallet.isQmsNetwork ? "QMS Testnet 2" : "Wrong Network"}
                  </p>
                </div>
              </div>
              <CopyButton text={wallet.address!} />
            </div>

            {/* Token selector */}
            <TokenSelector
              token={token}
              tokens={SEND_TOKENS}
              onSelect={t => { setToken(t); setAmount(""); }}
              balance={bal}
            />

            {/* Amount input */}
            <div className="bg-[#0d0d0f] border border-[#1e1e22] rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-500 text-xs">Amount</span>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600 text-xs">
                    Max: <span className="text-gray-400 font-mono">{parseFloat(bal).toFixed(4)}</span>
                  </span>
                  <button onClick={() => setAmount(bal)}
                    className="text-xs text-purple-400 hover:text-purple-300
                               bg-purple-900/20 border border-purple-800/40
                               px-2 py-0.5 rounded-lg transition-colors">
                    MAX
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number" placeholder="0.00" value={amount}
                  onChange={e => setAmount(e.target.value)}
                  className="flex-1 bg-transparent text-white text-3xl font-black font-mono
                             focus:outline-none placeholder:text-gray-700"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <TLogo token={token} size={24} />
                  <span className="text-white font-bold">{token.symbol}</span>
                </div>
              </div>
              {usdVal > 0 && (
                <p className="text-gray-600 text-xs mt-1.5">
                  ≈ ${usdVal.toFixed(4)} USD
                  {livePrice && (
                    <span className={`ml-2 ${livePrice.up ? "text-green-500" : "text-red-500"}`}>
                      ({livePrice.up ? "+" : ""}{livePrice.change24h.toFixed(2)}%)
                    </span>
                  )}
                </p>
              )}
              {amountNum > parseFloat(bal) && (
                <p className="text-red-400 text-xs mt-1.5">⚠ Insufficient balance</p>
              )}
            </div>
          </div>

          {/* ── To card ───────────────────────────────────────────── */}
          <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5 space-y-3">
            <p className="text-gray-500 text-xs uppercase tracking-wider font-semibold">To</p>

            <div className={`flex items-center gap-3 bg-[#0d0d0f] border rounded-2xl px-4 py-3
                            transition-colors ${
                              addrErr ? "border-red-800/60" :
                              isValidAddr && toAddr ? "border-green-800/60" :
                              "border-[#1e1e22] focus-within:border-purple-700/60"
                            }`}>
              <svg className={`w-5 h-5 shrink-0 ${
                addrErr ? "text-red-400" : isValidAddr && toAddr ? "text-green-400" : "text-gray-600"
              }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
              </svg>
              <input
                value={toAddr}
                onChange={e => handleAddrChange(e.target.value)}
                placeholder="0x... recipient address"
                className="flex-1 bg-transparent text-white text-sm font-mono
                           focus:outline-none placeholder:text-gray-600"
              />
              {isValidAddr && toAddr && (
                <svg className="w-4 h-4 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>

            {addrErr && <p className="text-red-400 text-xs">{addrErr}</p>}
          </div>

          {/* ── Summary card ──────────────────────────────────────── */}
          {isValidAddr && toAddr && amount && amountNum > 0 && (
            <div className="bg-[#111113] border border-[#1e1e22] rounded-2xl p-5 space-y-3">
              <p className="text-gray-500 text-xs uppercase tracking-wider font-semibold">Summary</p>
              {[
                { label: "You send",    val: `${amount} ${token.symbol}`,           color: "text-white" },
                { label: "USD value",   val: usdVal > 0 ? `~$${usdVal.toFixed(4)}` : "—", color: "text-gray-300" },
                { label: "Recipient",   val: shortAddr(toAddr),                     color: "text-cyan-400" },
                { label: "Network",     val: "QMS Testnet 2 (Chain 19480)",         color: "text-gray-400" },
                { label: "Gas fee",     val: "~0.0001 QMS",                         color: "text-gray-400" },
              ].map(r => (
                <div key={r.label} className="flex items-center justify-between
                                              border-b border-[#1e1e22] pb-3 last:border-0 last:pb-0">
                  <span className="text-gray-500 text-xs">{r.label}</span>
                  <span className={`text-xs font-semibold font-mono ${r.color}`}>{r.val}</span>
                </div>
              ))}
            </div>
          )}

          {/* ── Status messages ───────────────────────────────────── */}
          {err && (
            <div className="bg-red-950/40 border border-red-800/40 rounded-xl p-4 flex items-start gap-3">
              <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span className="text-red-400 text-sm">{err}</span>
            </div>
          )}
          {success && (
            <div className="bg-green-950/40 border border-green-800/40 rounded-xl p-4 flex items-start gap-3">
              <svg className="w-4 h-4 text-green-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-green-400 text-sm">{success}</span>
            </div>
          )}
          {txHash && (
            <div className="bg-[#111113] border border-[#1e1e22] rounded-xl p-4
                            flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-gray-500 text-xs mb-1">Transaction Hash</p>
                <p className="text-cyan-400 text-xs font-mono truncate">
                  {txHash.slice(0,18)}…{txHash.slice(-8)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <CopyButton text={txHash} />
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
                <a href={`https://testnet.qmsscan.io/tx/${txHash}`}
                  target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 bg-[#1a1a1f] border border-[#2a2a30]
                             hover:border-[#3a3a45] rounded-lg px-3 py-1.5 text-gray-400
                             hover:text-white text-xs font-medium transition-colors"
                  title="View on Explorer">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  Explorer
                </a>
              </div>
            </div>
          )}

          {/* ── Send button ───────────────────────────────────────── */}
          {!wallet.isQmsNetwork ? (
            <div className="bg-orange-950/40 border border-orange-800/40 rounded-xl p-4 text-center">
              <p className="text-orange-400 text-sm">Switch to QMS Testnet 2 to send transactions</p>
            </div>
          ) : (
            <button
              onClick={handleSend}
              disabled={!canSend}
              className="w-full py-4 rounded-2xl font-black text-base
                         bg-gradient-to-r from-orange-600 to-orange-700
                         hover:from-orange-500 hover:to-orange-600
                         text-white transition-all
                         shadow-lg shadow-orange-900/40
                         disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                  Sending…
                </span>
              ) : !amount || amountNum <= 0 ? (
                "Enter Amount"
              ) : !toAddr ? (
                "Enter Recipient Address"
              ) : addrErr ? (
                "Invalid Address"
              ) : amountNum > parseFloat(bal) ? (
                "Insufficient Balance"
              ) : (
                `Send ${amount} ${token.symbol} →`
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
