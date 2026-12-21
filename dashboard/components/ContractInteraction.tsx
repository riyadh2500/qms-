"use client";
import { useState, useCallback } from "react";
import {
  callContractRead,
  callContractWrite,
  estimateGas,
  loadContractLibrary,
  type AbiItem,
  type AbiParam,
} from "@/lib/contractService";
import { getConnectedAccounts } from "@/lib/walletService";
import { logInteraction } from "@/lib/contractAnalyticsService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import { isAddress } from "viem";

function isReadFn(item: AbiItem) {
  return item.type === "function" && (item.stateMutability === "view" || item.stateMutability === "pure");
}
function isWriteFn(item: AbiItem) {
  return item.type === "function" && item.stateMutability !== "view" && item.stateMutability !== "pure";
}

function FnCard({ fn, onCall, loading }: { fn: AbiItem; onCall: (fn: AbiItem, args: string[], value: string) => void; loading: boolean }) {
  const [args, setArgs] = useState<string[]>(Array(fn.inputs?.length ?? 0).fill(""));
  const [value, setValue] = useState("0");
  const isRead = isReadFn(fn);

  return (
    <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className={`text-xs px-2 py-0.5 rounded-full border ${isRead ? "bg-cyan-900/30 text-cyan-400 border-cyan-800/40" : "bg-orange-900/30 text-orange-400 border-orange-800/40"}`}>
          {isRead ? "read" : fn.stateMutability === "payable" ? "payable" : "write"}
        </span>
        <span className="text-white text-sm font-mono font-medium">{fn.name}</span>
        {fn.outputs && fn.outputs.length > 0 && (
          <span className="text-gray-600 text-xs ml-auto">→ {fn.outputs.map((o: AbiParam) => o.type).join(", ")}</span>
        )}
      </div>
      {fn.inputs?.map((input: AbiParam, i) => (
        <div key={i}>
          <label className="text-gray-500 text-xs block mb-1">{input.name || `param${i}`} ({input.type})</label>
          <input type="text" value={args[i]} onChange={e => { const a = [...args]; a[i] = e.target.value; setArgs(a); }}
            placeholder={input.type}
            className="w-full bg-[#161618] border border-[#1f1f24] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-700 transition-colors" />
        </div>
      ))}
      {fn.stateMutability === "payable" && (
        <div>
          <label className="text-gray-500 text-xs block mb-1">Value (QMS)</label>
          <input type="text" value={value} onChange={e => setValue(e.target.value)} placeholder="0.0"
            className="w-full bg-[#161618] border border-[#1f1f24] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-700" />
        </div>
      )}
      <button onClick={() => onCall(fn, args, value)} disabled={loading}
        className={`w-full py-2 rounded-lg text-xs font-medium disabled:opacity-50 transition-all ${
          isRead
            ? "bg-cyan-900/30 text-cyan-400 hover:bg-cyan-900/50 border border-cyan-800/40"
            : "bg-gradient-to-r from-purple-700 to-purple-900 text-white hover:from-purple-600 hover:to-purple-800"
        }`}>
        {loading ? "Calling…" : isRead ? "Call (read)" : "Execute (write)"}
      </button>
    </div>
  );
}

interface ContractInteractionProps {
  /** Pre-filled contract address (e.g. navigated from Deployed Contracts / Contract Analytics). */
  initialAddress?: string;
  /** Pre-filled parsed ABI accompanying initialAddress. */
  initialAbi?: AbiItem[];
}

export default function ContractInteraction({ initialAddress, initialAbi }: ContractInteractionProps) {
  const [contractAddr, setContractAddr]   = useState(initialAddress ?? "");
  const [abiInput, setAbiInput]           = useState(initialAddress && initialAbi && initialAbi.length > 0 ? JSON.stringify(initialAbi, null, 2) : "");
  const [abi, setAbi]                     = useState<AbiItem[] | null>(initialAddress && initialAbi && initialAbi.length > 0 ? initialAbi : null);
  const [abiError, setAbiError]           = useState<string | null>(null);
  const [addrError, setAddrError]         = useState<string | null>(null);
  const [results, setResults]             = useState<Map<string, { success: boolean; data: unknown; loading: boolean }>>(new Map());
  const [activeTab, setActiveTab]         = useState<"read" | "write">("read");
  const [gasEst, setGasEst]               = useState<string | null>(null);
  const library = loadContractLibrary();

  const handleParseAbi = useCallback(() => {
    setAbiError(null);
    try {
      const parsed = JSON.parse(abiInput.trim()) as AbiItem[];
      if (!Array.isArray(parsed)) throw new Error("ABI must be a JSON array.");
      setAbi(parsed);
    } catch (e) {
      setAbiError(e instanceof Error ? e.message : "Invalid JSON");
    }
  }, [abiInput]);

  const handleLoadFromLibrary = (contract: ReturnType<typeof loadContractLibrary>[0]) => {
    setContractAddr(contract.address);
    setAbiInput(JSON.stringify(contract.abi, null, 2));
    setAbi(contract.abi);
    setAbiError(null); setAddrError(null);
  };

  const handleCall = useCallback(async (fn: AbiItem, args: string[], value: string) => {
    if (!fn.name) return;
    if (!isAddress(contractAddr)) { setAddrError("Invalid contract address."); return; }
    if (!abi) return;

    const key = `${fn.name}-${Date.now()}`;
    setResults(prev => new Map(prev).set(key, { success: false, data: null, loading: true }));

    const parsedArgs = (fn.inputs ?? []).map((input: AbiParam, i: number) => {
      const v = args[i] ?? "";
      if (input.type.startsWith("uint") || input.type.startsWith("int")) {
        try { return BigInt(v || "0"); } catch { return 0n; }
      }
      if (input.type === "bool") return v.toLowerCase() === "true";
      if (input.type.includes("[]")) { try { return JSON.parse(v || "[]"); } catch { return []; } }
      return v;
    });

    try {
      if (isReadFn(fn)) {
        const r = await callContractRead(contractAddr, abi, fn.name, parsedArgs);
        setResults(prev => new Map(prev).set(key, { success: r.success, data: r.error ?? r.data, loading: false }));
        logInteraction({ contractAddress: contractAddr, functionName: fn.name, kind: "read", success: r.success, txHash: null });
      } else {
        const walletState = await getConnectedAccounts();
        if (!walletState.address) { setResults(prev => new Map(prev).set(key, { success: false, data: "Connect wallet first.", loading: false })); return; }
        const valueWei = fn.stateMutability === "payable" ? BigInt(Math.round(parseFloat(value || "0") * 1e18)) : 0n;
        const r = await callContractWrite(contractAddr, abi, fn.name, parsedArgs, walletState.address, valueWei);
        setResults(prev => new Map(prev).set(key, { success: r.success, data: r.error ?? r.data, loading: false }));
        logInteraction({ contractAddress: contractAddr, functionName: fn.name, kind: "write", success: r.success, txHash: typeof r.data === "string" ? r.data : null });
      }
    } catch (e) {
      setResults(prev => new Map(prev).set(key, { success: false, data: e instanceof Error ? e.message : String(e), loading: false }));
    }
  }, [contractAddr, abi]);

  const handleEstimateGas = async () => {
    if (!contractAddr || !abi) return;
    const est = await estimateGas({ to: contractAddr });
    setGasEst(`Gas: ${est.gasLimit} · ${est.gasPriceGwei} Gwei · ~${est.estimatedCostQms} QMS`);
  };

  const readFns  = abi?.filter(isReadFn)  ?? [];
  const writeFns = abi?.filter(isWriteFn) ?? [];
  const resultEntries = Array.from(results.entries()).reverse().slice(0, 10);

  return (
    <div className="space-y-5">
      <h2 className="text-white font-semibold text-lg">Contract Interaction</h2>

      {/* Library quick-load */}
      {library.length > 0 && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-4">
          <p className="text-gray-500 text-xs mb-2">Load from Deployed Contracts</p>
          <div className="flex flex-wrap gap-2">
            {library.slice(0, 5).map(c => (
              <button key={c.id} onClick={() => handleLoadFromLibrary(c)}
                className="text-xs px-3 py-1.5 rounded-lg bg-[#1a1a1f] border border-[#2a2a30] text-gray-300 hover:text-white hover:border-purple-700 transition-colors">
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Address + ABI input */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Contract Address</label>
          <input type="text" value={contractAddr} onChange={e => { setContractAddr(e.target.value); setAddrError(null); }}
            placeholder="0x..."
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-700 transition-colors" />
          {addrError && <p className="text-red-400 text-xs mt-1">{addrError}</p>}
        </div>
        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Contract ABI (JSON)</label>
          <textarea value={abiInput} onChange={e => setAbiInput(e.target.value)} rows={5}
            placeholder='[{"type":"function","name":"get","inputs":[],"outputs":[{"type":"uint256"}],"stateMutability":"view"}]'
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-purple-700 transition-colors resize-none" />
          {abiError && <p className="text-red-400 text-xs mt-1">{abiError}</p>}
        </div>
        <div className="flex gap-3">
          <button onClick={handleParseAbi} className="flex-1 py-2 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 transition-all">
            Load Contract
          </button>
          <button onClick={handleEstimateGas} disabled={!contractAddr || !abi} className="px-4 py-2 rounded-lg bg-[#1f1f24] text-gray-400 text-xs hover:text-white disabled:opacity-40 transition-colors">
            Est. Gas
          </button>
        </div>
        {gasEst && <p className="text-cyan-400 text-xs">{gasEst}</p>}
      </div>

      {/* Functions */}
      {abi && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl overflow-hidden">
          <div className="flex border-b border-[#1f1f24]">
            <button onClick={() => setActiveTab("read")} className={`flex-1 py-2.5 text-xs font-medium transition-colors ${activeTab === "read" ? "text-cyan-400 border-b-2 border-cyan-500 bg-[#1a1a1f]" : "text-gray-500 hover:text-white"}`}>
              Read ({readFns.length})
            </button>
            <button onClick={() => setActiveTab("write")} className={`flex-1 py-2.5 text-xs font-medium transition-colors ${activeTab === "write" ? "text-orange-400 border-b-2 border-orange-500 bg-[#1a1a1f]" : "text-gray-500 hover:text-white"}`}>
              Write ({writeFns.length})
            </button>
          </div>
          <div className="p-4 space-y-3">
            {(activeTab === "read" ? readFns : writeFns).map(fn => (
              <FnCard key={fn.name} fn={fn}
                loading={Array.from(results.values()).some(r => r.loading)}
                onCall={handleCall} />
            ))}
            {((activeTab === "read" && readFns.length === 0) || (activeTab === "write" && writeFns.length === 0)) && (
              <p className="text-gray-600 text-sm text-center py-4">No {activeTab} functions in this ABI.</p>
            )}
          </div>
        </div>
      )}

      {/* Results */}
      {resultEntries.length > 0 && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-white font-medium text-sm">Call Results</h3>
            <button onClick={() => setResults(new Map())} className="ml-auto text-gray-600 hover:text-gray-400 text-xs">Clear</button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {resultEntries.map(([key, r]) => (
              <div key={key} className={`rounded-xl p-3 ${r.loading ? "bg-[#1a1a1f]" : r.success ? "bg-green-900/15 border border-green-800/30" : "bg-red-900/15 border border-red-800/30"}`}>
                {r.loading ? <LoadingSkeleton lines={1} /> : (
                  <div className="flex items-start gap-2">
                    <span className={r.success ? "text-green-400" : "text-red-400"}>{r.success ? "✓" : "✗"}</span>
                    <div className="flex-1 min-w-0">
                      <pre className="text-xs text-gray-300 font-mono whitespace-pre-wrap break-all">{formatResult(r.data)}</pre>
                    </div>
                    <CopyButton text={formatResult(r.data)} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function formatResult(data: unknown): string {
  if (data === null || data === undefined) return "null";
  if (typeof data === "bigint") return data.toString();
  if (typeof data === "object") {
    try {
      return JSON.stringify(data, (_, v) => typeof v === "bigint" ? v.toString() : v, 2);
    } catch { return String(data); }
  }
  return String(data);
}
