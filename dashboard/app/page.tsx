"use client";
import { useState } from "react";
import Sidebar, { type View } from "@/components/Sidebar";
import NetworkDashboard from "@/components/NetworkDashboard";
import BlockExplorer from "@/components/BlockExplorer";
import TransactionExplorer from "@/components/TransactionExplorer";
import WalletPanel from "@/components/WalletPanel";
import RpcMonitor from "@/components/RpcMonitor";
import FinalityIntelligence from "@/components/FinalityIntelligence";
import PouwExplorer from "@/components/PouwExplorer";
import DeployedContracts from "@/components/DeployedContracts";
import PriceTicker from "@/components/PriceTicker";
import HeaderWallet from "@/components/HeaderWallet";
import DeveloperHub from "@/components/DeveloperHub";
import dynamic from "next/dynamic";
import type { AbiItem } from "@/lib/contractService";

// Browser-only components (editor/crypto/localStorage access)
const QuantumWalletLab = dynamic(() => import("@/components/QuantumWalletLab"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Quantum Lab…</span></div>,
});

const ContractPlayground = dynamic(() => import("@/components/ContractPlayground"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading IDE…</span></div>,
});

const ContractInteraction = dynamic(() => import("@/components/ContractInteraction"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading…</span></div>,
});

// Phase 6 views
const DeveloperApiDashboard = dynamic(() => import("@/components/DeveloperApiDashboard"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Developer API…</span></div>,
});

const ApiAccessPanel = dynamic(() => import("@/components/ApiAccessPanel"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading API Access…</span></div>,
});

const NetworkAnalytics = dynamic(() => import("@/components/NetworkAnalytics"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Network Analytics…</span></div>,
});

const ContractAnalytics = dynamic(() => import("@/components/ContractAnalytics"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Contract Analytics…</span></div>,
});

const PortfolioTracker = dynamic(() => import("@/components/PortfolioTracker"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Portfolio Tracker…</span></div>,
});

const EcosystemActivity = dynamic(() => import("@/components/EcosystemActivity"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Activity Feed…</span></div>,
});

const PQWallet = dynamic(() => import("@/components/PQWallet"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading PQ Wallet…</span></div>,
});

const SwapPanel = dynamic(() => import("@/components/SwapPanel"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Swap…</span></div>,
});

const SendPanel = dynamic(() => import("@/components/SendPanel"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Send…</span></div>,
});

const LiquidityPanel = dynamic(() => import("@/components/LiquidityPanel"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Liquidity…</span></div>,
});

const DefiPanel = dynamic(() => import("@/components/DefiPanel"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading DeFi…</span></div>,
});

const TokenOverview = dynamic(() => import("@/components/TokenOverview"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-64"><span className="text-gray-500 text-sm">Loading Token Overview…</span></div>,
});

const VIEW_LABELS: Record<View, string> = {
  dashboard:              "Overview",
  blocks:                 "Block Explorer",
  transactions:           "Transactions",
  wallet:                 "Wallet",
  "rpc-monitor":          "RPC Monitor",
  finality:               "Finality Intelligence",
  pouw:                   "PoUW Explorer",
  "quantum-lab":          "Quantum-Safe Wallet Lab",
  "contract-playground":  "Contract Playground",
  "contract-interaction": "Contract Interaction",
  "deployed-contracts":   "Deployed Contracts",
  "dev-hub":              "Developer Hub",
  "pq-wallet":            "Post-Quantum Wallet",
  "developer-api":        "Developer API",
  "api-access":           "API Access",
  "network-analytics":    "Network Analytics",
  "contract-analytics":   "Contract Analytics",
  "portfolio-tracker":    "Portfolio Tracker",
  "ecosystem-activity":   "Ecosystem Activity",
  "defi-wallet":          "DeFi — Wallet",
  "defi-swap":            "DeFi — Swap",
  "defi-send":            "DeFi — Send",
  "defi-liquidity":       "DeFi — Liquidity",
  "token-overview":       "Token Overview",
};

export default function Dashboard() {
  const [activeView, setActiveView]       = useState<View>("token-overview");
  const [selectedBlock, setSelectedBlock] = useState<bigint | null>(null);
  const [selectedTx, setSelectedTx]       = useState<string | null>(null);
  const [interactAddr, setInteractAddr]   = useState<string>("");
  const [interactAbi,  setInteractAbi]    = useState<AbiItem[]>([]);

  const navigateTo = (view: View) => {
    if (view !== "blocks")               setSelectedBlock(null);
    if (view !== "transactions")         setSelectedTx(null);
    if (view !== "contract-interaction") { setInteractAddr(""); setInteractAbi([]); }
    setActiveView(view);
  };

  const goToBlock = (n: bigint) => { setSelectedBlock(n); setActiveView("blocks"); };
  const goToTx    = (hash: string) => { setSelectedTx(hash); setActiveView("transactions"); };
  const goToInteract = (address: string, abi: AbiItem[]) => {
    setInteractAddr(address);
    setInteractAbi(abi);
    setActiveView("contract-interaction");
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0d0d0f]">
      <Sidebar activeView={activeView} onNavigate={navigateTo} />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex items-center justify-between px-6 py-3.5 border-b border-[#1a1a1f] bg-[#0d0d0f]/95 backdrop-blur-sm sticky top-0 z-10">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-sm">
            <span className="text-gray-600 hover:text-gray-400 cursor-pointer transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </span>
            <span className="text-gray-700">/</span>
            <span className="text-gray-500 text-xs">QMS</span>
            <span className="text-gray-700">/</span>
            <span className="text-white text-xs font-medium">{VIEW_LABELS[activeView]}</span>
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {/* Network pill */}
            <div className="flex items-center gap-2 bg-[#111113] border border-[#1e1e22] rounded-full px-3 py-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-50" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-400" />
              </span>
              <span className="text-gray-300 text-xs font-medium">QMS Testnet</span>
              <span className="text-gray-600 text-xs">19480</span>
            </div>

            {/* Explorer link */}
            <a
              href="https://testnet.qmsscan.io"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-[#111113] border border-[#1e1e22] hover:border-purple-800
                         rounded-full px-3 py-1.5 text-gray-500 hover:text-gray-300 text-xs transition-all"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              Explorer
            </a>

            {/* Wallet connect */}
            <HeaderWallet />
          </div>
        </header>

        {/* Price Ticker */}
        <PriceTicker />

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeView === "dashboard"              && <NetworkDashboard onBlockSelect={goToBlock} />}
          {activeView === "blocks"                 && <BlockExplorer initialBlock={selectedBlock} onTxSelect={goToTx} onBlockSelect={n => setSelectedBlock(n === 0n ? null : n)} />}
          {activeView === "transactions"           && <TransactionExplorer initialTxHash={selectedTx} onBlockSelect={goToBlock} />}
          {activeView === "wallet"                 && <WalletPanel onViewTx={goToTx} />}
          {activeView === "rpc-monitor"            && <RpcMonitor />}
          {activeView === "finality"               && <FinalityIntelligence onBlockSelect={goToBlock} />}
          {activeView === "pouw"                   && <PouwExplorer onBlockSelect={goToBlock} />}
          {activeView === "quantum-lab"            && <QuantumWalletLab />}
          {activeView === "contract-playground"    && <ContractPlayground />}
          {activeView === "contract-interaction"   && <ContractInteraction initialAddress={interactAddr} initialAbi={interactAbi} />}
          {activeView === "deployed-contracts"     && <DeployedContracts onInteract={goToInteract} />}
          {activeView === "dev-hub"                && <DeveloperHub />}
          {activeView === "developer-api"          && <DeveloperApiDashboard />}
          {activeView === "api-access"             && <ApiAccessPanel />}
          {activeView === "network-analytics"      && <NetworkAnalytics />}
          {activeView === "contract-analytics"      && <ContractAnalytics onViewChange={navigateTo} onGoBlock={goToBlock} onGoTx={goToTx} onInteract={goToInteract} />}
          {activeView === "portfolio-tracker"      && <PortfolioTracker onViewTx={goToTx} />}
          {activeView === "ecosystem-activity"     && <EcosystemActivity onBlockSelect={goToBlock} onViewTx={goToTx} />}
          {activeView === "pq-wallet"              && <PQWallet />}
          {activeView === "defi-wallet"            && <DefiPanel initialTab="wallet" />}
          {activeView === "defi-swap"              && <SwapPanel onNavigateToTx={goToTx} />}
          {activeView === "defi-send"              && <SendPanel onNavigateToTx={goToTx} />}
          {activeView === "defi-liquidity"         && <LiquidityPanel onNavigateToTx={goToTx} />}
          {activeView === "token-overview"         && <TokenOverview />}
        </main>
      </div>
    </div>
  );
}
