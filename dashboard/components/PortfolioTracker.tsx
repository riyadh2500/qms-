"use client";
import { useState, useEffect, useCallback } from "react";
import {
  isValidEvmAddress,
  fetchAddressInfo,
  fetchAddressTransactions,
  fetchErc20Metadata,
  fetchErc20Balance,
  verifyTokenContract,
  loadTrackedAddresses,
  saveTrackedAddress,
  removeTrackedAddress,
  loadTokenRecords,
  saveTokenRecord,
  removeTokenRecord,
  type AddressInfo,
  type PortfolioTx,
  type TrackedAddress,
  type TokenRecord,
} from "@/lib/portfolioService";
import { getConnectedAccounts, type WalletState } from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

interface PortfolioTrackerProps {
  onViewTx: (txHash: string) => void;
}

interface TokenBalanceRow {
  record: TokenRecord;
  balance: string | null;
  error: string | null;
}

export default function PortfolioTracker({ onViewTx }: PortfolioTrackerProps) {
  const [addressInput, setAddressInput] = useState("");
  const [inputError, setInputError]   = useState<string | null>(null);

  const [activeAddress, setActiveAddress] = useState<string | null>(null);
  const [info, setInfo]                 = useState<AddressInfo | null>(null);
  const [txs, setTxs]                   = useState<PortfolioTx[] | null>(null);
  const [txError, setTxError]           = useState<string | null>(null);
  const [loading, setLoading]           = useState(false);

  const [tracked, setTracked]           = useState<TrackedAddress[]>([]);
  const [wallet, setWallet]             = useState<WalletState | null>(null);

  // ERC-20 imports
  const [tokenInput, setTokenInput]     = useState("");
  const [tokenError, setTokenError]     = useState<string | null>(null);
  const [importing, setImporting]       = useState(false);
  const [tokenRecords, setTokenRecords] = useState<TokenRecord[]>([]);
  const [tokenBalances, setTokenBalances] = useState<TokenBalanceRow[]>([]);
  const [tokenLoading, setTokenLoading] = useState(false);

  useEffect(() => {
    setTracked(loadTrackedAddresses());
    setTokenRecords(loadTokenRecords());
    void getConnectedAccounts().then(setWallet);
  }, []);

  const refreshTokenBalances = useCallback(async (holder: string) => {
    const records = loadTokenRecords();
    if (records.length === 0) { setTokenBalances([]); return; }
    setTokenLoading(true);
    try {
      const rows = await Promise.all(records.map(async r => {
        try {
          const balance = await fetchErc20Balance(r, holder);
          return { record: r, balance, error: null } as TokenBalanceRow;
        } catch (e) {
          return { record: r, balance: null, error: e instanceof Error ? e.message : String(e) } as TokenBalanceRow;
        }
      }));
      setTokenBalances(rows);
    } finally {
      setTokenLoading(false);
    }
  }, []);

  const loadAddress = useCallback(async (address: string, track = true) => {
    const normalized = address.trim();
    if (!isValidEvmAddress(normalized)) {
      setInputError("Invalid EVM address — expected a 0x… 40-hex-character address.");
      return;
    }
    setInputError(null);
    setActiveAddress(normalized);
    setLoading(true); setInfo(null); setTxs(null); setTxError(null);
    try {
      if (track) setTracked(saveTrackedAddress({ address: normalized, addedAt: Date.now() }));
      const [addrInfo, txList] = await Promise.all([
        fetchAddressInfo(normalized),
        fetchAddressTransactions(normalized).catch(e => { setTxError(e instanceof Error ? e.message : String(e)); return null; }),
      ]);
      setInfo(addrInfo);
      setTxs(txList);
    } catch (e) {
      setInputError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
    // Refresh ERC-20 balances for the newly active address
    void refreshTokenBalances(normalized);
  }, []);

  const connectWallet = async () => {
    try {
      const state = await getConnectedAccounts();
      setWallet(state);
      if (state.isConnected && state.address) {
        await loadAddress(state.address);
      }
    } catch (e) {
      setInputError(e instanceof Error ? e.message : String(e));
    }
  };

  const importToken = async () => {
    const normalized = tokenInput.trim();
    setTokenError(null);
    if (!isValidEvmAddress(normalized)) { setTokenError("Invalid token contract address."); return; }
    setImporting(true);
    try {
      // Verify: deployed code + readable ERC-20 metadata before import
      const [verification, meta] = await Promise.all([
        verifyTokenContract(normalized),
        fetchErc20Metadata(normalized).catch(() => null),
      ]);
      if (verification.codePresent === false) { setTokenError("No contract bytecode at this address — not a token contract."); return; }
      if (!meta) { setTokenError("Address did not return readable ERC-20 name/symbol/decimals."); return; }

      const record: TokenRecord = {
        address: normalized,
        name:     meta.name,
        symbol:   meta.symbol,
        decimals: meta.decimals,
        importedAt: Date.now(),
        manual:   true,
      };
      setTokenRecords(saveTokenRecord(record));
      setTokenInput("");
      if (activeAddress) void refreshTokenBalances(activeAddress);
    } catch (e) {
      setTokenError(e instanceof Error ? e.message : String(e));
    } finally {
      setImporting(false);
    }
  };

  const handleRemoveToken = (address: string) => {
    setTokenRecords(removeTokenRecord(address));
    setTokenBalances(prev => prev.filter(r => r.record.address !== address));
  };

  const handleRemoveTracked = (address: string) => {
    setTracked(removeTrackedAddress(address));
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">Portfolio Tracker</h2>
        <p className="text-gray-600 text-xs mt-0.5">Address balances, transaction history and ERC-20 balances on QMS Testnet</p>
      </div>

      {/* Address entry */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label className="text-gray-500 text-xs block mb-1.5">EVM Address</label>
            <input type="text" value={addressInput} onChange={e => { setAddressInput(e.target.value); setInputError(null); }}
              onKeyDown={e => { if (e.key === "Enter") void loadAddress(addressInput); }}
              placeholder="0x…"
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700 transition-colors" />
          </div>
          <div className="flex items-end gap-2">
            <button onClick={() => void loadAddress(addressInput)}
              className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 transition-all">
              Track Address
            </button>
            <button onClick={() => void connectWallet()}
              className="px-4 py-2.5 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white transition-colors whitespace-nowrap">
              Use Connected Wallet
            </button>
          </div>
        </div>
        {inputError && <p className="text-red-400 text-xs">{inputError}</p>}
        {wallet && (
          <p className="text-gray-600 text-xs">
            {wallet.isConnected
              ? <>Wallet connected: <span className="text-cyan-400 font-mono">{wallet.address?.slice(0, 12)}…</span>{wallet.isQmsNetwork ? " · QMS Testnet" : " · not on QMS network"}</>
              : "No wallet connected — MetaMask detection only, no keys are ever requested."}
          </p>
        )}
      </div>

      {/* Saved addresses */}
      {tracked.length > 0 && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest mb-2">Saved Tracked Addresses (this browser)</p>
          <div className="flex flex-wrap gap-2">
            {tracked.map(t => (
              <div key={t.address} className="flex items-center gap-1.5 bg-[#1a1a1f] border border-[#2a2a30] rounded-lg pl-3 pr-1.5 py-1.5">
                <button onClick={() => void loadAddress(t.address, false)}
                  className={`text-xs font-mono transition-colors ${activeAddress?.toLowerCase() === t.address.toLowerCase() ? "text-purple-300" : "text-gray-300 hover:text-white"}`}>
                  {t.address.slice(0, 8)}…{t.address.slice(-6)}
                </button>
                <button onClick={() => handleRemoveTracked(t.address)} className="text-gray-600 hover:text-red-400 text-xs px-1">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Address info */}
      {loading && <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5"><LoadingSkeleton lines={4} /></div>}

      {info && !loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Address Information</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-[#1a1a1f] rounded-xl p-3">
              <p className="text-gray-500 text-xs mb-1">Native Balance</p>
              <p className="text-green-400 text-sm font-mono">{Number(info.balanceQms).toLocaleString(undefined, { maximumFractionDigits: 6 })} QMS</p>
            </div>
            <div className="bg-[#1a1a1f] rounded-xl p-3">
              <p className="text-gray-500 text-xs mb-1">Transactions</p>
              <p className="text-white text-sm font-mono">{info.txCount?.toLocaleString() ?? "—"}</p>
            </div>
            <div className="bg-[#1a1a1f] rounded-xl p-3">
              <p className="text-gray-500 text-xs mb-1">Account Type</p>
              <p className="text-white text-sm">{info.isContract === true ? "Contract" : info.isContract === false ? "EOA" : "unknown"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-cyan-400 text-xs font-mono break-all">{info.address}</span>
            <CopyButton text={info.address} />
            <a href={info.blockscoutUrl} target="_blank" rel="noopener noreferrer"
              className="text-xs text-purple-400 hover:text-purple-300 ml-auto">QMSScan ↗</a>
          </div>
        </div>
      )}

      {/* Transaction history */}
      {activeAddress && !loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest mb-3">Transaction History (latest from explorer)</p>
          {txError && <p className="text-red-400 text-xs mb-2">{txError}</p>}
          {!txs ? (
            <p className="text-gray-600 text-xs">History unavailable{txError ? "" : " — explorer API returned no data."}</p>
          ) : txs.length === 0 ? (
            <p className="text-gray-600 text-xs">No transactions indexed for this address.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-500 border-b border-[#1f1f24]">
                    <th className="text-left pb-2 font-medium pr-3">Direction</th>
                    <th className="text-left pb-2 font-medium pr-3">Tx Hash</th>
                    <th className="text-left pb-2 font-medium pr-3">Block</th>
                    <th className="text-left pb-2 font-medium pr-3">Value (QMS)</th>
                    <th className="text-left pb-2 font-medium pr-3">Method</th>
                    <th className="text-left pb-2 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f24]">
                  {txs.map(t => (
                    <tr key={t.hash} className="hover:bg-[#1f1f24]/30">
                      <td className="py-2 pr-3">
                        <span className={`px-1.5 py-0.5 rounded-full border text-xs ${t.direction === "in" ? "bg-green-900/30 text-green-400 border-green-800/40" : "bg-orange-900/30 text-orange-400 border-orange-800/40"}`}>
                          {t.direction === "in" ? "← in" : "out →"}
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        <button onClick={() => onViewTx(t.hash)} className="text-purple-400 hover:text-purple-300 font-mono">{t.hash.slice(0, 12)}… ↗</button>
                      </td>
                      <td className="py-2 pr-3 text-gray-300 font-mono">{t.blockNumber?.toLocaleString() ?? "—"}</td>
                      <td className="py-2 pr-3 text-cyan-400 font-mono">{Number(t.valueQms).toLocaleString(undefined, { maximumFractionDigits: 6 })}</td>
                      <td className="py-2 pr-3 text-gray-500 font-mono truncate max-w-[10rem]">{t.method ?? "—"}</td>
                      <td className="py-2 text-gray-600">{t.timestamp.replace("T", " ").slice(0, 19)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ERC-20 token imports */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
        <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">ERC-20 Token Balances</p>

        <div className="flex flex-col sm:flex-row gap-2">
          <input type="text" value={tokenInput} onChange={e => { setTokenInput(e.target.value); setTokenError(null); }}
            placeholder="Token contract address (0x…)"
            className="flex-1 bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-700 transition-colors" />
          <button onClick={() => void importToken()} disabled={importing || !activeAddress}
            className="px-4 py-2 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap">
            {importing ? "Verifying…" : activeAddress ? "Import Token" : "Track an address first"}
          </button>
        </div>
        {tokenError && <p className="text-red-400 text-xs">{tokenError}</p>}

        <p className="text-gray-500 text-xs leading-relaxed">
          Only tokens with deployed bytecode and readable name/symbol/decimals are imported and displayed. Imported tokens are
          <strong className="text-gray-300"> manually imported records</strong>, not a verified global token registry.
          Balances are read via the standard ERC-20 ABI (balanceOf / decimals). No token prices are shown and no USD total is computed —
          no verified price source exists for QMS Testnet tokens.
        </p>

        {tokenLoading && <LoadingSkeleton lines={2} />}

        {tokenBalances.length > 0 && !tokenLoading && (
          <div className="space-y-2">
            {tokenBalances.map(row => (
              <div key={row.record.address} className="bg-[#1a1a1f] rounded-xl p-3 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-white text-sm font-medium">
                    {row.record.symbol} <span className="text-gray-500 text-xs">· {row.record.name}</span>
                    <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-yellow-900/30 text-yellow-400 border border-yellow-800/40">manually imported</span>
                  </p>
                  <p className="text-gray-500 text-xs font-mono truncate">{row.record.address}</p>
                </div>
                <div className="text-right">
                  {row.error ? (
                    <p className="text-red-400 text-xs max-w-xs">{row.error}</p>
                  ) : (
                    <p className="text-cyan-400 text-sm font-mono">{Number(row.balance ?? 0).toLocaleString(undefined, { maximumFractionDigits: 6 })} {row.record.symbol}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <CopyButton text={row.record.address} />
                  <button onClick={() => handleRemoveToken(row.record.address)} className="text-gray-600 hover:text-red-400 text-xs px-1">✕</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tokenRecords.length > 0 && tokenBalances.length === 0 && !tokenLoading && (
          <p className="text-gray-600 text-xs">{tokenRecords.length} token record{tokenRecords.length === 1 ? "" : "s"} saved — balances load when an address is tracked.</p>
        )}
      </div>

      {/* Security note */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-3">
        <p className="text-gray-500 text-xs">
          This tracker only reads public chain data via RPC and the explorer API. Private keys and seed phrases are never requested,
          and localStorage holds tracked addresses and imported token records only — no secrets.
        </p>
      </div>
    </div>
  );
}
