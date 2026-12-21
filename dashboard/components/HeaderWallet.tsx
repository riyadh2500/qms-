"use client";
/**
 * HeaderWallet — compact wallet connect button for the top header.
 * Shows: Connect button (disconnected) | address + QMS balance + disconnect (connected)
 */
import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  connectWallet, disconnectWallet, getConnectedAccounts,
  switchToQmsTestnet, getQmsBalance,
  onAccountsChanged, onChainChanged,
  type WalletState,
} from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export default function HeaderWallet() {
  const [wallet,     setWallet]     = useState<WalletState>({
    isConnected: false, address: null, chainId: null, isQmsNetwork: false,
  });
  const [balance,    setBalance]    = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [open,       setOpen]       = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  // ── Load balance ──────────────────────────────────────────────────────────

  const loadBalance = async (addr: string) => {
    try {
      const b = await getQmsBalance(addr);
      setBalance(parseFloat(b).toFixed(4));
    } catch { setBalance(null); }
  };

  // ── On mount: check existing connection ──────────────────────────────────

  useEffect(() => {
    getConnectedAccounts().then(s => {
      setWallet(s);
      if (s.isConnected && s.address) loadBalance(s.address);
    });
  }, []);

  // ── MetaMask events ───────────────────────────────────────────────────────

  useEffect(() => {
    const c1 = onAccountsChanged(accounts => {
      if (!accounts.length) {
        setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
        setBalance(null);
      } else {
        getConnectedAccounts().then(s => {
          setWallet(s);
          if (s.address) loadBalance(s.address);
        });
      }
    });
    const c2 = onChainChanged(() => {
      getConnectedAccounts().then(s => {
        setWallet(s);
        if (s.address) loadBalance(s.address);
      });
    });
    return () => { c1?.(); c2?.(); };
  }, []);

  // ── Close dropdown on outside click ──────────────────────────────────────

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Connect ───────────────────────────────────────────────────────────────

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const s = await connectWallet();
      setWallet(s);
      if (s.address) loadBalance(s.address);
    } catch { /* user rejected */ }
    setConnecting(false);
  };

  const handleDisconnect = () => {
    disconnectWallet();
    setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
    setBalance(null);
    setOpen(false);
  };

  // ── Not connected ─────────────────────────────────────────────────────────

  if (!wallet.isConnected) {
    return (
      <button
        onClick={handleConnect}
        disabled={connecting}
        className="flex items-center gap-2 bg-gradient-to-r from-purple-700 to-purple-900
                   hover:from-purple-600 hover:to-purple-800
                   border border-purple-700/50
                   rounded-full px-4 py-1.5 text-white text-xs font-semibold
                   transition-all shadow-md shadow-purple-900/40
                   disabled:opacity-50"
      >
        {connecting ? (
          <>
            <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            Connecting…
          </>
        ) : (
          <>
            {/* MetaMask fox icon */}
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
              <path d="M21 7L13 2L5 7L3 17L12 22L21 17L21 7Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
              <path d="M12 22V12M3 17L12 12M21 17L12 12M5 7L12 12M21 7L12 12" stroke="currentColor" strokeWidth="1.5"/>
            </svg>
            Connect Wallet
          </>
        )}
      </button>
    );
  }

  // ── Connected ─────────────────────────────────────────────────────────────

  return (
    <div ref={dropRef} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className={`flex items-center gap-2.5 bg-[#111113] border rounded-full
                    px-3 py-1.5 transition-all
                    ${open
                      ? "border-purple-700/60 bg-[#1a1a1f]"
                      : "border-[#1e1e22] hover:border-purple-700/40"
                    }`}
      >
        {/* Status dot */}
        <span className="relative flex h-2 w-2 shrink-0">
          {wallet.isQmsNetwork ? (
            <>
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-40" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-400" />
            </>
          ) : (
            <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-400" />
          )}
        </span>

        {/* QMS logo */}
        <span className="relative w-4 h-4 rounded-full overflow-hidden shrink-0">
          <Image src="/tokens/qms.png" alt="QMS" fill className="object-cover" />
        </span>

        {/* Balance */}
        {balance && (
          <span className="text-white text-xs font-mono font-semibold">
            {balance} <span className="text-gray-500">QMS</span>
          </span>
        )}

        {/* Address */}
        <span className="text-gray-400 text-xs font-mono hidden sm:inline">
          {shortAddr(wallet.address!)}
        </span>

        {/* Chevron */}
        <svg className={`w-3 h-3 text-gray-500 transition-transform shrink-0 ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute right-0 top-full mt-2 w-64
                        bg-[#111113] border border-[#1e1e22] rounded-2xl
                        shadow-2xl shadow-black/60 overflow-hidden z-50">

          {/* Account info */}
          <div className="px-4 py-4 border-b border-[#1e1e22]">
            <div className="flex items-center gap-3 mb-3">
              {/* Avatar */}
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600
                              flex items-center justify-center text-white font-bold text-sm shrink-0">
                {wallet.address!.slice(2, 4).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-white text-sm font-semibold truncate">
                  {shortAddr(wallet.address!)}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${wallet.isQmsNetwork ? "bg-green-400" : "bg-orange-400"}`} />
                  <span className="text-gray-500 text-xs">
                    {wallet.isQmsNetwork ? "QMS Testnet" : "Wrong Network"}
                  </span>
                </div>
              </div>
            </div>

            {/* Full address */}
            <div className="flex items-center gap-2 bg-[#1a1a1f] rounded-xl px-3 py-2">
              <span className="text-gray-500 text-xs font-mono truncate flex-1">
                {wallet.address}
              </span>
              <CopyButton text={wallet.address!} />
            </div>
          </div>

          {/* Balances */}
          <div className="px-4 py-3 border-b border-[#1e1e22] space-y-2">
            <p className="text-gray-600 text-[10px] uppercase tracking-wider mb-2">Balance</p>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative w-5 h-5 rounded-full overflow-hidden shrink-0">
                  <Image src="/tokens/qms.png" alt="QMS" fill className="object-cover" />
                </span>
                <span className="text-gray-400 text-xs">QMS</span>
              </div>
              <span className="text-white text-xs font-mono font-semibold">
                {balance ?? "—"}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="p-2 space-y-1">
            {!wallet.isQmsNetwork && (
              <button
                onClick={() => { switchToQmsTestnet(); setOpen(false); }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl
                           text-orange-400 hover:bg-orange-900/20 text-xs font-medium transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                Switch to QMS Testnet
              </button>
            )}
            <a
              href={`https://testnet.qmsscan.io/address/${wallet.address}`}
              target="_blank" rel="noopener noreferrer"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl
                         text-gray-400 hover:text-white hover:bg-[#1a1a1f] text-xs font-medium transition-colors"
              onClick={() => setOpen(false)}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              View on Explorer
            </a>
            <button
              onClick={handleDisconnect}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl
                         text-red-400 hover:bg-red-900/20 text-xs font-medium transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Disconnect
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
