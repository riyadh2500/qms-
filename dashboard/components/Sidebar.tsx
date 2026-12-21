"use client";

export type View = "dashboard" | "blocks" | "transactions" | "wallet" | "rpc-monitor" | "finality" | "pouw" | "quantum-lab" | "contract-playground" | "contract-interaction" | "deployed-contracts" | "dev-hub" | "developer-api" | "api-access" | "network-analytics" | "contract-analytics" | "portfolio-tracker" | "ecosystem-activity" | "pq-wallet" | "defi-wallet" | "defi-swap" | "defi-send" | "defi-liquidity" | "token-overview";

interface NavItem {
  label: string;
  icon:  React.ReactNode;
  view:  View;
}

interface SidebarProps {
  activeView: View;
  onNavigate: (view: View) => void;
}

const navGroups: { section: string; items: NavItem[] }[] = [
  {
    section: "DEFI",
    items: [
      {
        label: "Token Overview",
        view:  "token-overview",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M11 3.055A9.001 9.001 0 0120.945 13H11V3.055zM20.945 13A9 9 0 1113 3.055V13h7.945z" />
          </svg>
        ),
      },
      {
        label: "Swap",
        view:  "defi-swap",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
        ),
      },
      {
        label: "Send",
        view:  "defi-send",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
        ),
      },
      {
        label: "Liquidity",
        view:  "defi-liquidity",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        ),
      },
    ],
  },
  {
    section: "NAVIGATION",
    items: [
      {
        label: "Dashboard",
        view:  "dashboard",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 14a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1v-5zM14 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM14 14a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1h-4a1 1 0 01-1-1v-5z" />
          </svg>
        ),
      },
      {
        label: "Block Explorer",
        view:  "blocks",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
        ),
      },
      {
        label: "Transactions",
        view:  "transactions",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
        ),
      },
      {
        label: "RPC Monitor",
        view:  "rpc-monitor",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        ),
      },
      {
        label: "Finality",
        view:  "finality",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        ),
      },
      {
        label: "PoUW Explorer",
        view:  "pouw",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
          </svg>
        ),
      },
      {
        label: "Quantum Lab",
        view:  "quantum-lab",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        ),
      },
    ],
  },
  {
    section: "DEVELOPER",
    items: [
      {
        label: "Contract Playground",
        view:  "contract-playground",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          </svg>
        ),
      },
      {
        label: "Contract Interaction",
        view:  "contract-interaction",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        ),
      },
      {
        label: "Deployed Contracts",
        view:  "deployed-contracts",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
          </svg>
        ),
      },
      {
        label: "Developer Hub",
        view:  "dev-hub",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        ),
      },
      {
        label: "PQ Wallet",
        view:  "pq-wallet",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        ),
      },
      {
        label: "Developer API",
        view:  "developer-api",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        ),
      },
      {
        label: "API Access",
        view:  "api-access",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M15 7a4 4 0 11-8 0 4 4 0 018 0zM4 21v-1a7 7 0 0114 0v1" />
          </svg>
        ),
      },
    ],
  },
  {
    section: "ANALYTICS",
    items: [
      {
        label: "Network Analytics",
        view:  "network-analytics",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M11 3.055A9.001 9.001 0 0120.945 13H11V3.055z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M20.945 13A9 9 0 1113 3.055V13h7.945z" />
          </svg>
        ),
      },
      {
        label: "Contract Analytics",
        view:  "contract-analytics",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 17v-6h13M9 5h13M4 7a2 2 0 100-4 2 2 0 000 4zm0 14a2 2 0 100-4 2 2 0 000 4zm0-7a2 2 0 100-4 2 2 0 000 4z" />
          </svg>
        ),
      },
      {
        label: "Portfolio Tracker",
        view:  "portfolio-tracker",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M3 10h18M7 15h4m-8 4h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2z" />
          </svg>
        ),
      },
      {
        label: "Ecosystem Activity",
        view:  "ecosystem-activity",
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        ),
      },
    ],
  },
];

export default function Sidebar({ activeView, onNavigate }: SidebarProps) {
  const NAV_VIEWS: View[] = ["dashboard", "blocks", "transactions", "wallet", "rpc-monitor", "finality", "pouw", "quantum-lab", "contract-playground", "contract-interaction", "deployed-contracts", "dev-hub", "pq-wallet", "developer-api", "api-access", "network-analytics", "contract-analytics", "portfolio-tracker", "ecosystem-activity", "defi-wallet", "defi-swap", "defi-send", "defi-liquidity", "token-overview"];

  return (
    <aside className="w-56 h-screen overflow-y-auto bg-[#0d0d0f] border-r border-[#1f1f24] flex flex-col px-3 py-5 shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-3 mb-7">
        <div className="w-7 h-7 flex items-center justify-center shrink-0">
          {/* Hexagon/Diamond icon matching the image */}
          <svg className="w-7 h-7" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 4L6 10V22L16 28L26 22V10L16 4Z" fill="white" fillOpacity="0.95"/>
            <path d="M16 4L6 10L16 16L26 10L16 4Z" fill="white"/>
            <path d="M6 22L16 28L26 22L16 16L6 22Z" fill="white" fillOpacity="0.85"/>
            <circle cx="16" cy="16" r="3" fill="#0d0d0f"/>
          </svg>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-white font-semibold text-[17px] tracking-tight">QMS</span>
          <span className="text-white font-normal text-[17px] tracking-tight">Finance</span>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center gap-2 bg-[#111113] border border-[#1e1e22] hover:border-[#2a2a35]
                      rounded-xl px-3 py-2 mb-5 transition-colors cursor-pointer group">
        <svg className="w-3.5 h-3.5 text-gray-600 group-hover:text-gray-400 shrink-0 transition-colors"
          fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <span className="text-gray-600 text-xs group-hover:text-gray-400 transition-colors">Search…</span>
        <span className="ml-auto text-[10px] text-gray-700 bg-[#1a1a1f] px-1.5 py-0.5 rounded">⌘K</span>
      </div>

      {/* Nav Groups */}
      {navGroups.map((group) => (
        <div key={group.section} className="mb-4">
          <p className={`text-[10px] font-bold tracking-widest px-3 mb-2 ${
            group.section === "DEFI"
              ? "text-purple-500"
              : "text-gray-700"
          }`}>
            {group.section === "DEFI" ? "⬡ DEFI" : group.section}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const isActive = activeView === item.view && NAV_VIEWS.includes(item.view);
              const isDefi   = group.section === "DEFI";
              return (
                <li key={item.label}>
                  <button
                    onClick={() => onNavigate(item.view)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-150 ${
                      isActive
                        ? isDefi
                          ? "bg-gradient-to-r from-purple-700 to-pink-800/80 text-white font-medium shadow-sm shadow-purple-900/40"
                          : "bg-gradient-to-r from-purple-700 to-purple-900 text-white font-medium"
                        : "text-gray-500 hover:text-gray-200 hover:bg-[#161618]"
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </aside>
  );
}
