/**
 * walletService.ts
 * Handles MetaMask / EIP-1193 wallet interactions using window.ethereum directly.
 * Uses viem for balance fetching and transaction broadcasting.
 * Never stores private keys or seed phrases.
 */
import { createPublicClient, createWalletClient, custom, http, parseEther, formatEther, isAddress } from "viem";
import type { Chain } from "viem";

// ─── QMS Testnet chain definition ─────────────────────────────────────────────

export const qmsTestnet: Chain = {
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.qms.finance"] },
    public:  { http: ["https://rpc.testnet.qms.finance"] },
  },
};

export const QMS_CHAIN_ID     = 19480;
export const QMS_CHAIN_ID_HEX = "0x4c18";
export const PRIMARY_RPC      = "https://rpc.testnet.qms.finance";
export const FALLBACK_RPC     = "https://qms-testnet.drpc.org";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WalletState {
  isConnected:  boolean;
  address:      string | null;
  chainId:      number | null;
  isQmsNetwork: boolean;
}

export interface SendTxParams {
  to:     string;
  amount: string; // human-readable QMS amount e.g. "1.5"
}

export interface SendTxResult {
  hash:    string;
  success: boolean;
  error?:  string;
}

export interface ValidationResult {
  valid:   boolean;
  error?:  string;
}

// ─── EIP-1193 provider check ──────────────────────────────────────────────────

function getProvider(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) return null;
  return eth as Record<string, unknown>;
}

export function isMetaMaskAvailable(): boolean {
  return getProvider() !== null;
}

// ─── Connect ──────────────────────────────────────────────────────────────────

export async function connectWallet(): Promise<WalletState> {
  const provider = getProvider();
  if (!provider) throw new Error("MetaMask is not installed. Please install MetaMask to continue.");

  // Request accounts — this triggers the MetaMask popup
  const accounts = await (provider.request as Function)({
    method: "eth_requestAccounts",
  }) as string[];

  if (!accounts || accounts.length === 0) throw new Error("No accounts returned from wallet.");

  const chainIdHex = await (provider.request as Function)({ method: "eth_chainId" }) as string;
  const chainId    = parseInt(chainIdHex, 16);

  return {
    isConnected:  true,
    address:      accounts[0],
    chainId,
    isQmsNetwork: chainId === QMS_CHAIN_ID,
  };
}

export async function disconnectWallet(): Promise<void> {
  // EIP-1193 has no disconnect method — we just clear local state.
  // Some wallets support wallet_revokePermissions.
  const provider = getProvider();
  if (!provider) return;
  try {
    await (provider.request as Function)({
      method: "wallet_revokePermissions",
      params: [{ eth_accounts: {} }],
    });
  } catch {
    // wallet_revokePermissions not supported by all wallets — that's fine
  }
}

export async function getConnectedAccounts(): Promise<WalletState> {
  const provider = getProvider();
  if (!provider) return { isConnected: false, address: null, chainId: null, isQmsNetwork: false };

  try {
    const accounts = await (provider.request as Function)({ method: "eth_accounts" }) as string[];
    if (!accounts || accounts.length === 0) return { isConnected: false, address: null, chainId: null, isQmsNetwork: false };

    const chainIdHex = await (provider.request as Function)({ method: "eth_chainId" }) as string;
    const chainId    = parseInt(chainIdHex, 16);

    return {
      isConnected:  true,
      address:      accounts[0],
      chainId,
      isQmsNetwork: chainId === QMS_CHAIN_ID,
    };
  } catch {
    return { isConnected: false, address: null, chainId: null, isQmsNetwork: false };
  }
}

// ─── Network switching ────────────────────────────────────────────────────────

export async function switchToQmsTestnet(): Promise<void> {
  const provider = getProvider();
  if (!provider) throw new Error("MetaMask not found.");

  try {
    await (provider.request as Function)({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: QMS_CHAIN_ID_HEX }],
    });
  } catch (err: unknown) {
    // Error code 4902 = chain not added yet
    if (err && typeof err === "object" && "code" in err && (err as { code: number }).code === 4902) {
      await addQmsTestnet();
    } else {
      throw err;
    }
  }
}

export async function addQmsTestnet(): Promise<void> {
  const provider = getProvider();
  if (!provider) throw new Error("MetaMask not found.");

  await (provider.request as Function)({
    method: "wallet_addEthereumChain",
    params: [{
      chainId:         QMS_CHAIN_ID_HEX,
      chainName:       "QMS Testnet",
      nativeCurrency:  { name: "QMS", symbol: "QMS", decimals: 18 },
      rpcUrls:         [PRIMARY_RPC],
      blockExplorerUrls: null,
    }],
  });
}

// ─── Balance ──────────────────────────────────────────────────────────────────

export async function getQmsBalance(address: string): Promise<string> {
  const client = createPublicClient({
    chain: qmsTestnet,
    transport: http(PRIMARY_RPC, { timeout: 15_000 }),
  });
  try {
    const balance = await client.getBalance({ address: address as `0x${string}` });
    return formatEther(balance);
  } catch {
    // Try fallback
    const fallbackClient = createPublicClient({
      chain: qmsTestnet,
      transport: http(FALLBACK_RPC, { timeout: 15_000 }),
    });
    const balance = await fallbackClient.getBalance({ address: address as `0x${string}` });
    return formatEther(balance);
  }
}

// ─── Send transaction ─────────────────────────────────────────────────────────

export function validateSendParams(params: SendTxParams, currentBalance: string): ValidationResult {
  if (!params.to || !isAddress(params.to)) {
    return { valid: false, error: "Invalid recipient address. Must be a valid 0x EVM address." };
  }
  const amount = parseFloat(params.amount);
  if (isNaN(amount) || amount <= 0) {
    return { valid: false, error: "Invalid amount. Must be a positive number." };
  }
  const balance = parseFloat(currentBalance);
  // Keep a small gas buffer (0.001 QMS) so the user has enough for the transaction fee
  const GAS_BUFFER = 0.001;
  if (amount > balance - GAS_BUFFER) {
    return { valid: false, error: `Insufficient balance. You have ${balance.toFixed(6)} QMS (keeping ${GAS_BUFFER} QMS for gas).` };
  }
  if (amount <= 0) {
    return { valid: false, error: "Amount must be greater than zero." };
  }
  return { valid: true };
}

export async function sendQmsTransaction(params: SendTxParams): Promise<SendTxResult> {
  const provider = getProvider();
  if (!provider) throw new Error("MetaMask not found.");

  try {
    // viem's custom() transport requires EthereumProvider type
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const walletClient = createWalletClient({
      chain: qmsTestnet,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      transport: custom(provider as any),
    });

    const accounts = await walletClient.getAddresses();
    if (!accounts || accounts.length === 0) throw new Error("No connected account.");

    const hash = await walletClient.sendTransaction({
      account: accounts[0],
      to:      params.to as `0x${string}`,
      value:   parseEther(params.amount),
      chain:   qmsTestnet,
    });

    return { hash, success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // User rejected
    if (msg.includes("User rejected") || msg.includes("user rejected") || msg.includes("4001")) {
      return { hash: "", success: false, error: "Transaction rejected by user." };
    }
    return { hash: "", success: false, error: msg };
  }
}

// ─── Track transaction ────────────────────────────────────────────────────────

export async function waitForTransaction(hash: string): Promise<"success" | "failed"> {
  const client = createPublicClient({
    chain: qmsTestnet,
    transport: http(PRIMARY_RPC, { timeout: 60_000 }),
  });
  try {
    const receipt = await client.waitForTransactionReceipt({
      hash:    hash as `0x${string}`,
      timeout: 60_000,
    });
    return receipt.status === "success" ? "success" : "failed";
  } catch {
    return "failed";
  }
}

// ─── EIP-1193 event listeners ─────────────────────────────────────────────────

export function onAccountsChanged(cb: (accounts: string[]) => void): () => void {
  const provider = getProvider();
  if (!provider || typeof provider.on !== "function") return () => {};
  (provider.on as Function)("accountsChanged", cb);
  return () => {
    if (typeof provider.removeListener === "function") {
      (provider.removeListener as Function)("accountsChanged", cb);
    }
  };
}

export function onChainChanged(cb: (chainId: string) => void): () => void {
  const provider = getProvider();
  if (!provider || typeof provider.on !== "function") return () => {};
  (provider.on as Function)("chainChanged", cb);
  return () => {
    if (typeof provider.removeListener === "function") {
      (provider.removeListener as Function)("chainChanged", cb);
    }
  };
}
