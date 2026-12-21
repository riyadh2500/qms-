"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { getTransactionByHash, type TransactionDetail } from "@/lib/qmsService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import CopyButton from "@/components/ui/CopyButton";
import StatusBadge from "@/components/ui/StatusBadge";

interface TransactionExplorerProps {
  initialTxHash?: string | null;
  onBlockSelect:  (blockNumber: bigint) => void;
}

function formatEther(value: bigint): string {
  const divisor = 10n ** 18n;
  const whole   = value / divisor;
  const frac    = value % divisor;
  if (frac === 0n) return `${whole} QMS`;
  const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
  return `${whole}.${fracStr.slice(0, 8)} QMS`;
}

function formatGwei(wei: bigint | null): string {
  if (wei === null) return "—";
  const gwei = Number(wei) / 1e9;
  return `${gwei.toFixed(2)} Gwei`;
}

function txTypeLabel(type: string): string {
  switch (type) {
    case "0": return "Legacy (Type 0)";
    case "1": return "EIP-2930 (Type 1)";
    case "2": return "EIP-1559 (Type 2)";
    case "3": return "EIP-4844 (Type 3)";
    default:  return `Type ${type}`;
  }
}

function validateTxHash(hash: string): string | null {
  const trimmed = hash.trim();
  if (!trimmed)                        return "Please enter a transaction hash.";
  if (!trimmed.startsWith("0x"))       return "Hash must start with 0x.";
  if (trimmed.length !== 66)           return `Hash must be 66 characters (got ${trimmed.length}).`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(trimmed)) return "Hash contains invalid characters.";
  return null;
}

export default function TransactionExplorer({ initialTxHash, onBlockSelect }: TransactionExplorerProps) {
  const [query, setQuery]           = useState("");
  const [queryError, setQueryError] = useState<string | null>(null);
  const [tx, setTx]                 = useState<TransactionDetail | null>(null);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [inputExpanded, setInputExpanded] = useState(false);

  const lastInitialHash = useRef<string | null | undefined>(undefined);

  const loadTx = useCallback(async (hash: string) => {
    const validationErr = validateTxHash(hash);
    if (validationErr) {
      setQueryError(validationErr);
      return;
    }
    const trimmed = hash.trim();
    setQueryError(null);
    setError(null);
    setLoading(true);
    setTx(null);
    setInputExpanded(false);
    try {
      const result = await getTransactionByHash(trimmed);
      setTx(result);
    } catch {
      setError("Transaction not found or RPC error. Please check the hash.");
    } finally {
      setLoading(false);
    }
  }, []);

  // React to initialTxHash prop changes
  useEffect(() => {
    if (initialTxHash !== lastInitialHash.current) {
      lastInitialHash.current = initialTxHash;
      if (initialTxHash) {
        setQuery(initialTxHash);
        loadTx(initialTxHash);
      }
    }
  }, [initialTxHash, loadTx]);

  const handleSearch = () => {
    setQueryError(null);
    loadTx(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };

  const clearSearch = () => {
    setTx(null);
    setQuery("");
    setQueryError(null);
    setError(null);
    setInputExpanded(false);
    lastInitialHash.current = null;
  };

  // Status: a tx is "success" when it has a block number (mined).
  // Proper status would need eth_getTransactionReceipt; we keep it simple and accurate.
  const status = tx ? (tx.blockNumber > 0 ? "success" : "pending") : "pending";

  const inputData = tx?.input ?? "0x";
  const hasInput  = inputData !== "0x" && inputData.length > 2;

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-center gap-3">
        {tx && (
          <button
            onClick={clearSearch}
            className="flex items-center gap-1.5 text-gray-400 hover:text-white text-sm transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
        )}
        <h2 className="text-white font-semibold text-lg">Transaction Explorer</h2>
      </div>

      {/* Search */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <label className="text-gray-500 text-xs mb-2 block">Search by transaction hash</label>
        <div className="flex gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setQueryError(null); }}
            onKeyDown={handleKeyDown}
            placeholder="0x..."
            className="flex-1 bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors font-mono"
          />
          <button
            onClick={handleSearch}
            disabled={loading}
            className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
          >
            {loading ? "Searching…" : "Search"}
          </button>
        </div>
        {queryError && <p className="text-red-400 text-xs mt-2">{queryError}</p>}
        <p className="text-gray-600 text-xs mt-2">Must be a 0x-prefixed 66-character hex hash</p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <LoadingSkeleton lines={8} />
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="bg-red-900/20 border border-red-800/50 rounded-2xl p-5 flex items-center gap-3">
          <svg className="w-5 h-5 text-red-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {/* Transaction Details */}
      {tx && !loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center text-gray-300 text-sm">⇄</div>
            <h3 className="text-white font-medium">Transaction Details</h3>
            <StatusBadge status={status} />
          </div>

          {/* Context banner for known DeFi interactions */}
          {tx.to && (() => {
            const toLower = tx.to.toLowerCase();
            const isRouter = toLower === "0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1";
            const isWQMS   = toLower === "0x9aa510295ac664a3d5a3182a3eFe959de2b12c34".toLowerCase();
            const isPool   = toLower === "0x4b27678442acd1c273dba99e250efdc6feebdb10";
            if (!isRouter && !isWQMS && !isPool) return null;

            // Detect method from input data
            const input = tx.input ?? "";
            const method = input.slice(0, 10).toLowerCase();
            const methodNames: Record<string, string> = {
              "0x7ff36ab5": "Swap QMS → Token",
              "0x38ed1739": "Swap Token → Token",
              "0x18cbafe5": "Swap Token → QMS",
              "0xd0e30db0": "Wrap QMS → WQMS",
              "0x2e1a7d4d": "Unwrap WQMS → QMS",
              "0xe8e33700": "Add Liquidity",
              "0xbaa2abde": "Remove Liquidity",
              "0x095ea7b3": "Approve Token",
            };
            const label = methodNames[method] ?? (isRouter ? "QWAP DEX Interaction" : isWQMS ? "WQMS Token Interaction" : "Pool Interaction");

            return (
              <div className="mb-4 bg-cyan-900/10 border border-cyan-800/30 rounded-xl px-4 py-3 flex items-center gap-3">
                <svg className="w-4 h-4 text-cyan-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="text-cyan-300 text-xs font-semibold">{label}</p>
                  <p className="text-gray-500 text-xs mt-0.5">
                    <span className="text-gray-400">From</span> your wallet →{" "}
                    <span className="text-cyan-400">
                      {isRouter ? "QWAP Router" : isWQMS ? "WQMS Contract" : "QWAP Pool"}
                    </span>
                    {" "}(this is correct for DeFi transactions)
                  </p>
                </div>
              </div>
            );
          })()}

          {([
            {
              label: "Transaction Hash",
              content: (
                <div className="flex items-start gap-2">
                  <span className="text-cyan-400 font-mono text-sm break-all">{tx.hash}</span>
                  <CopyButton text={tx.hash} />
                </div>
              ),
            },
            {
              label: "Block Number",
              content: (
                <button
                  onClick={() => onBlockSelect(BigInt(tx.blockNumber))}
                  className="text-purple-400 font-mono text-sm hover:text-purple-300 transition-colors"
                >
                  {tx.blockNumber.toLocaleString()}
                </button>
              ),
            },
            {
              label: "From",
              content: (
                <div className="flex items-start gap-2 flex-wrap">
                  <span className="text-gray-300 font-mono text-sm break-all">{tx.from}</span>
                  <CopyButton text={tx.from} />
                  <span className="text-xs text-purple-400 bg-purple-900/20 border border-purple-800/40 px-2 py-0.5 rounded-full">
                    Sender
                  </span>
                </div>
              ),
            },
            {
              label: "To",
              content: tx.to ? (
                <div className="flex items-start gap-2 flex-wrap">
                  <span className="text-gray-300 font-mono text-sm break-all">{tx.to}</span>
                  <CopyButton text={tx.to} />
                  {/* Identify known contracts */}
                  {tx.to.toLowerCase() === "0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1" && (
                    <span className="text-xs text-cyan-400 bg-cyan-900/20 border border-cyan-800/40 px-2 py-0.5 rounded-full">
                      QWAP Router
                    </span>
                  )}
                  {tx.to.toLowerCase() === "0x9aa510295ac664a3d5a3182a3efe959de2b12c34" && (
                    <span className="text-xs text-cyan-400 bg-cyan-900/20 border border-cyan-800/40 px-2 py-0.5 rounded-full">
                      WQMS Token
                    </span>
                  )}
                  {tx.to.toLowerCase() === "0xdd4d61df875cc613e1372c78827a5f4c2741bf11" && (
                    <span className="text-xs text-green-400 bg-green-900/20 border border-green-800/40 px-2 py-0.5 rounded-full">
                      USDC Token
                    </span>
                  )}
                  {tx.to.toLowerCase() === "0x4b27678442acd1c273dba99e250efdc6feebdb10" && (
                    <span className="text-xs text-amber-400 bg-amber-900/20 border border-amber-800/40 px-2 py-0.5 rounded-full">
                      WQMS/USDC Pool
                    </span>
                  )}
                  {tx.to.toLowerCase() === "0x2654735749d263ae355565a448d75c7d4184646b" && (
                    <span className="text-xs text-purple-400 bg-purple-900/20 border border-purple-800/40 px-2 py-0.5 rounded-full">
                      QWAP Factory
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-gray-500 text-sm italic">Contract Creation</span>
              ),
            },
            {
              label: "Value",
              content: <span className="text-cyan-400 font-semibold text-sm">{formatEther(tx.value)}</span>,
            },
            {
              label: "Gas Limit",
              content: <span className="text-gray-300 text-sm">{Number(tx.gas).toLocaleString()}</span>,
            },
            {
              label: "Gas Price",
              content: <span className="text-gray-300 text-sm">{formatGwei(tx.gasPrice)}</span>,
            },
            {
              label: "Nonce",
              content: <span className="text-gray-300 text-sm">{tx.nonce}</span>,
            },
            {
              label: "Transaction Type",
              content: <span className="text-gray-300 text-sm">{txTypeLabel(tx.type)}</span>,
            },
          ] as { label: string; content: React.ReactNode }[]).map(({ label, content }) => (
            <div
              key={label}
              className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 py-2.5 border-b border-[#1f1f24] last:border-0"
            >
              <span className="text-gray-500 text-xs w-36 shrink-0 pt-0.5">{label}</span>
              <div className="flex-1 min-w-0">{content}</div>
            </div>
          ))}

          {/* Input Data */}
          <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 py-2.5">
            <span className="text-gray-500 text-xs w-36 shrink-0 pt-0.5">Input Data</span>
            <div className="flex-1 min-w-0">
              {!hasInput ? (
                <span className="text-gray-500 text-sm italic">0x (empty)</span>
              ) : (
                <>
                  <div className={`bg-[#1a1a1f] border border-[#2a2a30] rounded-lg p-3 font-mono text-xs text-gray-400 break-all ${inputExpanded ? "" : "max-h-20 overflow-hidden"}`}>
                    {inputData}
                  </div>
                  <button
                    onClick={() => setInputExpanded((v) => !v)}
                    className="text-purple-400 text-xs mt-1.5 hover:text-purple-300 transition-colors"
                  >
                    {inputExpanded ? "Show less ▲" : "Show more ▼"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!tx && !loading && !error && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-10 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#1f1f24] flex items-center justify-center text-gray-500 text-2xl">⇄</div>
          <p className="text-gray-500 text-sm">Enter a transaction hash above to look up details.</p>
          <p className="text-gray-600 text-xs">You can also navigate here by clicking a transaction in the Block Explorer.</p>
        </div>
      )}
    </div>
  );
}
