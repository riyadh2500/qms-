"use client";
import { useState, useEffect } from "react";
import { loadContractLibrary, removeContractFromLibrary, saveContractToLibrary, generateContractId, type SavedContract } from "@/lib/contractService";
import CopyButton from "@/components/ui/CopyButton";

interface DeployedContractsProps {
  onInteract: (address: string, abi: SavedContract["abi"]) => void;
}

export default function DeployedContracts({ onInteract }: DeployedContractsProps) {
  const [contracts, setContracts]   = useState<SavedContract[]>([]);
  const [addMode, setAddMode]       = useState(false);
  const [newName, setNewName]       = useState("");
  const [newAddr, setNewAddr]       = useState("");
  const [newAbi,  setNewAbi]        = useState("");
  const [newTx,   setNewTx]         = useState("");
  const [addError, setAddError]     = useState<string | null>(null);
  const [expanded, setExpanded]     = useState<string | null>(null);

  useEffect(() => { setContracts(loadContractLibrary()); }, []);

  const handleRemove = (id: string) => {
    removeContractFromLibrary(id);
    setContracts(loadContractLibrary());
  };

  const handleAdd = () => {
    setAddError(null);
    if (!newName.trim()) { setAddError("Name required."); return; }
    if (!newAddr.match(/^0x[0-9a-fA-F]{40}$/)) { setAddError("Invalid address."); return; }
    let parsedAbi: SavedContract["abi"] = [];
    if (newAbi.trim()) {
      try { parsedAbi = JSON.parse(newAbi); }
      catch { setAddError("Invalid ABI JSON."); return; }
    }
    saveContractToLibrary({ id: generateContractId(), name: newName.trim(), address: newAddr.trim(), chainId: 19480, abi: parsedAbi, txHash: newTx.trim() || undefined, deployedAt: Date.now() });
    setContracts(loadContractLibrary());
    setAddMode(false); setNewName(""); setNewAddr(""); setNewAbi(""); setNewTx("");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Deployed Contracts</h2>
          <p className="text-gray-600 text-xs mt-0.5">QMS Testnet · Chain 19480 · {contracts.length} saved</p>
        </div>
        <button onClick={() => setAddMode(v => !v)}
          className="px-4 py-2 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white hover:border-purple-700 transition-colors">
          {addMode ? "Cancel" : "+ Add Contract"}
        </button>
      </div>

      {/* Add form */}
      {addMode && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-3">
          <p className="text-white text-sm font-medium">Add Existing Contract</p>
          {[
            { label: "Name", state: newName, set: setNewName, placeholder: "MyContract" },
            { label: "Address", state: newAddr, set: setNewAddr, placeholder: "0x..." },
            { label: "TX Hash (optional)", state: newTx, set: setNewTx, placeholder: "0x..." },
          ].map(({ label, state, set, placeholder }) => (
            <div key={label}>
              <label className="text-gray-500 text-xs block mb-1">{label}</label>
              <input type="text" value={state} onChange={e => set(e.target.value)} placeholder={placeholder}
                className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-700 transition-colors" />
            </div>
          ))}
          <div>
            <label className="text-gray-500 text-xs block mb-1">ABI (optional JSON)</label>
            <textarea value={newAbi} onChange={e => setNewAbi(e.target.value)} rows={3}
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-700 transition-colors resize-none" />
          </div>
          {addError && <p className="text-red-400 text-xs">{addError}</p>}
          <button onClick={handleAdd} className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 transition-all">
            Save Contract
          </button>
        </div>
      )}

      {contracts.length === 0 ? (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-10 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#1f1f24] flex items-center justify-center text-2xl">📋</div>
          <p className="text-gray-500 text-sm">No contracts saved yet.</p>
          <p className="text-gray-600 text-xs">Deploy a contract in the Contract Playground, or add an existing one above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {contracts.map(c => (
            <div key={c.id} className="bg-[#161618] border border-[#1f1f24] rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-700 to-pink-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-white text-sm font-medium">{c.name}</p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-cyan-400 font-mono text-xs">{c.address.slice(0, 10)}…{c.address.slice(-6)}</span>
                      <CopyButton text={c.address} />
                    </div>
                    <p className="text-gray-600 text-xs">{new Date(c.deployedAt).toLocaleString()} · Chain {c.chainId}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setExpanded(expanded === c.id ? null : c.id)}
                    className="text-xs text-gray-500 hover:text-white px-2 py-1 rounded-lg bg-[#1a1a1f] transition-colors">
                    {expanded === c.id ? "▲" : "▼"}
                  </button>
                  {c.abi.length > 0 && (
                    <button onClick={() => onInteract(c.address, c.abi)}
                      className="text-xs text-purple-400 hover:text-purple-300 border border-purple-800/50 px-3 py-1.5 rounded-lg transition-colors">
                      Interact
                    </button>
                  )}
                  <button onClick={() => handleRemove(c.id)}
                    className="text-xs text-gray-600 hover:text-red-400 px-2 py-1 rounded-lg transition-colors">✕</button>
                </div>
              </div>

              {expanded === c.id && (
                <div className="border-t border-[#1f1f24] p-4 space-y-2">
                  <div className="flex justify-between text-xs"><span className="text-gray-500">Full Address</span><div className="flex items-center gap-1.5"><span className="text-cyan-400 font-mono">{c.address}</span><CopyButton text={c.address} /></div></div>
                  {c.txHash && <div className="flex justify-between text-xs"><span className="text-gray-500">TX Hash</span><div className="flex items-center gap-1.5"><span className="text-gray-300 font-mono">{c.txHash.slice(0, 20)}…</span><CopyButton text={c.txHash} /></div></div>}
                  <div className="flex justify-between text-xs"><span className="text-gray-500">ABI Functions</span><span className="text-gray-300">{c.abi.filter(a => a.type === "function").length} functions, {c.abi.filter(a => a.type === "event").length} events</span></div>
                  <a href={`https://testnet.qmsscan.io/address/${c.address}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-purple-400 hover:text-purple-300 transition-colors">
                    View on QMSScan ↗
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
