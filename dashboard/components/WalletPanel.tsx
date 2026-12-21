"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  isMetaMaskAvailable,
  connectWallet,
  disconnectWallet,
  getConnectedAccounts,
  switchToQmsTestnet,
  getQmsBalance,
  validateSendParams,
  sendQmsTransaction,
  waitForTransaction,
  onAccountsChanged,
  onChainChanged,
  QMS_CHAIN_ID,
  type WalletState,
} from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";
import StatusBadge from "@/components/ui/StatusBadge";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

interface WalletPanelProps {
  onViewTx: (hash: string) => void;
}

type SendStep = "idle" | "confirm" | "sending" | "done";

function formatBalance(b: string): string {
  const n = parseFloat(b);
  if (isNaN(n)) return "0.000000";
  return n.toFixed(6);
}

export default function WalletPanel({ onViewTx }: WalletPanelProps) {
  const [wallet, setWallet]           = useState<WalletState>({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
  const [balance, setBalance]         = useState<string | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError]     = useState<string | null>(null);
  const [connecting, setConnecting]   = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [switchingNet, setSwitchingNet] = useState(false);
  const [switchError, setSwitchError]   = useState<string | null>(null);

  // Send form
  const [sendTo, setSendTo]           = useState("");
  const [sendAmount, setSendAmount]   = useState("");
  const [sendStep, setSendStep]       = useState<SendStep>("idle");
  const [sendError, setSendError]     = useState<string | null>(null);
  const [sendValidErr, setSendValidErr] = useState<string | null>(null);
  const [txHash, setTxHash]           = useState<string | null>(null);
  const [txStatus, setTxStatus]       = useState<string | null>(null);

  // Prevent double-mount effect in React Strict Mode
  const mountedRef = useRef(false);

  const fetchBalance = useCallback(async (addr: string) => {
    setBalanceLoading(true);
    setBalanceError(null);
    try {
      const b = await getQmsBalance(addr);
      setBalance(b);
    } catch {
      setBalanceError("Failed to fetch balance. Check RPC connectivity.");
    } finally {
      setBalanceLoading(false);
    }
  }, []);

  // On mount: check if already connected
  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    getConnectedAccounts().then((state) => {
      setWallet(state);
      if (state.isConnected && state.address) fetchBalance(state.address);
    });
  }, [fetchBalance]);

  // Listen for MetaMask account / chain changes
  useEffect(() => {
    const offAccounts = onAccountsChanged((accounts) => {
      if (accounts.length === 0) {
        setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
        setBalance(null);
      } else {
        getConnectedAccounts().then((state) => {
          setWallet(state);
          if (state.address) fetchBalance(state.address);
        });
      }
    });
    const offChain = onChainChanged(() => {
      getConnectedAccounts().then((state) => {
        setWallet(state);
        if (state.address) fetchBalance(state.address);
      });
    });
    return () => { offAccounts(); offChain(); };
  }, [fetchBalance]);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    try {
      const state = await connectWallet();
      setWallet(state);
      if (state.address) fetchBalance(state.address);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection failed.";
      // User rejected = code 4001
      if (msg.includes("4001") || msg.toLowerCase().includes("rejected") || msg.toLowerCase().includes("denied")) {
        setConnectError("Connection request rejected. Please approve in MetaMask.");
      } else {
        setConnectError(msg);
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnectWallet();
    setWallet({ isConnected: false, address: null, chainId: null, isQmsNetwork: false });
    setBalance(null);
    setSendStep("idle");
    setTxHash(null);
    setTxStatus(null);
    setSendTo("");
    setSendAmount("");
    setSendError(null);
    setSendValidErr(null);
  };

  const handleSwitch = async () => {
    setSwitchingNet(true);
    setSwitchError(null);
    try {
      await switchToQmsTestnet();
      const state = await getConnectedAccounts();
      setWallet(state);
      if (state.address) fetchBalance(state.address);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to switch network.";
      if (msg.includes("4001") || msg.toLowerCase().includes("rejected")) {
        setSwitchError("Network switch rejected by user.");
      } else {
        setSwitchError(msg);
      }
    } finally {
      setSwitchingNet(false);
    }
  };

  const handleSendValidate = () => {
    setSendValidErr(null);
    const v = validateSendParams({ to: sendTo, amount: sendAmount }, balance ?? "0");
    if (!v.valid) { setSendValidErr(v.error ?? "Invalid input."); return; }
    setSendStep("confirm");
  };

  const handleSendConfirm = async () => {
    setSendStep("sending");
    setSendError(null);
    const result = await sendQmsTransaction({ to: sendTo, amount: sendAmount });
    if (!result.success || !result.hash) {
      setSendError(result.error ?? "Transaction failed.");
      setSendStep("confirm"); // go back to confirm so user can retry or cancel
      return;
    }
    setTxHash(result.hash);
    setTxStatus("pending");
    setSendStep("done");
    // Track receipt in background — does not block UI
    waitForTransaction(result.hash).then((status) => {
      setTxStatus(status);
      if (wallet.address) fetchBalance(wallet.address);
    });
  };

  const resetSend = () => {
    setSendTo(""); setSendAmount(""); setSendStep("idle");
    setSendError(null); setSendValidErr(null);
    setTxHash(null); setTxStatus(null);
  };

  const noMetaMask = !isMetaMaskAvailable();

  return (
    <div className="space-y-5">
      <h2 className="text-white font-semibold text-lg">Wallet</h2>

      {/* MetaMask not installed */}
      {noMetaMask && (
        <div className="bg-yellow-900/20 border border-yellow-800/50 rounded-2xl p-5 flex items-start gap-3">
          <svg className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="text-yellow-400 text-sm font-medium">MetaMask not detected</p>
            <p className="text-yellow-500/70 text-xs mt-1">
              Install MetaMask to use wallet features.{" "}
              <a href="https://metamask.io" target="_blank" rel="noopener noreferrer"
                className="underline hover:text-yellow-300 transition-colors">
                metamask.io
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Connect Card */}
      {!wallet.isConnected && !noMetaMask && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-8 flex flex-col items-center text-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-700 to-pink-600 flex items-center justify-center">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <div>
            <p className="text-white font-medium">Connect your wallet</p>
            <p className="text-gray-500 text-xs mt-1">
              Connect MetaMask to view your QMS balance and send transactions.
            </p>
          </div>
          {connectError && (
            <div className="bg-red-900/20 border border-red-800/40 rounded-xl px-4 py-2.5 w-full">
              <p className="text-red-400 text-xs">{connectError}</p>
            </div>
          )}
          <button
            onClick={handleConnect}
            disabled={connecting}
            className="px-8 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
          >
            {connecting ? "Connecting…" : "Connect MetaMask"}
          </button>
        </div>
      )}

      {/* Connected Wallet */}
      {wallet.isConnected && wallet.address && (
        <>
          {/* Wallet Overview */}
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
                  <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                </div>
                <h3 className="text-white font-medium">Wallet Overview</h3>
                <StatusBadge status="success" />
              </div>
              <button
                onClick={handleDisconnect}
                className="text-xs text-gray-500 hover:text-red-400 border border-[#2a2a30] hover:border-red-800/50 px-3 py-1.5 rounded-lg transition-colors"
              >
                Disconnect
              </button>
            </div>

            <div className="divide-y divide-[#1f1f24]">
              {/* Address */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-3">
                <span className="text-gray-500 text-xs w-28 shrink-0">Address</span>
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="text-cyan-400 font-mono text-sm truncate">{wallet.address}</span>
                  <CopyButton text={wallet.address} />
                </div>
              </div>

              {/* Network */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-3">
                <span className="text-gray-500 text-xs w-28 shrink-0">Network</span>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${wallet.isQmsNetwork ? "bg-green-400" : "bg-red-400"}`} />
                  <span className={`text-sm ${wallet.isQmsNetwork ? "text-green-400" : "text-red-400"}`}>
                    {wallet.isQmsNetwork
                      ? `QMS Testnet (Chain ${wallet.chainId})`
                      : `Wrong network (Chain ${wallet.chainId})`}
                  </span>
                </div>
              </div>

              {/* QMS Balance */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-3">
                <span className="text-gray-500 text-xs w-28 shrink-0">QMS Balance</span>
                <div className="flex items-center gap-3">
                  {balanceLoading ? (
                    <LoadingSkeleton lines={1} className="w-32" />
                  ) : balanceError ? (
                    <span className="text-red-400 text-sm">{balanceError}</span>
                  ) : (
                    <span className="text-white font-bold text-xl">
                      {balance !== null ? formatBalance(balance) : "—"}
                      <span className="text-gray-500 text-sm font-normal ml-1.5">QMS</span>
                    </span>
                  )}
                  <button
                    onClick={() => wallet.address && fetchBalance(wallet.address)}
                    disabled={balanceLoading}
                    title="Refresh balance"
                    className="text-gray-500 hover:text-white transition-colors disabled:opacity-40"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Wrong Network Warning + Switch */}
          {!wallet.isQmsNetwork && (
            <div className="bg-red-900/20 border border-red-800/50 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="text-red-400 text-sm font-medium">Wrong Network</p>
                  <p className="text-red-400/60 text-xs mt-0.5">
                    Switch to QMS Testnet (Chain ID: {QMS_CHAIN_ID}) to send transactions and view balance.
                  </p>
                  {switchError && <p className="text-red-300 text-xs mt-1">{switchError}</p>}
                </div>
              </div>
              <button
                onClick={handleSwitch}
                disabled={switchingNet}
                className="shrink-0 text-xs text-white bg-red-700/60 hover:bg-red-700/80 border border-red-700 px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
              >
                {switchingNet ? "Switching…" : "Switch to QMS Testnet"}
              </button>
            </div>
          )}

          {/* Send Transaction — only on correct network */}
          {wallet.isQmsNetwork && (
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
                  <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </div>
                <h3 className="text-white font-medium">Send QMS</h3>
              </div>

              {/* Irreversible warning */}
              <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 mb-5 flex items-start gap-2">
                <svg className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-yellow-400/80 text-xs">
                  Transactions on QMS Testnet are irreversible. Verify the recipient address and amount before confirming.
                </p>
              </div>

              {/* STEP: done */}
              {sendStep === "done" && txHash && (
                <div className="space-y-4">
                  <div className="bg-green-900/20 border border-green-800/40 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <p className="text-green-400 text-sm font-medium">Transaction Submitted</p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
                      <span className="text-gray-500 text-xs w-16 shrink-0 pt-0.5">TX Hash</span>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-cyan-400 font-mono text-xs break-all">{txHash}</span>
                        <CopyButton text={txHash} />
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-gray-500 text-xs w-16 shrink-0">Status</span>
                      <StatusBadge status={txStatus ?? "pending"} />
                      {txStatus === "pending" && (
                        <span className="text-gray-600 text-xs">Waiting for confirmation…</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => onViewTx(txHash)}
                      className="flex-1 py-2.5 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white hover:bg-[#2a2a30] transition-colors"
                    >
                      View in Explorer
                    </button>
                    <button
                      onClick={resetSend}
                      className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 transition-all"
                    >
                      New Transaction
                    </button>
                  </div>
                </div>
              )}

              {/* STEP: confirm / sending */}
              {(sendStep === "confirm" || sendStep === "sending") && (
                <div className="space-y-4">
                  <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-4 space-y-3">
                    <p className="text-white text-sm font-medium">Confirm Transaction</p>
                    <div className="flex justify-between items-start gap-4">
                      <span className="text-gray-500 text-xs shrink-0">To</span>
                      <span className="text-gray-300 font-mono text-xs break-all text-right">{sendTo}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500 text-xs">Amount</span>
                      <span className="text-cyan-400 font-semibold text-sm">{sendAmount} QMS</span>
                    </div>
                  </div>
                  {sendError && (
                    <div className="bg-red-900/20 border border-red-800/40 rounded-xl px-4 py-2.5">
                      <p className="text-red-400 text-xs">{sendError}</p>
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button
                      onClick={() => { setSendStep("idle"); setSendError(null); }}
                      disabled={sendStep === "sending"}
                      className="flex-1 py-2.5 rounded-lg bg-[#1f1f24] text-gray-400 text-sm hover:text-white disabled:opacity-40 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSendConfirm}
                      disabled={sendStep === "sending"}
                      className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
                    >
                      {sendStep === "sending" ? "Waiting for signature…" : "Confirm & Sign"}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP: idle — input form */}
              {sendStep === "idle" && (
                <div className="space-y-4">
                  <div>
                    <label className="text-gray-500 text-xs block mb-1.5">Recipient Address</label>
                    <input
                      type="text"
                      value={sendTo}
                      onChange={(e) => { setSendTo(e.target.value); setSendValidErr(null); }}
                      onKeyDown={(e) => { if (e.key === "Enter") handleSendValidate(); }}
                      placeholder="0x..."
                      className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 font-mono transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-gray-500 text-xs block mb-1.5">Amount (QMS)</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={sendAmount}
                        onChange={(e) => { setSendAmount(e.target.value); setSendValidErr(null); }}
                        placeholder="0.0"
                        min="0"
                        step="any"
                        className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors pr-16"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xs pointer-events-none">QMS</span>
                    </div>
                    {balance !== null && (
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-gray-600 text-xs">
                          Available: {formatBalance(balance)} QMS
                        </span>
                        <button
                          onClick={() => {
                            const max = parseFloat(balance) * 0.999; // leave tiny gas buffer
                            setSendAmount(max.toFixed(8));
                            setSendValidErr(null);
                          }}
                          className="text-purple-400 hover:text-purple-300 text-xs transition-colors"
                        >
                          Max
                        </button>
                      </div>
                    )}
                  </div>
                  {sendValidErr && (
                    <div className="bg-red-900/20 border border-red-800/40 rounded-xl px-4 py-2.5">
                      <p className="text-red-400 text-xs">{sendValidErr}</p>
                    </div>
                  )}
                  <button
                    onClick={handleSendValidate}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 transition-all"
                  >
                    Review Transaction
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Token Balances note */}
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-white font-medium">Token Balances</h3>
            </div>
            <div className="divide-y divide-[#1f1f24]">
              {/* Native QMS */}
              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-pink-500 flex items-center justify-center text-white text-xs font-bold">Q</div>
                  <div>
                    <p className="text-white text-sm font-medium">QMS</p>
                    <p className="text-gray-500 text-xs">Native · QMS Testnet</p>
                  </div>
                </div>
                <div className="text-right">
                  {balanceLoading ? (
                    <LoadingSkeleton lines={1} className="w-20" />
                  ) : (
                    <p className="text-white font-semibold text-sm">
                      {balance !== null ? formatBalance(balance) : "—"} QMS
                    </p>
                  )}
                </div>
              </div>
              {/* ERC-20 placeholder */}
              <div className="py-4 flex items-center gap-2">
                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-gray-600 text-xs">
                  ERC-20 token balances will appear here once token contract addresses are configured.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
