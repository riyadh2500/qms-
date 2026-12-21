"use client";
import { useState, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  CONTRACT_TEMPLATES,
  compileSolidity,
  estimateGas,
  deployContract,
  generateContractId,
  saveContractToLibrary,
  type CompileResult,
  type CompiledContract,
  type AbiItem,
} from "@/lib/contractService";
import { getConnectedAccounts } from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

// Monaco Editor — browser only, no SSR
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false, loading: () => <div className="flex-1 bg-[#1a1a1f] flex items-center justify-center"><span className="text-gray-500 text-sm">Loading editor…</span></div> });

type PanelTab = "compiler" | "abi" | "deploy";

function AbiMethodBadge({ type, mutability }: { type: string; mutability?: string }) {
  if (type === "event")    return <span className="text-xs px-1.5 py-0.5 rounded bg-blue-900/40 text-blue-400 border border-blue-800/40">event</span>;
  if (mutability === "view" || mutability === "pure") return <span className="text-xs px-1.5 py-0.5 rounded bg-cyan-900/40 text-cyan-400 border border-cyan-800/40">read</span>;
  if (mutability === "payable") return <span className="text-xs px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-400 border border-yellow-800/40">payable</span>;
  if (type === "constructor") return <span className="text-xs px-1.5 py-0.5 rounded bg-purple-900/40 text-purple-400 border border-purple-800/40">constructor</span>;
  return <span className="text-xs px-1.5 py-0.5 rounded bg-orange-900/40 text-orange-400 border border-orange-800/40">write</span>;
}

export default function ContractPlayground() {
  const [source, setSource]               = useState(CONTRACT_TEMPLATES[0].source);
  const [fileName, setFileName]           = useState("SimpleStorage.sol");
  const [isDirty, setIsDirty]             = useState(false);
  const [compiling, setCompiling]         = useState(false);
  const [compileResult, setCompileResult] = useState<CompileResult | null>(null);
  const [selectedContract, setSelectedContract] = useState<CompiledContract | null>(null);
  const [panelTab, setPanelTab]           = useState<PanelTab>("compiler");
  const [abiExpanded, setAbiExpanded]     = useState(true);
  const [byteExpanded, setByteExpanded]   = useState(false);

  // Deploy state
  const [deploying, setDeploying]         = useState(false);
  const [deployResult, setDeployResult]   = useState<{ success: boolean; txHash?: string; address?: string; error?: string } | null>(null);
  const [ctorArgs, setCtorArgs]           = useState<string[]>([]);
  const [deployEstimate, setDeployEstimate] = useState<{ qms: string; gas: string } | null>(null);
  const [estimating, setEstimating]       = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);

  useEffect(() => {
    getConnectedAccounts().then(s => { if (s.isConnected) setWalletAddress(s.address); });
    // Also listen for MetaMask account changes so the Deploy tab stays current
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const eth = (window as any).ethereum;
      if (eth?.on) {
        const handleAccounts = (accounts: string[]) => {
          setWalletAddress(accounts.length > 0 ? accounts[0] : null);
        };
        eth.on("accountsChanged", handleAccounts);
        return () => eth.removeListener?.("accountsChanged", handleAccounts);
      }
    }
  }, []);

  const handleSourceChange = useCallback((val: string | undefined) => {
    setSource(val ?? ""); setIsDirty(true);
  }, []);

  const handleTemplate = (idx: number) => {
    setSource(CONTRACT_TEMPLATES[idx].source);
    setFileName(`${CONTRACT_TEMPLATES[idx].name.replace(/\s+/g, "")}.sol`);
    setIsDirty(false); setCompileResult(null); setSelectedContract(null);
    setDeployResult(null); setDeployEstimate(null);
  };

  const handleCompile = async () => {
    setCompiling(true); setCompileResult(null); setSelectedContract(null);
    setDeployResult(null); setDeployEstimate(null);
    try {
      const result = await compileSolidity(source, fileName);
      setCompileResult(result);
      if (result.contracts.length > 0) {
        setSelectedContract(result.contracts[0]);
        setPanelTab("abi");
        const ctor = result.contracts[0].abi.find(a => a.type === "constructor");
        setCtorArgs(Array(ctor?.inputs?.length ?? 0).fill(""));
      } else {
        setPanelTab("compiler");
      }
    } catch (e) {
      setCompileResult({ success: false, contracts: [], errors: [{ type: "error", message: String(e), formattedMessage: String(e) }], warnings: [], version: "" });
    } finally {
      setCompiling(false); setIsDirty(false);
    }
  };

  const handleEstimateDeploy = async () => {
    if (!selectedContract || !walletAddress) return;
    setEstimating(true);
    try {
      const { encodeDeployData } = await import("viem");
      const args = parseArgs(selectedContract, ctorArgs);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const deployData = encodeDeployData({
        abi:      selectedContract.abi as any,
        bytecode: `0x${selectedContract.bytecode}` as `0x${string}`,
        args:     args as any[],
      });
      const est = await estimateGas({ from: walletAddress, data: deployData });
      setDeployEstimate({ qms: est.estimatedCostQms, gas: est.gasLimit.toString() });
    } catch (e) {
      setDeployEstimate({ qms: "Error", gas: String(e) });
    } finally {
      setEstimating(false);
    }
  };

  const handleDeploy = async () => {
    if (!selectedContract || !walletAddress) return;
    setDeploying(true); setDeployResult(null);
    try {
      const args = parseArgs(selectedContract, ctorArgs);
      const result = await deployContract(selectedContract.bytecode, selectedContract.abi, args, walletAddress);
      setDeployResult({ success: result.success, txHash: result.txHash, address: result.contractAddress, error: result.error });
      if (result.success && result.contractAddress) {
        saveContractToLibrary({ id: generateContractId(), name: selectedContract.name, address: result.contractAddress, chainId: 19480, abi: selectedContract.abi, txHash: result.txHash, deployedAt: Date.now() });
      }
    } catch (e) {
      setDeployResult({ success: false, error: e instanceof Error ? e.message : String(e) });
    } finally {
      setDeploying(false);
    }
  };

  const handleDownload = (content: string, name: string, type = "text/plain") => {
    const blob = new Blob([content], { type });
    const url  = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };

  const ctorInputs = selectedContract?.abi.find(a => a.type === "constructor")?.inputs ?? [];

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Contract Playground</h2>
          <p className="text-gray-600 text-xs mt-0.5">Solidity IDE · solc {compileResult?.version || "0.8.26"} · QMS Testnet</p>
        </div>
        <div className="flex items-center gap-2">
          {isDirty && <span className="text-yellow-400 text-xs">● Unsaved</span>}
          <button onClick={handleCompile} disabled={compiling || !source.trim()}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all flex items-center gap-2">
            {compiling ? <><svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Compiling…</> : "▶ Compile"}
          </button>
        </div>
      </div>

      {/* Template bar */}
      <div className="flex gap-2 flex-wrap">
        <span className="text-gray-500 text-xs self-center shrink-0">Templates:</span>
        {CONTRACT_TEMPLATES.map((t, i) => (
          <button key={t.name} onClick={() => handleTemplate(i)}
            className="text-xs px-2.5 py-1 rounded-lg bg-[#1a1a1f] border border-[#2a2a30] text-gray-400 hover:text-white hover:border-purple-700 transition-colors">
            {t.name}
          </button>
        ))}
      </div>

      {/* Main layout: editor left, panel right */}
      <div className="flex flex-col lg:flex-row gap-4" style={{ minHeight: "600px" }}>

        {/* Editor */}
        <div className="flex-1 flex flex-col bg-[#161618] border border-[#1f1f24] rounded-2xl overflow-hidden" style={{ minHeight: "500px" }}>
          <div className="flex items-center justify-between px-4 py-2 border-b border-[#1f1f24]">
            <input
              value={fileName}
              onChange={e => setFileName(e.target.value)}
              className="bg-transparent text-gray-300 text-xs font-mono focus:outline-none w-48"
            />
            <div className="flex gap-2">
              <CopyButton text={source} />
              <button onClick={() => handleDownload(source, fileName)} className="text-gray-500 hover:text-white text-xs transition-colors" title="Download source">↓</button>
              <button onClick={() => { setSource(""); setIsDirty(false); setCompileResult(null); setSelectedContract(null); }} className="text-gray-500 hover:text-red-400 text-xs transition-colors" title="Clear">✕</button>
            </div>
          </div>
          <div className="flex-1" style={{ minHeight: "460px" }}>
            <MonacoEditor
              height="100%"
              language="sol"
              theme="vs-dark"
              value={source}
              onChange={handleSourceChange}
              options={{
                fontSize: 13,
                minimap: { enabled: false },
                lineNumbers: "on",
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
                wordWrap: "on",
                scrollbar: { verticalScrollbarSize: 6 },
              }}
            />
          </div>
        </div>

        {/* Right panel */}
        <div className="lg:w-96 flex flex-col bg-[#161618] border border-[#1f1f24] rounded-2xl overflow-hidden">
          {/* Tabs */}
          <div className="flex border-b border-[#1f1f24]">
            {(["compiler", "abi", "deploy"] as PanelTab[]).map(t => (
              <button key={t} onClick={() => setPanelTab(t)}
                className={`flex-1 py-2.5 text-xs font-medium transition-colors capitalize ${panelTab === t ? "text-white border-b-2 border-purple-500 bg-[#1a1a1f]" : "text-gray-500 hover:text-white"}`}>
                {t === "compiler" ? "Output" : t === "abi" ? "ABI" : "Deploy"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">

            {/* Compiler Output */}
            {panelTab === "compiler" && (
              <>
                {compiling && <LoadingSkeleton lines={4} />}
                {!compiling && !compileResult && (
                  <div className="text-center py-8">
                    <p className="text-gray-600 text-sm">Click ▶ Compile to compile your contract.</p>
                  </div>
                )}
                {compileResult && (
                  <>
                    <div className={`rounded-xl p-3 flex items-center gap-2 ${compileResult.success ? "bg-green-900/20 border border-green-800/40" : "bg-red-900/20 border border-red-800/40"}`}>
                      <span className={compileResult.success ? "text-green-400 text-lg" : "text-red-400 text-lg"}>{compileResult.success ? "✓" : "✗"}</span>
                      <div>
                        <p className={`text-sm font-medium ${compileResult.success ? "text-green-400" : "text-red-400"}`}>
                          {compileResult.success ? `Compiled: ${compileResult.contracts.map(c=>c.name).join(", ")}` : "Compilation failed"}
                        </p>
                        <p className="text-gray-500 text-xs">solc {compileResult.version}</p>
                      </div>
                    </div>
                    {compileResult.errors.map((e, i) => (
                      <div key={i} className="bg-red-900/10 border border-red-800/30 rounded-xl p-3">
                        <p className="text-red-400 text-xs font-mono whitespace-pre-wrap break-all">{e.formattedMessage}</p>
                      </div>
                    ))}
                    {compileResult.warnings.map((w, i) => (
                      <div key={i} className="bg-yellow-900/10 border border-yellow-800/30 rounded-xl p-3">
                        <p className="text-yellow-400 text-xs font-mono whitespace-pre-wrap break-all">{w.formattedMessage}</p>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}

            {/* ABI Panel */}
            {panelTab === "abi" && (
              <>
                {!selectedContract ? (
                  <p className="text-gray-600 text-sm text-center py-8">Compile a contract to view ABI.</p>
                ) : (
                  <>
                    {compileResult && compileResult.contracts.length > 1 && (
                      <div>
                        <label className="text-gray-500 text-xs block mb-1">Contract</label>
                        <select value={selectedContract.name} onChange={e => setSelectedContract(compileResult.contracts.find(c => c.name === e.target.value) ?? null)}
                          className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                          {compileResult.contracts.map(c => <option key={c.name}>{c.name}</option>)}
                        </select>
                      </div>
                    )}

                    {/* ABI */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <button onClick={() => setAbiExpanded(v => !v)} className="text-gray-400 text-xs hover:text-white flex items-center gap-1">
                          {abiExpanded ? "▼" : "▶"} ABI ({selectedContract.abi.length} items)
                        </button>
                        <div className="flex gap-1.5">
                          <CopyButton text={JSON.stringify(selectedContract.abi, null, 2)} />
                          <button onClick={() => handleDownload(JSON.stringify(selectedContract.abi, null, 2), `${selectedContract.name}-abi.json`, "application/json")} className="text-gray-500 hover:text-white text-xs">↓</button>
                        </div>
                      </div>
                      {abiExpanded && (
                        <div className="space-y-1 max-h-56 overflow-y-auto">
                          {selectedContract.abi.map((item, i) => (
                            <div key={i} className="flex items-start gap-2 bg-[#1a1a1f] rounded-lg px-3 py-2">
                              <AbiMethodBadge type={item.type} mutability={item.stateMutability} />
                              <div className="min-w-0">
                                <span className="text-white text-xs font-mono">{item.name ?? item.type}</span>
                                {item.inputs && item.inputs.length > 0 && (
                                  <span className="text-gray-500 text-xs ml-1">({item.inputs.map(p => `${p.type} ${p.name}`).join(", ")})</span>
                                )}
                                {item.outputs && item.outputs.length > 0 && (
                                  <span className="text-cyan-600 text-xs ml-1">→ {item.outputs.map(p => p.type).join(", ")}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bytecode */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <button onClick={() => setByteExpanded(v => !v)} className="text-gray-400 text-xs hover:text-white flex items-center gap-1">
                          {byteExpanded ? "▼" : "▶"} Bytecode ({Math.round(selectedContract.bytecode.length / 2)} bytes)
                        </button>
                        <div className="flex gap-1.5">
                          <CopyButton text={selectedContract.bytecode} />
                          <button onClick={() => handleDownload(selectedContract.bytecode, `${selectedContract.name}-bytecode.txt`)} className="text-gray-500 hover:text-white text-xs">↓</button>
                        </div>
                      </div>
                      {byteExpanded && (
                        <textarea readOnly value={selectedContract.bytecode} rows={4}
                          className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-cyan-400 resize-none focus:outline-none break-all" />
                      )}
                    </div>
                  </>
                )}
              </>
            )}

            {/* Deploy Panel */}
            {panelTab === "deploy" && (
              <>
                {!selectedContract ? (
                  <p className="text-gray-600 text-sm text-center py-8">Compile a contract first.</p>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-[#1a1a1f] rounded-xl p-3">
                      <p className="text-gray-500 text-xs mb-1">Contract</p>
                      <p className="text-white text-sm font-medium">{selectedContract.name}</p>
                      <p className="text-gray-600 text-xs">{Math.round(selectedContract.bytecode.length / 2)} bytes</p>
                    </div>

                    {!walletAddress ? (
                      <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3">
                        <p className="text-yellow-400 text-xs">Connect MetaMask in the Wallet tab to deploy contracts.</p>
                      </div>
                    ) : (
                      <>
                        <div className="bg-[#1a1a1f] rounded-xl p-3">
                          <p className="text-gray-500 text-xs mb-1">From</p>
                          <p className="text-cyan-400 text-xs font-mono">{walletAddress}</p>
                          <p className="text-gray-600 text-xs">QMS Testnet · Chain 19480</p>
                        </div>

                        {/* Constructor args */}
                        {ctorInputs.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-gray-500 text-xs">Constructor Arguments</p>
                            {ctorInputs.map((input, i) => (
                              <div key={i}>
                                <label className="text-gray-600 text-xs block mb-1">{input.name} ({input.type})</label>
                                <input type="text" value={ctorArgs[i] ?? ""} onChange={e => { const a = [...ctorArgs]; a[i] = e.target.value; setCtorArgs(a); }}
                                  placeholder={`${input.type}`}
                                  className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-700 font-mono" />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Estimate */}
                        <button onClick={handleEstimateDeploy} disabled={estimating}
                          className="w-full py-2 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-400 text-xs hover:text-white transition-colors disabled:opacity-50">
                          {estimating ? "Estimating…" : "Estimate Gas"}
                        </button>

                        {deployEstimate && (
                          <div className="bg-[#1a1a1f] rounded-xl p-3 space-y-1">
                            <div className="flex justify-between text-xs"><span className="text-gray-500">Gas Limit</span><span className="text-gray-300 font-mono">{deployEstimate.gas}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-gray-500">Est. Cost</span><span className="text-cyan-400 font-mono">{deployEstimate.qms} QMS</span></div>
                          </div>
                        )}

                        {/* Warning */}
                        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3">
                          <p className="text-yellow-400 text-xs">Deployment requires MetaMask confirmation. Contract deployment to QMS Testnet is irreversible.</p>
                        </div>

                        <button onClick={handleDeploy} disabled={deploying}
                          className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all">
                          {deploying ? "Deploying…" : "Deploy to QMS Testnet"}
                        </button>

                        {deployResult && (
                          <div className={`rounded-xl p-3 space-y-2 ${deployResult.success ? "bg-green-900/20 border border-green-800/40" : "bg-red-900/20 border border-red-800/40"}`}>
                            <p className={`text-sm font-medium ${deployResult.success ? "text-green-400" : "text-red-400"}`}>
                              {deployResult.success ? "✓ Deployed!" : "✗ Failed"}
                            </p>
                            {deployResult.address && (
                              <div className="flex items-center gap-2"><span className="text-gray-500 text-xs">Address</span><span className="text-cyan-400 text-xs font-mono break-all">{deployResult.address}</span><CopyButton text={deployResult.address} /></div>
                            )}
                            {deployResult.txHash && (
                              <div className="flex items-center gap-2"><span className="text-gray-500 text-xs">TX Hash</span><span className="text-gray-300 text-xs font-mono break-all">{deployResult.txHash.slice(0, 20)}…</span><CopyButton text={deployResult.txHash} /></div>
                            )}
                            {deployResult.error && <p className="text-red-400 text-xs">{deployResult.error}</p>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function parseArgs(contract: CompiledContract, raw: string[]): unknown[] {
  const ctor = contract.abi.find((a: AbiItem) => a.type === "constructor");
  if (!ctor?.inputs?.length) return [];
  return ctor.inputs.map((input, i) => {
    const val = raw[i] ?? "";
    if (input.type === "uint256" || input.type.startsWith("uint") || input.type.startsWith("int")) {
      try { return BigInt(val || "0"); } catch { return 0n; }
    }
    if (input.type === "bool") return val.toLowerCase() === "true";
    if (input.type === "address") return val;
    if (input.type.includes("[]")) { try { return JSON.parse(val || "[]"); } catch { return []; } }
    return val;
  });
}
