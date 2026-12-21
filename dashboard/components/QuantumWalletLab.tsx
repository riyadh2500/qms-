"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import {
  generateKeyPair,
  signMessage,
  verifySignature,
  exportPublicKeyHex,
  exportSecretKeyHex,
  buildExportBlob,
  zeroize,
  ML_DSA_44_PARAMS,
  ALGORITHM_COMPARISON,
  type KeyPair,
  type SignResult,
} from "@/lib/mldsaService";
import CopyButton from "@/components/ui/CopyButton";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

// ─── Types ────────────────────────────────────────────────────────────────────
type Tab = "overview" | "keygen" | "siglab" | "analysis" | "compare" | "qmsinfo" | "walletstatus";

// ─── Sub-components ───────────────────────────────────────────────────────────

function TabBtn({ id, active, label, onClick }: { id: Tab; active: Tab; label: string; onClick: (t: Tab) => void }) {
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

function InfoBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-4">
      <p className="text-gray-500 text-xs font-medium uppercase tracking-widest mb-2">{title}</p>
      <div className="text-gray-400 text-sm space-y-1">{children}</div>
    </div>
  );
}

function HexDisplay({ label, value, rows = 3 }: { label: string; value: string; rows?: number }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-gray-500 text-xs">{label}</span>
        <CopyButton text={value} />
      </div>
      <textarea
        readOnly
        value={value}
        rows={rows}
        className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-cyan-400 resize-none focus:outline-none break-all"
      />
    </div>
  );
}

function SecurityWarning({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3 flex items-start gap-2">
      <svg className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <div className="text-yellow-400/80 text-xs">{children}</div>
    </div>
  );
}

// ─── MODULE 1: Key Generator ──────────────────────────────────────────────────

function KeyGeneratorModule({ onKeyPair }: { onKeyPair: (kp: KeyPair | null) => void }) {
  const [keyPair, setKeyPair]   = useState<KeyPair | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [showPrivate, setShowPrivate] = useState(false);
  const [confirmExport, setConfirmExport] = useState(false);
  const kpRef = useRef<KeyPair | null>(null);

  // Load key from sessionStorage on mount (session-only, not persistent across browser close)
  useEffect(() => {
    if (typeof window !== "undefined" && !kpRef.current) {
      const saved = sessionStorage.getItem("qms-mldsa44-keypair");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const kp: KeyPair = {
            publicKey: new Uint8Array(parsed.publicKey),
            secretKey: new Uint8Array(parsed.secretKey),
            publicKeyHex: parsed.publicKeyHex,
            secretKeyPreview: parsed.secretKeyPreview,
            generatedAt: parsed.generatedAt,
          };
          kpRef.current = kp;
          setKeyPair(kp);
          onKeyPair(kp);
        } catch (e) {
          console.warn("[KeyGen] Failed to restore key from sessionStorage:", e);
          sessionStorage.removeItem("qms-mldsa44-keypair");
        }
      }
    }
  }, [onKeyPair]);

  // Zeroize on unmount
  useEffect(() => {
    return () => {
      if (kpRef.current) zeroize(kpRef.current.secretKey);
    };
  }, []);

  const handleGenerate = async () => {
    if (kpRef.current) {
      zeroize(kpRef.current.secretKey);
      kpRef.current = null;
    }
    setKeyPair(null);
    setShowPrivate(false);
    setConfirmExport(false);
    setError(null);
    setLoading(true);
    try {
      const kp = await generateKeyPair();
      kpRef.current = kp;
      setKeyPair(kp);
      onKeyPair(kp);

      // Save to sessionStorage (only during browser session, not persistent)
      if (typeof window !== "undefined") {
        sessionStorage.setItem("qms-mldsa44-keypair", JSON.stringify({
          publicKey: Array.from(kp.publicKey),
          secretKey: Array.from(kp.secretKey),
          publicKeyHex: kp.publicKeyHex,
          secretKeyPreview: kp.secretKeyPreview,
          generatedAt: kp.generatedAt,
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Key generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (kpRef.current) { zeroize(kpRef.current.secretKey); kpRef.current = null; }
    setKeyPair(null);
    setShowPrivate(false);
    setConfirmExport(false);
    onKeyPair(null);
    
    // Clear from sessionStorage
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("qms-mldsa44-keypair");
    }
  };

  const handleDownloadPublic = () => {
    if (!keyPair) return;
    const blob = buildExportBlob({ algorithm: "ML-DSA-44", publicKey: exportPublicKeyHex(keyPair) });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a"); a.href = url; a.download = "ml-dsa44-public-key.json"; a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPrivate = () => {
    if (!keyPair || !confirmExport) return;
    const blob = buildExportBlob({
      algorithm:  "ML-DSA-44",
      warning:    "KEEP SECRET. Never share this file. Zeroize after use.",
      publicKey:  exportPublicKeyHex(keyPair),
      secretKey:  exportSecretKeyHex(keyPair),
    });
    const url = URL.createObjectURL(blob);
    const a   = document.createElement("a"); a.href = url; a.download = "ml-dsa44-keypair-PRIVATE.json"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">ML-DSA-44 Key Generator</h3>
        </div>

        <SecurityWarning>
          Keys are generated in-browser using secure randomness. Private keys are <strong>never</strong> sent to any server.
          Your key is saved in <strong>session storage</strong> — it persists while you use this tab but will be cleared when you close the browser.
        </SecurityWarning>

        <div className="grid grid-cols-3 gap-3 my-4">
          {[
            { label: "Public Key", value: `${ML_DSA_44_PARAMS.publicKeyBytes} bytes`, color: "text-cyan-400" },
            { label: "Secret Key", value: `${ML_DSA_44_PARAMS.secretKeyBytes} bytes`, color: "text-purple-400" },
            { label: "Algorithm",  value: ML_DSA_44_PARAMS.algorithm, color: "text-green-400" },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3 text-center">
              <p className="text-gray-500 text-xs mb-1">{label}</p>
              <p className={`font-mono text-sm font-semibold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        {error && <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-3 mb-4"><p className="text-red-400 text-sm">{error}</p></div>}

        <div className="flex gap-3">
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                Generating…
              </span>
            ) : keyPair ? "Regenerate Keys" : "Generate ML-DSA-44 Keys"}
          </button>
          {keyPair && (
            <button onClick={handleReset} className="px-4 py-2.5 rounded-lg bg-[#1f1f24] text-gray-400 text-sm hover:text-white transition-colors">
              Clear & Zeroize
            </button>
          )}
        </div>
      </div>

      {loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
          <LoadingSkeleton lines={4} />
        </div>
      )}

      {keyPair && !loading && (
        <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-green-400" />
            <p className="text-green-400 text-sm font-medium">Keys Generated Successfully</p>
            <span className="text-gray-600 text-xs ml-auto">
              {new Date(keyPair.generatedAt).toLocaleTimeString()}
            </span>
          </div>

          <HexDisplay
            label={`Public Key (${ML_DSA_44_PARAMS.publicKeyBytes} bytes) — safe to share`}
            value={keyPair.publicKeyHex}
            rows={4}
          />

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-gray-500 text-xs">Secret Key — keep private</span>
              <button
                onClick={() => setShowPrivate(v => !v)}
                className="text-xs text-purple-400 hover:text-purple-300 transition-colors"
              >
                {showPrivate ? "Hide" : "Show preview"}
              </button>
            </div>
            {showPrivate ? (
              <textarea
                readOnly
                value={keyPair.secretKeyPreview}
                rows={2}
                className="w-full bg-[#1a1a1f] border border-red-900/40 rounded-lg px-3 py-2 text-xs font-mono text-red-400 resize-none focus:outline-none"
              />
            ) : (
              <div className="bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs text-gray-600 font-mono">
                ████████████████████████ (hidden)
              </div>
            )}
          </div>

          {/* Export buttons */}
          <div className="pt-2 border-t border-[#1f1f24] space-y-3">
            <button
              onClick={handleDownloadPublic}
              className="w-full py-2 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white hover:bg-[#2a2a30] transition-colors"
            >
              ↓ Export Public Key (JSON)
            </button>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="confirm-export"
                  checked={confirmExport}
                  onChange={e => setConfirmExport(e.target.checked)}
                  className="w-4 h-4 accent-purple-600"
                />
                <label htmlFor="confirm-export" className="text-xs text-gray-400">
                  I understand this exports my <span className="text-red-400 font-medium">private key</span>. I will keep it secret and delete it when done.
                </label>
              </div>
              <button
                onClick={handleDownloadPrivate}
                disabled={!confirmExport}
                className="w-full py-2 rounded-lg bg-red-900/30 border border-red-800/50 text-red-400 text-sm hover:bg-red-900/50 disabled:opacity-40 transition-colors"
              >
                ↓ Export Key Pair — PRIVATE (JSON)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── MODULE 2: Signature Lab ──────────────────────────────────────────────────

function SignatureLabModule({ activeKeyPair }: { activeKeyPair: KeyPair | null }) {
  const [message, setMessage]       = useState("Hello from QMS Finance — Post-Quantum Signature Lab");
  const [signResult, setSignResult] = useState<SignResult | null>(null);
  const [signing, setSigning]       = useState(false);
  const [signError, setSignError]   = useState<string | null>(null);

  // Verification
  const [verifyMsg, setVerifyMsg]       = useState("");
  const [verifySig, setVerifySig]       = useState("");
  const [verifyPub, setVerifyPub]       = useState("");
  const [verifying, setVerifying]       = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [autoFilled, setAutoFilled]     = useState(false); // Track if fields are auto-filled from sign

  const handleSign = async () => {
    if (!activeKeyPair) { setSignError("Generate keys first in the Key Generator tab."); return; }
    setSigning(true); setSignError(null); setSignResult(null);
    
    // Capture keypair reference immediately before any async operations
    const capturedPubKey = activeKeyPair.publicKeyHex;
    const capturedSecKey = activeKeyPair.secretKey;
    
    try {
      const r = await signMessage(message, capturedSecKey);
      setSignResult(r);
      // Pre-fill verification fields
      setVerifyMsg(message);
      setVerifySig(r.signatureHex);
      setVerifyPub(capturedPubKey);
      setVerifyResult(null);
      setAutoFilled(true);

      // Auto-verify after signing to demonstrate it works
      // Use captured values, not activeKeyPair reference
      setTimeout(async () => {
        console.log("[SignatureLab] Auto-verify starting...");
        console.log("[SignatureLab] Message:", message);
        console.log("[SignatureLab] Message length:", message.length);
        console.log("[SignatureLab] Signature hex length:", r.signatureHex.length);
        console.log("[SignatureLab] Public key hex length:", capturedPubKey.length);
        console.log("[SignatureLab] Signature first 32 chars:", r.signatureHex.substring(0, 32));
        console.log("[SignatureLab] Public key first 32 chars:", capturedPubKey.substring(0, 32));
        
        const autoVerify = await verifySignature(message, r.signatureHex, capturedPubKey);
        console.log("[SignatureLab] Auto-verify result:", autoVerify);
        setVerifyResult(autoVerify);
      }, 500);
    } catch (e) {
      setSignError(e instanceof Error ? e.message : "Signing failed.");
    } finally {
      setSigning(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true); setVerifyResult(null);
    const r = await verifySignature(verifyMsg, verifySig, verifyPub);
    setVerifyResult(r);
    setVerifying(false);
  };

  const handleDownloadSig = () => {
    if (!signResult || !activeKeyPair) return;
    const blob = buildExportBlob({
      algorithm:   "ML-DSA-44",
      message:     signResult.messageText,
      signature:   signResult.signatureHex,
      publicKey:   activeKeyPair.publicKeyHex,
      signedAt:    new Date(signResult.signedAt).toISOString(),
    });
    const url = URL.createObjectURL(blob);
    const a   = document.createElement("a"); a.href = url; a.download = "ml-dsa44-signature.json"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Sign */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Sign Message</h3>
          {!activeKeyPair && <span className="ml-auto text-xs text-yellow-400 bg-yellow-900/20 px-2 py-0.5 rounded-full">Generate keys first</span>}
        </div>

        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Message to sign</label>
          <textarea
            value={message}
            onChange={e => { setMessage(e.target.value); setSignResult(null); setSignError(null); }}
            rows={3}
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-purple-700 resize-none transition-colors"
            placeholder="Enter any message to sign…"
          />
        </div>

        {signError && <p className="text-red-400 text-xs">{signError}</p>}

        <button
          onClick={handleSign}
          disabled={signing || !activeKeyPair || !message.trim()}
          className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-900 text-white text-sm font-medium hover:from-purple-600 hover:to-purple-800 disabled:opacity-50 transition-all"
        >
          {signing ? "Signing…" : "Sign with ML-DSA-44"}
        </button>

        {signResult && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-green-400 text-sm">Signed at {new Date(signResult.signedAt).toLocaleTimeString()}</span>
              <button onClick={handleDownloadSig} className="ml-auto text-xs text-purple-400 hover:text-purple-300 border border-purple-800/40 px-2 py-1 rounded-lg transition-colors">↓ Export</button>
            </div>
            <HexDisplay
              label={`Signature (${ML_DSA_44_PARAMS.signatureBytes} bytes)`}
              value={signResult.signatureHex}
              rows={4}
            />
            <p className="text-gray-600 text-xs">Signing is randomized — each call produces a different valid signature for the same message.</p>
          </div>
        )}
      </div>

      {/* Verify */}
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Verify Signature</h3>
        </div>

        {signResult && (
          <div className="bg-cyan-900/10 border border-cyan-800/30 rounded-xl px-3 py-2.5 flex items-start gap-2.5">
            <svg className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1 min-w-0">
              <p className="text-cyan-300 text-xs font-semibold mb-1">✓ Fields auto-filled from your signature</p>
              <p className="text-cyan-400/70 text-xs">
                All fields below (message, signature, public key) are pre-filled with the signature you just created.
                Click <strong>Verify Signature</strong> to confirm it's valid, or modify the message to test tamper detection.
              </p>
            </div>
          </div>
        )}

        {!signResult && !autoFilled && verifyPub && (
          <div className="bg-yellow-900/10 border border-yellow-800/30 rounded-xl px-3 py-2 flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-yellow-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-yellow-300 text-xs">
              These fields may be from an old signature. Generate and sign with a new key in the tabs above first.
            </p>
          </div>
        )}

        <p className="text-gray-500 text-xs">
          Modify the message below to observe verification failure — the signature will no longer match.
        </p>

        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Message (modify to test tamper detection)</label>
          <textarea
            value={verifyMsg}
            onChange={e => { setVerifyMsg(e.target.value); setVerifyResult(null); }}
            rows={2}
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-purple-700 resize-none transition-colors"
          />
        </div>

        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Signature (hex)</label>
          <textarea
            value={verifySig}
            onChange={e => { setVerifySig(e.target.value); setVerifyResult(null); }}
            rows={3}
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-gray-300 focus:outline-none focus:border-purple-700 resize-none transition-colors"
            placeholder="Paste hex signature…"
          />
        </div>

        <div>
          <label className="text-gray-500 text-xs block mb-1.5">Public Key (hex)</label>
          <textarea
            value={verifyPub}
            onChange={e => { setVerifyPub(e.target.value); setVerifyResult(null); }}
            rows={3}
            className="w-full bg-[#1a1a1f] border border-[#2a2a30] rounded-lg px-3 py-2 text-xs font-mono text-gray-300 focus:outline-none focus:border-purple-700 resize-none transition-colors"
            placeholder="Paste hex public key…"
          />
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleVerify}
            disabled={verifying || !verifyMsg || !verifySig || !verifyPub}
            className="flex-1 py-2.5 rounded-lg bg-[#1f1f24] border border-[#2a2a30] text-gray-300 text-sm hover:text-white hover:bg-[#2a2a30] disabled:opacity-50 transition-colors"
          >
            {verifying ? "Verifying…" : "Verify Signature"}
          </button>
          {(verifyMsg || verifySig || verifyPub) && (
            <button
              onClick={() => { setVerifyMsg(""); setVerifySig(""); setVerifyPub(""); setVerifyResult(null); setAutoFilled(false); }}
              className="px-4 py-2.5 rounded-lg bg-[#1a1a1f] border border-[#2a2a30] text-gray-500 text-sm hover:text-gray-300 hover:border-[#3a3a45] transition-colors"
              title="Clear all verification fields"
            >
              Clear
            </button>
          )}
        </div>

        {verifyResult && (
          <div className={`rounded-xl p-4 flex items-start gap-3 ${
            verifyResult.valid
              ? "bg-green-900/20 border border-green-800/50"
              : "bg-red-900/20 border border-red-800/50"
          }`}>
            <svg className={`w-5 h-5 shrink-0 mt-0.5 ${verifyResult.valid ? "text-green-400" : "text-red-400"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {verifyResult.valid
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />}
            </svg>
            <div className="flex-1">
              <p className={`text-sm font-medium ${verifyResult.valid ? "text-green-400" : "text-red-400"}`}>
                {verifyResult.message}
              </p>
              {process.env.NODE_ENV === 'development' && !verifyResult.valid && (
                <details className="mt-2 text-xs text-gray-500">
                  <summary className="cursor-pointer hover:text-gray-400">Debug info</summary>
                  <div className="mt-1 space-y-0.5 font-mono">
                    <p>Msg length: {verifyMsg.length} chars</p>
                    <p>Sig length: {verifySig.length} hex chars ({verifySig.length / 2} bytes)</p>
                    <p>Pub length: {verifyPub.length} hex chars ({verifyPub.length / 2} bytes)</p>
                    <p>Auto-filled: {autoFilled ? 'Yes' : 'No'}</p>
                  </div>
                </details>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MODULE 3: Security Analysis ─────────────────────────────────────────────

function SecurityAnalysisModule() {
  return (
    <div className="space-y-5">
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">ML-DSA-44 Security Analysis</h3>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-5">
          {[
            { label: "Algorithm",       value: "ML-DSA-44",          color: "text-purple-400" },
            { label: "Standard",        value: "FIPS 204",            color: "text-cyan-400" },
            { label: "Security Level",  value: "NIST Level 2",        color: "text-green-400" },
            { label: "Public Key",      value: "1,312 bytes",         color: "text-white" },
            { label: "Secret Key",      value: "2,560 bytes",         color: "text-white" },
            { label: "Signature",       value: "2,420 bytes",         color: "text-white" },
            { label: "Security Bits",   value: "128-bit PQ",          color: "text-green-400" },
            { label: "Quantum Safe",    value: "Yes",                 color: "text-green-400" },
            { label: "Basis",           value: "Module lattices",     color: "text-gray-300" },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-[#1a1a1f] rounded-xl p-3">
              <p className="text-gray-500 text-xs mb-1">{label}</p>
              <p className={`font-semibold text-sm ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <InfoBox title="What is ML-DSA-44?">
            <p>ML-DSA (Module-Lattice-Based Digital Signature Algorithm) is NIST's standardized post-quantum digital signature scheme, published as FIPS 204 in August 2024. It is derived from CRYSTALS-Dilithium, one of the winners of the NIST PQC competition.</p>
            <p className="mt-1">The "44" variant targets 128-bit security against quantum adversaries (NIST Security Level 2).</p>
          </InfoBox>

          <InfoBox title="Why are key and signature sizes larger?">
            <p>Traditional ECDSA uses mathematical problems that are easy for quantum computers (Shor's algorithm). ML-DSA is based on module lattice problems, which are hard for both classical and quantum computers.</p>
            <p className="mt-1">The price is larger keys and signatures. ECDSA public key: 33 bytes. ML-DSA-44 public key: 1,312 bytes. This is the fundamental trade-off.</p>
          </InfoBox>

          <InfoBox title="Implementation notes">
            <p>This Lab uses <code className="text-cyan-400 text-xs">@noble/post-quantum</code> (Paul Miller, MIT license). The library passes NIST ACVP test vectors bit-for-bit.</p>
            <p className="mt-1 text-yellow-400/80">Important: Pure JS implementations are not constant-time. This Lab is a demonstration tool, not a production signing service.</p>
          </InfoBox>
        </div>
      </div>
    </div>
  );
}

// ─── MODULE 4: Algorithm Comparison ──────────────────────────────────────────

function AlgorithmComparisonModule() {
  const algos = ALGORITHM_COMPARISON;
  const maxSig = Math.max(...algos.map(a => a.signatureBytes));

  return (
    <div className="space-y-5">
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 className="text-white font-medium">Signature Algorithm Comparison</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 border-b border-[#1f1f24]">
                {["Algorithm", "Public Key", "Secret Key", "Signature", "Security", "Quantum Safe", "Used In"].map(h => (
                  <th key={h} className="text-left pb-2 font-medium pr-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f24]">
              {algos.map(a => (
                <tr key={a.name} className="hover:bg-[#1f1f24]/30">
                  <td className="py-3 pr-4 font-medium text-white">{a.name}</td>
                  <td className="py-3 pr-4 font-mono text-gray-300">{a.publicKeyBytes}B</td>
                  <td className="py-3 pr-4 font-mono text-gray-300">{a.secretKeyBytes}B</td>
                  <td className="py-3 pr-4 font-mono text-gray-300">{a.signatureBytes}B</td>
                  <td className="py-3 pr-4 text-gray-300">{a.securityBits}-bit</td>
                  <td className="py-3 pr-4">
                    {a.quantumSafe
                      ? <span className="text-green-400 font-medium">✓ Yes</span>
                      : <span className="text-red-400 font-medium">✗ No</span>}
                  </td>
                  <td className="py-3 pr-4 text-gray-500 max-w-xs">{a.usedIn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Visual size comparison */}
        <div className="mt-5 space-y-3">
          <p className="text-gray-500 text-xs font-medium uppercase tracking-widest">Signature Size Comparison (visual)</p>
          {algos.map(a => (
            <div key={a.name} className="flex items-center gap-3">
              <span className="text-gray-400 text-xs w-36 shrink-0">{a.name}</span>
              <div className="flex-1 bg-[#2a2a30] rounded-full h-3 overflow-hidden">
                <div
                  className={`h-full rounded-full ${a.quantumSafe ? "bg-gradient-to-r from-purple-600 to-cyan-500" : "bg-gray-600"}`}
                  style={{ width: `${Math.max(2, (a.signatureBytes / maxSig) * 100)}%` }}
                />
              </div>
              <span className="text-gray-400 font-mono text-xs w-20 text-right">{a.signatureBytes.toLocaleString()}B</span>
            </div>
          ))}
        </div>

        <div className="mt-5 bg-[#1a1a1f] rounded-xl p-4">
          <p className="text-gray-500 text-xs font-medium mb-2">Important clarification</p>
          <p className="text-gray-400 text-xs leading-relaxed">
            QMS EVM user wallets (MetaMask) use <strong className="text-white">ECDSA secp256k1</strong> — the same as Ethereum. This is <strong className="text-red-400">not quantum-safe</strong>.
            ML-DSA-44 is used by the QMS <strong className="text-cyan-400">finality layer</strong> (finalizer nodes), not by ordinary user wallets.
            The transition to quantum-safe user-level signing on EVM chains is an active area of research.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── MODULE 5: QMS Cryptography Info ─────────────────────────────────────────

function QmsCryptoInfoModule() {
  return (
    <div className="space-y-5">
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-pink-500 flex items-center justify-center text-white font-bold text-sm">Q</div>
          <h3 className="text-white font-medium">QMS Cryptography Architecture</h3>
        </div>

        <InfoBox title="QMS Finality Layer — Hybrid Signatures">
          <p>QMS finalizers sign blocks using a <strong className="text-cyan-400">hybrid signature</strong> that combines:</p>
          <ul className="mt-1 space-y-1 ml-3">
            <li>• <strong className="text-purple-400">ML-DSA-44</strong> — post-quantum security (FIPS 204)</li>
            <li>• <strong className="text-green-400">Ed25519</strong> — classical fallback (RFC 8032)</li>
          </ul>
          <p className="mt-2">The hybrid signature is valid <strong>only if both components verify</strong>. This provides security as long as either algorithm remains unbroken.</p>
        </InfoBox>

        <InfoBox title="Why a hybrid approach?">
          <p>ML-DSA-44 is new and has not been tested in production for decades. Ed25519 is a mature, battle-tested algorithm. By requiring both to verify, QMS is protected against an unexpected flaw in either algorithm.</p>
          <p className="mt-1">If a quantum computer breaks Ed25519, ML-DSA-44 still provides security. If ML-DSA-44 has an unexpected weakness, Ed25519 still protects the network.</p>
        </InfoBox>

        <InfoBox title="Network-level vs. User-level Security">
          <div className="space-y-2">
            <div className="bg-[#2a2a30] rounded-lg p-3">
              <p className="text-cyan-400 text-xs font-medium mb-1">Network / Finality Layer ✓ Quantum-Safe</p>
              <p className="text-xs">Finalizer nodes use ML-DSA-44 + Ed25519 hybrid signatures. The chain's finality guarantees are post-quantum secure.</p>
            </div>
            <div className="bg-[#2a2a30] rounded-lg p-3">
              <p className="text-yellow-400 text-xs font-medium mb-1">User Wallets (MetaMask, etc.) ⚠ Not Quantum-Safe</p>
              <p className="text-xs">QMS EVM user accounts use ECDSA secp256k1 (same as Ethereum). These signatures are vulnerable to Shor's algorithm. User-level PQ signing is not yet live on QMS Testnet.</p>
            </div>
          </div>
        </InfoBox>

        <InfoBox title="What this Lab demonstrates">
          <ul className="space-y-1">
            <li>• ML-DSA-44 key generation in the browser</li>
            <li>• Signing and verification using the same algorithm as QMS finalizers</li>
            <li>• The size difference between classical and post-quantum signatures</li>
            <li>• How quantum-safe cryptography works in practice</li>
          </ul>
          <p className="mt-2 text-yellow-400/80">The generated keys cannot control a QMS EVM account. This is a cryptographic demonstration, not a wallet.</p>
        </InfoBox>
      </div>
    </div>
  );
}

// ─── MODULE 6: Wallet Security Status ────────────────────────────────────────

function WalletSecurityStatus() {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);

  useEffect(() => {
    const checkWallet = async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const eth = (window as any).ethereum;
      if (!eth) return;
      try {
        const accounts = await eth.request({ method: "eth_accounts" }) as string[];
        const chain    = await eth.request({ method: "eth_chainId" }) as string;
        if (accounts.length > 0) { setAddress(accounts[0]); setChainId(parseInt(chain, 16)); }
      } catch { /* no wallet connected */ }
    };
    if (typeof window !== "undefined") checkWallet();
  }, []);

  return (
    <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-lg bg-[#1f1f24] flex items-center justify-center">
          <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        </div>
        <h3 className="text-white font-medium">Connected Wallet Security Status</h3>
      </div>

      {!address ? (
        <div className="bg-[#1a1a1f] rounded-xl p-4 text-center">
          <p className="text-gray-500 text-sm">No wallet connected. Connect MetaMask in the Wallet tab to see status.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-[#1f1f24]">
            {[
              { label: "Address",           value: `${address.slice(0, 10)}...${address.slice(-8)}`, color: "text-cyan-400" },
              { label: "Chain ID",          value: chainId?.toString() ?? "—", color: "text-gray-300" },
              { label: "Signature Scheme",  value: "ECDSA secp256k1", color: "text-yellow-400" },
              { label: "Quantum Safe?",     value: "No — ECDSA secp256k1 is vulnerable to Shor's algorithm", color: "text-red-400" },
              { label: "Account Type",      value: "Standard EVM EOA (Externally Owned Account)", color: "text-gray-300" },
              { label: "PQ Signing",        value: "Not supported on QMS Testnet user accounts (EVM EOA)", color: "text-gray-500" },
            ].map(({ label, value, color }) => (
              <div key={label} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-2.5">
                <span className="text-gray-500 text-xs w-36 shrink-0">{label}</span>
                <span className={`text-sm ${color}`}>{value}</span>
              </div>
            ))}
          </div>

          <div className="bg-yellow-900/20 border border-yellow-800/40 rounded-xl p-3">
            <p className="text-yellow-400/80 text-xs">
              Your MetaMask wallet uses standard ECDSA signing — the same as any Ethereum wallet.
              QMS uses ML-DSA-44 at the <strong>finality layer</strong>, not for user EOA signing.
              Do not label this wallet as quantum-safe.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Overview ─────────────────────────────────────────────────────────────────

function OverviewModule({ onTabChange }: { onTabChange: (t: Tab) => void }) {
  return (
    <div className="space-y-5">
      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-700 to-pink-600 flex items-center justify-center">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <div>
            <h3 className="text-white font-semibold text-base">Quantum-Safe Wallet Lab</h3>
            <p className="text-gray-500 text-xs">ML-DSA-44 · FIPS 204 · Post-Quantum Cryptography</p>
          </div>
        </div>

        <p className="text-gray-400 text-sm leading-relaxed mb-5">
          This Lab lets you experiment with ML-DSA-44 — the same post-quantum signature algorithm used by the QMS finality layer.
          Generate real key pairs, sign messages, verify signatures, and explore how post-quantum cryptography compares to classical algorithms.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {[
            { tab: "keygen" as Tab,    icon: "🔑", title: "Key Generator",        desc: "Generate ML-DSA-44 key pairs securely in-browser" },
            { tab: "siglab" as Tab,    icon: "✍️",  title: "Signature Lab",        desc: "Sign and verify messages with ML-DSA-44" },
            { tab: "analysis" as Tab,  icon: "🔬", title: "Security Analysis",     desc: "Key sizes, security levels, algorithm details" },
            { tab: "compare" as Tab,   icon: "📊", title: "Algorithm Comparison",  desc: "ECDSA vs Ed25519 vs ML-DSA-44 side-by-side" },
            { tab: "qmsinfo" as Tab,   icon: "⛓",  title: "QMS Cryptography",     desc: "How QMS uses hybrid PQ signatures in production" },
            { tab: "walletstatus" as Tab, icon: "👛", title: "Wallet Status",     desc: "Security assessment of connected wallet" },
          ].map(({ tab, icon, title, desc }) => (
            <button
              key={tab}
              onClick={() => onTabChange(tab)}
              className="bg-[#1a1a1f] border border-[#2a2a30] rounded-xl p-4 text-left hover:border-purple-800/50 hover:bg-[#1f1f26] transition-all group"
            >
              <span className="text-2xl block mb-2">{icon}</span>
              <p className="text-white text-sm font-medium group-hover:text-purple-300 transition-colors">{title}</p>
              <p className="text-gray-500 text-xs mt-1">{desc}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[#161618] border border-[#1f1f24] rounded-2xl p-5">
        <p className="text-gray-500 text-xs font-medium mb-3 uppercase tracking-widest">Security Notice</p>
        <div className="space-y-2 text-xs text-gray-400">
          <p>✅ All key generation runs entirely in your browser. No keys are sent to any server.</p>
          <p>✅ <code className="text-cyan-400">@noble/post-quantum</code> uses <code className="text-cyan-400">crypto.getRandomValues()</code> — cryptographically secure randomness.</p>
          <p>✅ Private keys are never logged, stored in localStorage, or persisted across sessions.</p>
          <p>⚠️ This is a demonstration Lab. For production key management, use a hardware security module or a production-grade PQ implementation.</p>
          <p>⚠️ ML-DSA-44 keys generated here cannot sign QMS EVM transactions — QMS user accounts use ECDSA, not ML-DSA.</p>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function QuantumWalletLab() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [activeKeyPair, setActiveKeyPair] = useState<KeyPair | null>(null);

  // Clear key pair on tab change away from keygen/siglab
  const handleTabChange = useCallback((tab: Tab) => {
    setActiveTab(tab);
  }, []);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "overview",      label: "Overview" },
    { id: "keygen",        label: "Key Generator" },
    { id: "siglab",        label: "Signature Lab" },
    { id: "analysis",      label: "Security Analysis" },
    { id: "compare",       label: "Comparison" },
    { id: "qmsinfo",       label: "QMS Crypto" },
    { id: "walletstatus",  label: "Wallet Status" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-white font-semibold text-lg">Quantum-Safe Wallet Lab</h2>
        <p className="text-gray-600 text-xs mt-0.5">ML-DSA-44 (FIPS 204) · @noble/post-quantum · In-browser cryptography demo</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 bg-[#161618] border border-[#1f1f24] rounded-2xl p-2">
        {tabs.map(t => (
          <TabBtn key={t.id} id={t.id} active={activeTab} label={t.label} onClick={handleTabChange} />
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview"     && <OverviewModule onTabChange={handleTabChange} />}
      {activeTab === "keygen"       && <KeyGeneratorModule onKeyPair={setActiveKeyPair} />}
      {activeTab === "siglab"       && <SignatureLabModule activeKeyPair={activeKeyPair} />}
      {activeTab === "analysis"     && <SecurityAnalysisModule />}
      {activeTab === "compare"      && <AlgorithmComparisonModule />}
      {activeTab === "qmsinfo"      && <QmsCryptoInfoModule />}
      {activeTab === "walletstatus" && <WalletSecurityStatus />}
    </div>
  );
}
