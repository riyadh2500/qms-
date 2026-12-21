"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  generateKeyPair,
  signMessage,
  verifySignature,
  zeroize,
  ML_DSA_44_PARAMS,
  type KeyPair,
} from "@/lib/mldsaService";
import {
  buildPQKeyPair,
  computePubKeyHash,
  deployPQAccount,
  registerPublicKey,
  getPQAccountState,
  buildOperationHash,
  executeOperation,
  savePQWallet,
  loadPQWallet,
  savePQTxRecord,
  loadPQTxHistory,
  generateTxId,
  PQ_ACCOUNT_SOURCE,
  QMS_CHAIN_ID,
  type PQWalletAccount,
  type PQSignedOp,
  type PQTxRecord,
  type PQWalletState,
} from "@/lib/pqWalletService";
import { getConnectedAccounts } from "@/lib/walletService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "overview" | "keymgmt" | "account" | "execute" | "history";

interface WalletConnection {
  isConnected:  boolean;
  address:      string | null;
  isQmsNetwork: boolean;
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function TabBtn({ id, active, label, onClick }: {
  id: Tab; active: Tab; label: string; onClick: (t: Tab) => void;
}) {
  return (
    <button
      onClick={() => onClick(id)}
      className={`px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
        active === id
          ? "bg-gradient-to-r from-purple-700 to-purple-900 text-white"
          : "text-gray-400 hover:text-white hover:bg-[#1a1a1f]"
      }`}
    >
      {label}
    </button>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-[#1f1f24] last:border-0">
      <span className="text-gray-500 text-xs shrink-0 mt-0.5">{label}</span>
      <span className={`text-xs text-right break-all ${mono ? "font-mono text-cyan-400" : "text-white"}`}>
        {value}
      </span>
    </div>
  );
}

function StatusDot({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return (
    <span className={`w-2 h-2 rounded-full shrink-0 ${
      warn ? "bg-orange-400" : ok ? "bg-green-400" : "bg-red-500"
    }`} />
  );
}

function ExperimentalBanner() {
  return (
    <div className="bg-orange-900/20 border border-orange-800/40 rounded-xl p-3 flex items-start gap-2">
      <svg className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
      <div className="text-orange-400/90 text-xs space-y-1">
        <p className="font-semibold">EXPERIMENTAL — Hybrid Post-Quantum Smart Account</p>
        <p>
          ML-DSA-44 signatures are verified <strong>in-browser</strong> using{" "}
          <code className="bg-orange-900/30 px-1 rounded">@noble/post-quantum</code>.
          On-chain execution is authorized by the ECDSA EOA owner (MetaMask).{" "}
          <strong>Full on-chain ML-DSA-44 verification is not available</strong> at current QMS
          Testnet gas limits (block limit: 36M gas; a pure-Solidity ML-DSA-44 verifier needs
          50–200M gas). The contract stores{" "}
          <code className="bg-orange-900/30 px-1 rounded">keccak256(mlDsaSig)</code> for
          independent off-chain audit.
        </p>
      </div>
    </div>
  );
}

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 ${className ?? ""}`}>
      {children}
    </div>
  );
}

function PanelTitle({ icon, title, badge }: { icon: React.ReactNode; title: string; badge?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center shrink-0">
        {icon}
      </div>
      <h3 className="text-white font-medium">{title}</h3>
      {badge && <div className="ml-auto">{badge}</div>}
    </div>
  );
}

function ActionBtn({
  onClick, disabled, loading, children, variant = "primary", className,
}: {
  onClick: () => void; disabled?: boolean; loading?: boolean;
  children: React.ReactNode; variant?: "primary" | "secondary" | "danger";
  className?: string;
}) {
  const styles: Record<string, string> = {
    primary:   "bg-gradient-to-r from-purple-700 to-purple-900 text-white hover:from-purple-600 hover:to-purple-800",
    secondary: "bg-[#1f1f24] border border-[#2a2a30] text-gray-300 hover:text-white hover:bg-[#2a2a30]",
    danger:    "bg-red-900/30 border border-red-800/50 text-red-400 hover:bg-red-900/50",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`w-full py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 transition-all ${styles[variant]} ${className ?? ""}`}
    >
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

function ErrorBox({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-3 flex items-start gap-2">
      <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
      </svg>
      <span className="text-red-400 text-xs">{msg}</span>
    </div>
  );
}

function SuccessBox({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <div className="bg-green-900/20 border border-green-800/40 rounded-xl p-3 flex items-start gap-2">
      <svg className="w-4 h-4 text-green-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
      <span className="text-green-400 text-xs">{msg}</span>
    </div>
  );
}

// ─── Tab 1: Overview ──────────────────────────────────────────────────────────

function OverviewTab({
  wallet, conn, keyGenerated, contractState,
}: {
  wallet:        PQWalletAccount | null;
  conn:          WalletConnection;
  keyGenerated:  boolean;
  contractState: PQWalletState | null;
}) {
  const isDeployed     = !!(wallet?.contractAddress);
  const isRegistered   = !!(wallet?.registeredOnChain);
  const isCorrectChain = conn.isQmsNetwork;

  const statusItems = [
    {
      label: "ML-DSA-44 Key",
      ok:    keyGenerated,
      warn:  false,
      value: keyGenerated ? "Generated (in memory)" : "Not generated",
    },
    {
      label: "Smart Account",
      ok:    isDeployed,
      warn:  false,
      value: isDeployed
        ? `Deployed: ${wallet!.contractAddress!.slice(0, 8)}…${wallet!.contractAddress!.slice(-6)}`
        : "Not deployed",
    },
    {
      label: "Public Key",
      ok:    isRegistered,
      warn:  false,
      value: isRegistered ? "Registered on-chain" : "Not registered",
    },
    {
      label: "Chain",
      ok:    isCorrectChain,
      warn:  false,
      value: isCorrectChain ? "QMS Testnet 19480" : conn.isConnected ? "Wrong network" : "Not connected",
    },
    {
      label:        "On-Chain Verification",
      ok:           false,
      warn:         true,
      value:        "Not available (gas limit)",
      explanation:  "Full on-chain ML-DSA-44 verification requires 50–200M gas; QMS Testnet block limit is 36M gas. Signatures are verified in-browser and stored as keccak256 commitments.",
    },
  ];

  return (
    <div className="space-y-5">
      <ExperimentalBanner />

      {/* Connection */}
      <Panel>
        <PanelTitle
          icon={
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
            </svg>
          }
          title="Wallet Connection"
        />
        <div className="space-y-1">
          <InfoRow label="Status" value={conn.isConnected ? "Connected" : "Not connected"} />
          {conn.address && <InfoRow label="Address" value={conn.address} mono />}
          <InfoRow label="Network" value={conn.isQmsNetwork ? "QMS Testnet (19480)" : conn.isConnected ? "Wrong network" : "—"} />
        </div>
      </Panel>

      {/* Security status grid */}
      <Panel>
        <PanelTitle
          icon={
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          }
          title="Security Status"
        />
        <div className="space-y-3">
          {statusItems.map(item => (
            <div key={item.label} className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3">
              <div className="flex items-center gap-2">
                <StatusDot ok={item.ok} warn={item.warn} />
                <span className="text-gray-400 text-xs font-medium">{item.label}</span>
                <span className={`ml-auto text-xs font-mono ${
                  item.warn ? "text-orange-400" : item.ok ? "text-green-400" : "text-red-400"
                }`}>
                  {item.value}
                </span>
              </div>
              {"explanation" in item && item.explanation && (
                <p className="text-gray-600 text-xs mt-1.5 ml-4">{item.explanation}</p>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* Contract state (if deployed) */}
      {contractState && (
        <Panel>
          <PanelTitle
            icon={
              <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
              </svg>
            }
            title="Live Contract State"
          />
          <div className="space-y-1">
            <InfoRow label="Owner"      value={contractState.owner}                   mono />
            <InfoRow label="PubKeyHash" value={contractState.pubKeyHash}              mono />
            <InfoRow label="Nonce"      value={contractState.nonce.toString()}        />
            <InfoRow label="Chain ID"   value={contractState.chainId.toString()}      />
          </div>
        </Panel>
      )}
    </div>
  );
}

// ─── Tab 2: Key Management ────────────────────────────────────────────────────

function KeyManagementTab({
  keyPairRef, onKeyUpdated,
}: {
  keyPairRef:    React.MutableRefObject<KeyPair | null>;
  onKeyUpdated:  () => void;
}) {
  const [keyPair,     setKeyPair]     = useState<KeyPair | null>(keyPairRef.current);
  const [generating,  setGenerating]  = useState(false);
  const [genError,    setGenError]    = useState<string | null>(null);
  const [importHex,   setImportHex]   = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importedPub, setImportedPub] = useState<string | null>(null);

  const pubKeyHash = keyPair ? computePubKeyHash(keyPair.publicKeyHex) : null;

  const handleGenerate = async () => {
    if (keyPairRef.current) {
      zeroize(keyPairRef.current.secretKey);
      keyPairRef.current = null;
    }
    setKeyPair(null);
    setGenError(null);
    setGenerating(true);
    try {
      const kp = await generateKeyPair();
      keyPairRef.current = kp;
      setKeyPair(kp);
      onKeyUpdated();
    } catch (e) {
      setGenError(e instanceof Error ? e.message : "Key generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleZeroize = () => {
    if (keyPairRef.current) {
      zeroize(keyPairRef.current.secretKey);
      keyPairRef.current = null;
    }
    setKeyPair(null);
    onKeyUpdated();
  };

  const handleImport = () => {
    setImportError(null);
    const clean = importHex.trim().replace(/^0x/, "");
    if (clean.length !== ML_DSA_44_PARAMS.publicKeyBytes * 2) {
      setImportError(`Expected ${ML_DSA_44_PARAMS.publicKeyBytes * 2} hex chars (${ML_DSA_44_PARAMS.publicKeyBytes} bytes), got ${clean.length}`);
      return;
    }
    if (!/^[0-9a-fA-F]+$/.test(clean)) {
      setImportError("Invalid hex characters.");
      return;
    }
    setImportedPub(clean);
  };

  return (
    <div className="space-y-5">
      {/* Generate */}
      <Panel>
        <PanelTitle
          icon={
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
            </svg>
          }
          title="ML-DSA-44 Key Generation"
        />

        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 mb-4 text-xs text-yellow-400/80">
          Keys are generated in-browser with cryptographically secure randomness. The private key
          lives only in this tab's memory and is never stored or transmitted. It is zeroized on
          component unmount or when you click "Clear &amp; Zeroize".
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { label: "Algorithm",   value: ML_DSA_44_PARAMS.algorithm,       color: "text-purple-400" },
            { label: "Public Key",  value: `${ML_DSA_44_PARAMS.publicKeyBytes}B`,  color: "text-cyan-400" },
            { label: "Signature",   value: `${ML_DSA_44_PARAMS.signatureBytes}B`,  color: "text-green-400" },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 text-center">
              <p className="text-gray-500 text-xs mb-1">{label}</p>
              <p className={`font-mono text-sm font-semibold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <ErrorBox msg={genError} />

        <div className="flex gap-3 mt-3">
          <ActionBtn onClick={handleGenerate} loading={generating} disabled={generating}>
            {keyPair ? "Regenerate Keys" : "Generate ML-DSA-44 Keys"}
          </ActionBtn>
          {keyPair && (
            <button
              onClick={handleZeroize}
              className="px-4 py-2.5 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-400 text-sm hover:text-red-400 transition-colors whitespace-nowrap"
            >
              Clear &amp; Zeroize
            </button>
          )}
        </div>
      </Panel>

      {/* Key display */}
      {keyPair && (
        <Panel>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-green-400 text-sm font-medium">Keys Generated</span>
            <span className="ml-auto text-gray-600 text-xs">
              {new Date(keyPair.generatedAt).toLocaleTimeString()}
            </span>
          </div>

          {/* keccak256 hash of pubkey */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-gray-500 text-xs">Public Key Hash (keccak256) — commit to chain</span>
              <CopyButton text={pubKeyHash ?? ""} />
            </div>
            <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 font-mono text-xs text-purple-400 break-all">
              {pubKeyHash}
            </div>
          </div>

          {/* Pubkey preview */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-gray-500 text-xs">
                Public Key (first 32 of {ML_DSA_44_PARAMS.publicKeyBytes} bytes shown)
              </span>
              <CopyButton text={keyPair.publicKeyHex} />
            </div>
            <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 font-mono text-xs text-cyan-400 break-all">
              {keyPair.publicKeyHex.slice(0, 64)}…
            </div>
          </div>

          {/* Private key preview — hidden by default */}
          <div>
            <span className="text-gray-500 text-xs block mb-1">Secret Key (memory only — preview of first 16 bytes)</span>
            <div className="bg-[#1a1a1f] border border-red-900/40 rounded-lg px-3 py-2 font-mono text-xs text-red-400/70">
              {keyPair.secretKeyPreview}
            </div>
          </div>
        </Panel>
      )}

      {/* Import public key (read-only) */}
      <Panel>
        <PanelTitle
          icon={
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
          }
          title="Import Public Key (Read-Only)"
        />
        <p className="text-gray-500 text-xs mb-3">
          Paste a 1312-byte ({ML_DSA_44_PARAMS.publicKeyBytes * 2} hex char) ML-DSA-44 public key
          to view its hash. No signing ability — for verification use only.
        </p>
        <textarea
          value={importHex}
          onChange={e => { setImportHex(e.target.value); setImportError(null); setImportedPub(null); }}
          rows={3}
          className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-gray-300 focus:outline-none focus:border-purple-700 resize-none mb-2"
          placeholder="Paste hex public key (with or without 0x prefix)…"
        />
        <ErrorBox msg={importError} />
        <ActionBtn onClick={handleImport} variant="secondary" className="mt-2">
          Compute Hash
        </ActionBtn>
        {importedPub && (
          <div className="mt-3 bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-gray-500 text-xs">keccak256(importedPubKey)</span>
              <CopyButton text={"0x" + computePubKeyHash(importedPub)} />
            </div>
            <span className="font-mono text-xs text-purple-400 break-all">
              {computePubKeyHash(importedPub)}
            </span>
          </div>
        )}
      </Panel>
    </div>
  );
}

// ─── Tab 3: Smart Account ─────────────────────────────────────────────────────

function SmartAccountTab({
  wallet, conn, keyPairRef, onWalletUpdated,
}: {
  wallet:         PQWalletAccount | null;
  conn:           WalletConnection;
  keyPairRef:     React.MutableRefObject<KeyPair | null>;
  onWalletUpdated: (w: PQWalletAccount) => void;
}) {
  const [deploying,    setDeploying]    = useState(false);
  const [deployErr,    setDeployErr]    = useState<string | null>(null);
  const [deployOk,     setDeployOk]     = useState<string | null>(null);
  const [registering,  setRegistering]  = useState(false);
  const [regErr,       setRegErr]       = useState<string | null>(null);
  const [regOk,        setRegOk]        = useState<string | null>(null);
  const [contractState, setContractState] = useState<PQWalletState | null>(null);
  const [refreshing,   setRefreshing]   = useState(false);
  const [showSource,   setShowSource]   = useState(false);

  const isDeployed   = !!(wallet?.contractAddress);
  const keyGenerated = !!(keyPairRef.current);

  const refreshState = useCallback(async () => {
    if (!wallet?.contractAddress) return;
    setRefreshing(true);
    const state = await getPQAccountState(wallet.contractAddress);
    setContractState(state);
    setRefreshing(false);
  }, [wallet]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const handleDeploy = async () => {
    if (!conn.address || !conn.isQmsNetwork) {
      setDeployErr("Connect MetaMask to QMS Testnet (Chain 19480) first.");
      return;
    }
    setDeploying(true);
    setDeployErr(null);
    setDeployOk(null);
    try {
      const result = await deployPQAccount(conn.address);
      if (!result.success) {
        setDeployErr(result.error ?? "Deployment failed.");
        return;
      }
      const newWallet: PQWalletAccount = {
        contractAddress:   result.contractAddress!,
        ownerEoa:          conn.address,
        mlDsaPubKeyHex:    keyPairRef.current?.publicKeyHex ?? wallet?.mlDsaPubKeyHex ?? "",
        mlDsaPubKeyHash:   keyPairRef.current
          ? computePubKeyHash(keyPairRef.current.publicKeyHex)
          : wallet?.mlDsaPubKeyHash ?? "",
        registeredOnChain: false,
        deployedAt:        Date.now(),
        chainId:           QMS_CHAIN_ID,
        label:             "PQ Smart Account",
      };
      savePQWallet(newWallet);
      savePQTxRecord({
        id: generateTxId(), kind: "deploy",
        txHash: result.txHash ?? null,
        contractAddress: result.contractAddress ?? null,
        nonce: null, target: null, success: true, sigHash: null, error: null,
        at: Date.now(),
      });
      onWalletUpdated(newWallet);
      setDeployOk(`Deployed at ${result.contractAddress} (tx: ${result.txHash?.slice(0, 12)}…)`);
    } catch (e) {
      setDeployErr(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setDeploying(false);
    }
  };

  const handleRegister = async () => {
    if (!wallet?.contractAddress) { setRegErr("Deploy contract first."); return; }
    if (!keyPairRef.current) { setRegErr("Generate an ML-DSA-44 key pair first."); return; }
    if (!conn.address || !conn.isQmsNetwork) { setRegErr("Connect MetaMask to QMS Testnet first."); return; }

    setRegistering(true);
    setRegErr(null);
    setRegOk(null);
    try {
      const result = await registerPublicKey(
        wallet.contractAddress,
        keyPairRef.current.publicKeyHex,
        conn.address,
      );
      if (!result.success) {
        setRegErr(result.error ?? "Registration failed.");
        return;
      }
      const updated: PQWalletAccount = {
        ...wallet,
        mlDsaPubKeyHex:    keyPairRef.current.publicKeyHex,
        mlDsaPubKeyHash:   computePubKeyHash(keyPairRef.current.publicKeyHex),
        registeredOnChain: true,
      };
      savePQWallet(updated);
      savePQTxRecord({
        id: generateTxId(), kind: "register",
        txHash: result.txHash ?? null,
        contractAddress: wallet.contractAddress,
        nonce: null, target: null, success: true,
        sigHash: computePubKeyHash(keyPairRef.current.publicKeyHex),
        error: null, at: Date.now(),
      });
      onWalletUpdated(updated);
      await refreshState();
      setRegOk(`Public key hash committed on-chain (tx: ${result.txHash?.slice(0, 12)}…)`);
    } catch (e) {
      setRegErr(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="space-y-5">
      {!isDeployed ? (
        <Panel>
          <PanelTitle
            icon={
              <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            }
            title="Deploy PQSmartAccount"
          />

          {!conn.isConnected && (
            <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 mb-4 text-xs text-yellow-400">
              Connect MetaMask to QMS Testnet (Chain 19480) to deploy.
            </div>
          )}

          <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 mb-4 space-y-1">
            <InfoRow label="Contract"   value="PQSmartAccount (pre-compiled artifact)" />
            <InfoRow label="Compiler"   value="solc 0.8.26 — Phase 13 verified bytecode" />
            <InfoRow label="Chain"      value="QMS Testnet (19480)" />
            <InfoRow label="Owner"      value={conn.address ?? "—"} mono />
          </div>

          <ErrorBox msg={deployErr} />
          <SuccessBox msg={deployOk} />

          <ActionBtn
            onClick={handleDeploy}
            loading={deploying}
            disabled={deploying || !conn.isConnected || !conn.isQmsNetwork}
            className="mt-3"
          >
            Deploy PQSmartAccount
          </ActionBtn>

          {/* Collapsible source */}
          <div className="mt-4">
            <button
              onClick={() => setShowSource(v => !v)}
              className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >
              <svg className={`w-3 h-3 transition-transform ${showSource ? "rotate-90" : ""}`}
                fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              {showSource ? "Hide" : "View"} contract source
            </button>
            {showSource && (
              <div className="mt-2 relative">
                <div className="absolute top-2 right-2">
                  <CopyButton text={PQ_ACCOUNT_SOURCE} />
                </div>
                <textarea
                  readOnly
                  value={PQ_ACCOUNT_SOURCE}
                  rows={20}
                  className="w-full bg-[#0d0d0f] border border-[#2a2a30] rounded-xl px-4 py-3 text-xs font-mono text-gray-400 resize-none focus:outline-none"
                />
              </div>
            )}
          </div>
        </Panel>
      ) : (
        <>
          {/* Contract info */}
          <Panel>
            <PanelTitle
              icon={
                <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M5 13l4 4L19 7" />
                </svg>
              }
              title="PQSmartAccount Deployed"
              badge={
                <button
                  onClick={refreshState}
                  disabled={refreshing}
                  className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1 transition-colors"
                >
                  <svg className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Refresh
                </button>
              }
            />
            {refreshing ? (
              <LoadingSkeleton lines={4} />
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between py-2 border-b border-[#1f1f24]">
                  <span className="text-gray-500 text-xs">Contract Address</span>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-xs text-cyan-400">{wallet.contractAddress}</span>
                    <CopyButton text={wallet.contractAddress!} />
                  </div>
                </div>
                {contractState && (
                  <>
                    <InfoRow label="Owner"       value={contractState.owner}             mono />
                    <InfoRow label="PubKeyHash"  value={contractState.pubKeyHash}        mono />
                    <InfoRow label="Nonce"       value={contractState.nonce.toString()}  />
                    <InfoRow label="Chain ID"    value={contractState.chainId.toString()}/>
                  </>
                )}
                {!contractState && (
                  <p className="text-gray-600 text-xs text-center py-3">
                    Could not read on-chain state. Check RPC connection.
                  </p>
                )}
              </div>
            )}
          </Panel>

          {/* Register public key */}
          <Panel>
            <PanelTitle
              icon={
                <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              }
              title="Register Public Key On-Chain"
            />
            <p className="text-gray-500 text-xs mb-3">
              Commits <code className="text-cyan-400">keccak256(mlDsa44PubKey)</code> to the
              contract. This binds your ML-DSA-44 identity to the smart account on-chain.
            </p>

            {!keyGenerated && (
              <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 mb-3 text-xs text-yellow-400">
                Generate an ML-DSA-44 key pair in the Key Management tab first.
              </div>
            )}

            {keyGenerated && keyPairRef.current && (
              <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-3 mb-3 space-y-1">
                <InfoRow
                  label="Pub Key Hash"
                  value={computePubKeyHash(keyPairRef.current.publicKeyHex)}
                  mono
                />
              </div>
            )}

            <ErrorBox msg={regErr} />
            <SuccessBox msg={regOk} />

            <ActionBtn
              onClick={handleRegister}
              loading={registering}
              disabled={
                registering || !keyGenerated || !conn.isConnected || !conn.isQmsNetwork ||
                wallet?.registeredOnChain
              }
              className="mt-3"
            >
              {wallet?.registeredOnChain ? "Public Key Already Registered" : "Register Public Key"}
            </ActionBtn>
          </Panel>
        </>
      )}
    </div>
  );
}

// ─── Tab 4: Sign & Execute ────────────────────────────────────────────────────

function SignExecuteTab({
  wallet, conn, keyPairRef,
}: {
  wallet:     PQWalletAccount | null;
  conn:       WalletConnection;
  keyPairRef: React.MutableRefObject<KeyPair | null>;
}) {
  const [target,       setTarget]       = useState("");
  const [calldata,     setCalldata]     = useState("0x");
  const [deadlineMins, setDeadlineMins] = useState(30);
  const [signedOp,     setSignedOp]     = useState<PQSignedOp | null>(null);
  const [signing,      setSigning]      = useState(false);
  const [signErr,      setSignErr]      = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [verifying,    setVerifying]    = useState(false);
  const [executing,    setExecuting]    = useState(false);
  const [execErr,      setExecErr]      = useState<string | null>(null);
  const [execOk,       setExecOk]       = useState<string | null>(null);

  const isReady = !!(
    wallet?.contractAddress &&
    wallet?.registeredOnChain &&
    keyPairRef.current &&
    conn.isConnected &&
    conn.isQmsNetwork
  );

  const getReadiness = () => {
    if (!wallet?.contractAddress) return "Deploy the smart account first.";
    if (!wallet?.registeredOnChain) return "Register your public key on-chain first.";
    if (!keyPairRef.current) return "Generate an ML-DSA-44 key pair first.";
    if (!conn.isConnected) return "Connect MetaMask first.";
    if (!conn.isQmsNetwork) return "Switch MetaMask to QMS Testnet (19480).";
    return null;
  };

  const handleBuildSign = async () => {
    if (!isReady || !wallet?.contractAddress || !keyPairRef.current) return;
    setSigning(true);
    setSignErr(null);
    setSignedOp(null);
    setVerifyResult(null);

    try {
      const state = await getPQAccountState(wallet.contractAddress);
      if (!state) { setSignErr("Failed to read contract state."); return; }

      const deadline = Math.floor(Date.now() / 1000) + deadlineMins * 60;
      const calldataHex = calldata.startsWith("0x") ? calldata : "0x" + calldata;

      const opHash = await buildOperationHash(
        wallet.contractAddress,
        state.nonce,
        deadline,
        target || wallet.contractAddress,
        calldataHex,
      );

      // Sign the opHash bytes with ML-DSA-44
      // We sign the raw 32-byte hash as a "message"
      const sigResult = await signMessage(opHash, keyPairRef.current.secretKey);

      const op: PQSignedOp = {
        nonce:     state.nonce,
        deadline,
        target:    target || wallet.contractAddress,
        calldata:  calldataHex,
        chainId:   QMS_CHAIN_ID,
        opHash,
        signature: sigResult.signature,
        sigHex:    sigResult.signatureHex,
      };
      setSignedOp(op);
    } catch (e) {
      setSignErr(e instanceof Error ? e.message : "Signing failed.");
    } finally {
      setSigning(false);
    }
  };

  const handleVerify = async () => {
    if (!signedOp || !keyPairRef.current) return;
    setVerifying(true);
    setVerifyResult(null);
    const result = await verifySignature(
      signedOp.opHash,
      signedOp.sigHex,
      keyPairRef.current.publicKeyHex,
    );
    setVerifyResult(result);
    setVerifying(false);

    savePQTxRecord({
      id: generateTxId(), kind: "verify",
      txHash: null, contractAddress: wallet?.contractAddress ?? null,
      nonce: Number(signedOp.nonce), target: signedOp.target,
      success: result.valid, sigHash: null, error: result.valid ? null : result.message,
      at: Date.now(),
    });
  };

  const handleExecute = async () => {
    if (!signedOp || !wallet?.contractAddress || !conn.address) return;
    setExecuting(true);
    setExecErr(null);
    setExecOk(null);

    try {
      const result = await executeOperation(
        wallet.contractAddress,
        signedOp,
        signedOp.signature,
        conn.address,
      );

      savePQTxRecord({
        id: generateTxId(), kind: "execute",
        txHash: result.txHash ?? null,
        contractAddress: wallet.contractAddress,
        nonce: Number(signedOp.nonce), target: signedOp.target,
        success: result.success,
        sigHash: signedOp.sigHex
          ? ("0x" + Array.from(signedOp.signature).slice(0, 32).map(b => b.toString(16).padStart(2, "0")).join(""))
          : null,
        error: result.error ?? null,
        at: Date.now(),
      });

      if (result.success) {
        setExecOk(`Executed! Tx: ${result.txHash}`);
        setSignedOp(null);
      } else {
        setExecErr(result.error ?? "Execution failed.");
      }
    } catch (e) {
      setExecErr(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setExecuting(false);
    }
  };

  const readinessMsg = getReadiness();

  return (
    <div className="space-y-5">
      {readinessMsg && (
        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 text-xs text-yellow-400">
          {readinessMsg}
        </div>
      )}

      {/* Operation builder */}
      <Panel>
        <PanelTitle
          icon={
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          }
          title="Build & Sign Operation"
        />

        <div className="space-y-3">
          <div>
            <label className="text-gray-500 text-xs block mb-1.5">
              Target Address
              <span className="text-gray-600 ml-1">(defaults to contract itself)</span>
            </label>
            <input
              type="text"
              value={target}
              onChange={e => setTarget(e.target.value)}
              placeholder={wallet?.contractAddress ?? "0x…"}
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-sm font-mono text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors"
            />
          </div>

          <div>
            <label className="text-gray-500 text-xs block mb-1.5">Calldata (hex)</label>
            <input
              type="text"
              value={calldata}
              onChange={e => setCalldata(e.target.value)}
              className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-sm font-mono text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 transition-colors"
              placeholder="0x"
            />
          </div>

          <div>
            <label className="text-gray-500 text-xs block mb-1.5">
              Deadline: {deadlineMins} minutes from now
            </label>
            <input
              type="range"
              min={1} max={120} step={1}
              value={deadlineMins}
              onChange={e => setDeadlineMins(Number(e.target.value))}
              className="w-full accent-purple-600"
            />
            <div className="flex justify-between text-gray-600 text-xs mt-0.5">
              <span>1 min</span><span>120 min</span>
            </div>
          </div>
        </div>

        <ErrorBox msg={signErr} />

        <ActionBtn
          onClick={handleBuildSign}
          loading={signing}
          disabled={!isReady || signing}
          className="mt-4"
        >
          Build &amp; Sign Operation
        </ActionBtn>
      </Panel>

      {/* Signed op display */}
      {signedOp && (
        <Panel>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-green-400 text-sm font-medium">Operation Signed</span>
          </div>

          <div className="space-y-1 mb-4">
            <InfoRow label="Nonce"    value={signedOp.nonce.toString()} />
            <InfoRow label="Deadline" value={new Date(signedOp.deadline * 1000).toLocaleString()} />
            <InfoRow label="Target"   value={signedOp.target} mono />
            <InfoRow label="Chain ID" value={signedOp.chainId.toString()} />
          </div>

          <div className="mb-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-gray-500 text-xs">Operation Hash (signed)</span>
              <CopyButton text={signedOp.opHash} />
            </div>
            <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 font-mono text-xs text-purple-400 break-all">
              {signedOp.opHash}
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-gray-500 text-xs">
                ML-DSA-44 Signature ({ML_DSA_44_PARAMS.signatureBytes} bytes)
              </span>
              <CopyButton text={signedOp.sigHex} />
            </div>
            <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 font-mono text-xs text-cyan-400 break-all">
              {signedOp.sigHex.slice(0, 80)}…
            </div>
          </div>

          <div className="flex gap-2">
            <ActionBtn
              onClick={handleVerify}
              loading={verifying}
              disabled={verifying}
              variant="secondary"
            >
              Verify Signature
            </ActionBtn>
            <ActionBtn
              onClick={handleExecute}
              loading={executing}
              disabled={executing || !conn.isConnected || !conn.isQmsNetwork || !wallet?.registeredOnChain}
            >
              Execute On-Chain
            </ActionBtn>
          </div>

          {verifyResult && (
            <div className={`mt-3 rounded-xl p-3 flex items-start gap-2 ${
              verifyResult.valid
                ? "bg-green-900/20 border border-green-800/40"
                : "bg-red-900/20 border border-red-800/40"
            }`}>
              <svg className={`w-4 h-4 shrink-0 mt-0.5 ${verifyResult.valid ? "text-green-400" : "text-red-400"}`}
                fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {verifyResult.valid
                  ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />}
              </svg>
              <span className={`text-xs ${verifyResult.valid ? "text-green-400" : "text-red-400"}`}>
                {verifyResult.message}
              </span>
            </div>
          )}

          <ErrorBox msg={execErr} />
          <SuccessBox msg={execOk} />
        </Panel>
      )}
    </div>
  );
}

// ─── Tab 5: History ───────────────────────────────────────────────────────────

function HistoryTab() {
  const [history, setHistory] = useState<PQTxRecord[]>([]);

  useEffect(() => {
    setHistory(loadPQTxHistory());
  }, []);

  const KIND_COLORS: Record<PQTxRecord["kind"], string> = {
    deploy:   "bg-blue-900/40 text-blue-400 border-blue-800/50",
    register: "bg-purple-900/40 text-purple-400 border-purple-800/50",
    execute:  "bg-cyan-900/40 text-cyan-400 border-cyan-800/50",
    verify:   "bg-green-900/40 text-green-400 border-green-800/50",
  };

  if (history.length === 0) {
    return (
      <Panel>
        <div className="text-center py-10 text-gray-600 text-sm">
          No transactions yet. Deploy, register, or execute an operation to see history here.
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-3">
      {history.map(r => (
        <Panel key={r.id}>
          <div className="flex items-start gap-3">
            <span className={`mt-0.5 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${KIND_COLORS[r.kind]}`}>
              {r.kind}
            </span>
            <div className="flex-1 min-w-0 space-y-1">
              {r.txHash && (
                <div className="flex items-center gap-1">
                  <span className="text-gray-500 text-xs">Tx:</span>
                  <span className="font-mono text-xs text-cyan-400 truncate">{r.txHash}</span>
                  <CopyButton text={r.txHash} />
                </div>
              )}
              {r.contractAddress && (
                <div className="flex items-center gap-1">
                  <span className="text-gray-500 text-xs">Contract:</span>
                  <span className="font-mono text-xs text-gray-400 truncate">{r.contractAddress}</span>
                </div>
              )}
              {r.nonce !== null && (
                <div>
                  <span className="text-gray-500 text-xs">Nonce: </span>
                  <span className="text-xs text-white">{r.nonce}</span>
                </div>
              )}
              {r.error && (
                <p className="text-red-400 text-xs">{r.error}</p>
              )}
            </div>
            <div className="text-right shrink-0 space-y-1">
              <div>
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${
                  r.success ? "text-green-400" : "text-red-400"
                }`}>
                  {r.success ? "✓ Success" : "✗ Failed"}
                </span>
              </div>
              <p className="text-gray-600 text-xs">{new Date(r.at).toLocaleTimeString()}</p>
              <p className="text-gray-700 text-xs">{new Date(r.at).toLocaleDateString()}</p>
            </div>
          </div>
        </Panel>
      ))}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PQWallet() {
  const [activeTab,  setActiveTab]  = useState<Tab>("overview");
  const [wallet,     setWallet]     = useState<PQWalletAccount | null>(null);
  const [conn,       setConn]       = useState<WalletConnection>({
    isConnected: false, address: null, isQmsNetwork: false,
  });
  const [contractState, setContractState] = useState<PQWalletState | null>(null);
  const [keyGenFlag, setKeyGenFlag] = useState(false);

  // Key pair in a ref — never in state or localStorage
  const keyPairRef = useRef<KeyPair | null>(null);

  // Zeroize on unmount
  useEffect(() => {
    return () => {
      if (keyPairRef.current) {
        zeroize(keyPairRef.current.secretKey);
        keyPairRef.current = null;
      }
    };
  }, []);

  // Load wallet from localStorage on mount
  useEffect(() => {
    const saved = loadPQWallet();
    if (saved) setWallet(saved);
  }, []);

  // Poll wallet connection
  useEffect(() => {
    const checkConn = async () => {
      const state = await getConnectedAccounts();
      setConn({
        isConnected:  state.isConnected,
        address:      state.address,
        isQmsNetwork: state.isQmsNetwork,
      });
    };
    checkConn();
    const id = setInterval(checkConn, 10_000);
    return () => clearInterval(id);
  }, []);

  // Refresh contract state when wallet changes
  useEffect(() => {
    if (!wallet?.contractAddress) { setContractState(null); return; }
    getPQAccountState(wallet.contractAddress).then(s => setContractState(s));
  }, [wallet]);

  const handleWalletUpdated = (w: PQWalletAccount) => {
    setWallet(w);
  };

  const handleKeyUpdated = () => {
    setKeyGenFlag(!!(keyPairRef.current));
  };

  const TABS: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "keymgmt",  label: "Key Management" },
    { id: "account",  label: "Smart Account" },
    { id: "execute",  label: "Sign & Execute" },
    { id: "history",  label: "History" },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-white">Post-Quantum Wallet</h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-900/40 text-orange-400 border border-orange-800/50 uppercase tracking-wider">
              EXPERIMENTAL
            </span>
          </div>
          <p className="text-gray-500 text-sm">
            Hybrid ML-DSA-44 smart account on QMS Testnet (Chain {QMS_CHAIN_ID})
          </p>
        </div>
        <div className="flex items-center gap-2 bg-[#161618] border border-[#1f1f24] rounded-xl px-3 py-2 shrink-0">
          <span className={`w-2 h-2 rounded-full ${conn.isConnected && conn.isQmsNetwork ? "bg-green-400 animate-pulse" : "bg-red-500"}`} />
          <span className="text-xs text-gray-400">
            {conn.isConnected
              ? conn.isQmsNetwork
                ? `${conn.address?.slice(0, 6)}…${conn.address?.slice(-4)}`
                : "Wrong network"
              : "Not connected"}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-[#161618] border border-[#1f1f24] rounded-xl p-1 overflow-x-auto">
        {TABS.map(t => (
          <TabBtn key={t.id} id={t.id} active={activeTab} label={t.label} onClick={setActiveTab} />
        ))}
      </div>

      {/* Content */}
      {activeTab === "overview" && (
        <OverviewTab
          wallet={wallet}
          conn={conn}
          keyGenerated={keyGenFlag}
          contractState={contractState}
        />
      )}
      {activeTab === "keymgmt" && (
        <KeyManagementTab
          keyPairRef={keyPairRef}
          onKeyUpdated={handleKeyUpdated}
        />
      )}
      {activeTab === "account" && (
        <SmartAccountTab
          wallet={wallet}
          conn={conn}
          keyPairRef={keyPairRef}
          onWalletUpdated={handleWalletUpdated}
        />
      )}
      {activeTab === "execute" && (
        <SignExecuteTab
          wallet={wallet}
          conn={conn}
          keyPairRef={keyPairRef}
        />
      )}
      {activeTab === "history" && <HistoryTab />}
    </div>
  );
}
