"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  getBlockByNumber,
  getBlockByHash,
  getBlockTransactions,
  getLatestBlocks,
  type BlockSummary,
  type TransactionDetail,
} from "@/lib/qmsService";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import CopyButton from "@/components/ui/CopyButton";

const TX_PAGE_SIZE = 10;

interface BlockExplorerProps {
  initialBlock?: bigint | null;
  onTxSelect:    (hash: string) => void;
  onBlockSelect: (blockNumber: bigint) => void;
}

function relativeTime(timestamp: number): string {
  const diff = Math.floor(Date.now() / 1000) - timestamp;
  if (diff < 0)    return "just now";
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString();
}

function truncateHash(hash: string | null, start = 10, end = 8): string {
  if (!hash) return "—";
  if (hash.length < start + end + 3) return hash;
  return `${hash.slice(0, start)}...${hash.slice(-end)}`;
}

function formatEther(value: bigint): string {
  const divisor = 10n ** 18n;
  const whole   = value / divisor;
  const frac    = value % divisor;
  if (frac === 0n) return `${whole} QMS`;
  const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
  return `${whole}.${fracStr.slice(0, 6)} QMS`;
}

export default function BlockExplorer({ initialBlock, onTxSelect, onBlockSelect }: BlockExplorerProps) {
  const [query, setQuery]               = useState("");
  const [queryError, setQueryError]     = useState<string | null>(null);
  const [block, setBlock]               = useState<BlockSummary | null>(null);
  const [transactions, setTransactions] = useState<TransactionDetail[]>([]);
  const [recentBlocks, setRecentBlocks] = useState<BlockSummary[]>([]);
  const [loading, setLoading]           = useState(false);
  const [recentLoading, setRecentLoading] = useState(true);
  const [error, setError]               = useState<string | null>(null);
  const [txPage, setTxPage]             = useState(0);

  // Track the last initialBlock we acted on so a stale prop change doesn't re-fire
  const lastInitialBlock = useRef<bigint | null | undefined>(undefined);

  // Load recent blocks on mount
  useEffect(() => {
    getLatestBlocks(10)
      .then(setRecentBlocks)
      .catch(() => { /* silent – error shown in main area */ })
      .finally(() => setRecentLoading(false));
  }, []);

  const loadBlock = useCallback(async (input: string | bigint) => {
    setError(null);
    setQueryError(null);
    setLoading(true);
    setBlock(null);
    setTransactions([]);
    setTxPage(0);

    try {
      let summary: BlockSummary;

      if (typeof input === "bigint") {
        summary = await getBlockByNumber(input);
      } else {
        const trimmed = input.trim();
        if (!trimmed) {
          setQueryError("Please enter a block number or hash.");
          setLoading(false);
          return;
        }
        if (trimmed.startsWith("0x") && trimmed.length === 66) {
          summary = await getBlockByHash(trimmed);
        } else {
          const num = parseInt(trimmed, 10);
          if (isNaN(num) || num < 0 || String(num) !== trimmed) {
            setQueryError("Enter a valid block number (e.g. 114350) or a 0x-prefixed 66-character hash.");
            setLoading(false);
            return;
          }
          summary = await getBlockByNumber(BigInt(num));
        }
      }

      setBlock(summary);

      if (summary.transactionCount > 0) {
        const txs = await getBlockTransactions(BigInt(summary.number));
        setTransactions(txs);
      }
    } catch {
      setError("Block not found or RPC error. Please check your input and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // React to initialBlock prop changes (navigation from other views)
  useEffect(() => {
    if (initialBlock !== lastInitialBlock.current) {
      lastInitialBlock.current = initialBlock;
      if (initialBlock != null) {
        loadBlock(initialBlock);
      }
    }
  }, [initialBlock, loadBlock]);

  const handleSearch = () => {
    setQueryError(null);
    if (!query.trim()) {
      setQueryError("Please enter a block number or hash.");
      return;
    }
    loadBlock(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };

  const clearSearch = () => {
    setBlock(null);
    setTransactions([]);
    setQuery("");
    setQueryError(null);
    setError(null);
    setTxPage(0);
    lastInitialBlock.current = null;
    onBlockSelect(0n); // reset parent's selectedBlock so re-navigation works
  };

  const totalTxPages = Math.ceil(transactions.length / TX_PAGE_SIZE);
  const pagedTxs     = transactions.slice(txPage * TX_PAGE_SIZE, (txPage + 1) * TX_PAGE_SIZE);

  const gasPercent =
    block && parseInt(block.gasLimit) > 0
      ? Math.min(100, Math.round((parseInt(block.gasUsed) / parseInt(block.gasLimit)) * 100))
      : 0;

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-center gap-3">
        {block && (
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
        <h2 className="text-white font-semibold text-lg">Block Explorer</h2>
      </div>

      {/* Search */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <label className="text-gray-500 text-xs mb-2 block">Search by block number or hash</label>
        <div className="flex gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setQueryError(null); }}
            onKeyDown={handleKeyDown}
            placeholder="e.g. 114350  or  0xabc...def"
            className="flex-1 bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors"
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
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <LoadingSkeleton lines={6} />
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

      {/* Block Details */}
      {block && !loading && (
        <>
          <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center text-gray-300 text-sm">⊡</div>
              <h3 className="text-white font-medium">Block #{block.number.toLocaleString()}</h3>
            </div>

            {([
              {
                label: "Block Hash",
                content: (
                  <div className="flex items-start gap-2">
                    <span className="text-cyan-400 font-mono text-sm break-all">{block.hash}</span>
                    <CopyButton text={block.hash} />
                  </div>
                ),
              },
              {
                label: "Parent Hash",
                content: (
                  <div className="flex items-start gap-2">
                    <button
                      onClick={() => loadBlock(block.parentHash)}
                      className="text-purple-400 font-mono text-sm hover:text-purple-300 transition-colors break-all text-left"
                    >
                      {block.parentHash}
                    </button>
                    <CopyButton text={block.parentHash} />
                  </div>
                ),
              },
              {
                label: "Timestamp",
                content: (
                  <span className="text-gray-300 text-sm">
                    {formatDate(block.timestamp)}{" "}
                    <span className="text-gray-500">({relativeTime(block.timestamp)})</span>
                  </span>
                ),
              },
              {
                label: "Transactions",
                content: <span className="text-gray-300 text-sm">{block.transactionCount}</span>,
              },
              {
                label: "Gas Used / Limit",
                content: (
                  <div className="space-y-1 w-full max-w-xs">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-300">{parseInt(block.gasUsed).toLocaleString()}</span>
                      <span className="text-gray-500">
                        {parseInt(block.gasLimit).toLocaleString()} ({gasPercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#2a2a30] overflow-hidden">
                      <div className="h-full rounded-full progress-bar" style={{ width: `${gasPercent}%` }} />
                    </div>
                  </div>
                ),
              },
              {
                label: "Miner",
                content: (
                  <div className="flex items-start gap-2">
                    <span className="text-gray-300 font-mono text-sm break-all">{block.miner}</span>
                    <CopyButton text={block.miner} />
                  </div>
                ),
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
          </div>

          {/* Transactions in this block */}
          {block.transactionCount > 0 && (
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center text-gray-300 text-sm">⇄</div>
                <h3 className="text-white font-medium">
                  Transactions ({block.transactionCount})
                </h3>
              </div>

              {transactions.length === 0 ? (
                <LoadingSkeleton lines={4} />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-gray-500 text-xs border-b border-[#1f1f24]">
                          <th className="text-left pb-2 font-medium">Hash</th>
                          <th className="text-left pb-2 font-medium">From</th>
                          <th className="text-left pb-2 font-medium">To</th>
                          <th className="text-right pb-2 font-medium">Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1f1f24]">
                        {pagedTxs.map((tx) => (
                          <tr
                            key={tx.hash}
                            onClick={() => onTxSelect(tx.hash)}
                            className="hover:bg-[#1f1f24]/50 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 pr-4">
                              <span className="text-purple-400 font-mono text-xs hover:text-purple-300">
                                {truncateHash(tx.hash)}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4">
                              <span className="text-gray-400 font-mono text-xs">
                                {truncateHash(tx.from, 8, 6)}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4">
                              <span className="text-gray-400 font-mono text-xs">
                                {tx.to ? truncateHash(tx.to, 8, 6) : <span className="italic text-gray-600">Contract Creation</span>}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              <span className="text-cyan-400 text-xs">{formatEther(tx.value)}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalTxPages > 1 && (
                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#1f1f24]">
                      <span className="text-gray-500 text-xs">
                        Page {txPage + 1} of {totalTxPages}
                      </span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setTxPage((p) => Math.max(0, p - 1))}
                          disabled={txPage === 0}
                          className="px-3 py-1.5 text-xs rounded-lg bg-[#1f1f24] text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
                        >
                          ← Prev
                        </button>
                        <button
                          onClick={() => setTxPage((p) => Math.min(totalTxPages - 1, p + 1))}
                          disabled={txPage >= totalTxPages - 1}
                          className="px-3 py-1.5 text-xs rounded-lg bg-[#1f1f24] text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {block.transactionCount === 0 && (
            <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-6 flex flex-col items-center text-center gap-2">
              <p className="text-gray-500 text-sm">This block contains no transactions.</p>
            </div>
          )}
        </>
      )}

      {/* Recent Blocks (no active search) */}
      {!block && !loading && !error && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center text-gray-300 text-sm">⊡</div>
            <h3 className="text-white font-medium">Recent Blocks</h3>
          </div>

          {recentLoading ? (
            <LoadingSkeleton lines={5} />
          ) : recentBlocks.length === 0 ? (
            <p className="text-gray-500 text-sm">No blocks loaded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs border-b border-[#1f1f24]">
                    <th className="text-left pb-2 font-medium">Block #</th>
                    <th className="text-left pb-2 font-medium">Hash</th>
                    <th className="text-right pb-2 font-medium">Txns</th>
                    <th className="text-right pb-2 font-medium">Age</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f24]">
                  {recentBlocks.map((b) => (
                    <tr
                      key={b.number}
                      onClick={() => loadBlock(BigInt(b.number))}
                      className="hover:bg-[#1f1f24]/50 cursor-pointer transition-colors group"
                    >
                      <td className="py-3 pr-4">
                        <span className="text-cyan-400 font-mono font-bold group-hover:text-purple-400 transition-colors">
                          {b.number.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="text-gray-400 font-mono text-xs">
                          {truncateHash(b.hash)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <span className={`font-medium ${b.transactionCount > 0 ? "text-purple-400" : "text-gray-500"}`}>
                          {b.transactionCount}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <span className="text-gray-500 text-xs">{relativeTime(b.timestamp)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
