/**
 * contractService.ts
 * Smart contract compilation, deployment and interaction services for QMS Testnet.
 * Uses solc (browser-compiled) and viem for on-chain interactions.
 * Never stores private keys. All transactions require explicit wallet confirmation.
 */

const PRIMARY_RPC  = process.env.NEXT_PUBLIC_QMS_RPC_URL        ?? "https://rpc.testnet.qms.finance";
const FALLBACK_RPC = process.env.NEXT_PUBLIC_QMS_BACKUP_RPC_URL  ?? "https://qms-testnet.drpc.org";
const QMS_CHAIN_ID = 19480;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CompileResult {
  success:   boolean;
  contracts: CompiledContract[];
  errors:    CompileMessage[];
  warnings:  CompileMessage[];
  version:   string;
}

export interface CompiledContract {
  name:             string;
  abi:              AbiItem[];
  bytecode:         string;   // creation bytecode (hex, no 0x prefix)
  deployedBytecode: string;
  metadata:         string;
}

export interface CompileMessage {
  type:       "error" | "warning";
  message:    string;
  formattedMessage: string;
  sourceLocation?: { file: string; start: number; end: number };
  errorCode?: string;
}

export interface AbiItem {
  type:            string;
  name?:           string;
  inputs?:         AbiParam[];
  outputs?:        AbiParam[];
  stateMutability?: string;
  anonymous?:      boolean;
}

export interface AbiParam {
  name:         string;
  type:         string;
  internalType?: string;
  components?:  AbiParam[];
}

export interface GasEstimate {
  gasLimit:    bigint;
  gasPrice:    bigint;
  gasPriceGwei: string;
  estimatedCostWei:  bigint;
  estimatedCostQms:  string;
  success:     boolean;
  error?:      string;
}

export interface DeployResult {
  success:         boolean;
  txHash?:         string;
  contractAddress?: string;
  error?:          string;
  gasUsed?:        string;
}

export interface CallResult {
  success: boolean;
  data:    unknown;
  error?:  string;
}

export interface SavedContract {
  id:          string;
  name:        string;
  address:     string;
  chainId:     number;
  abi:         AbiItem[];
  txHash?:     string;
  deployedAt:  number; // unix ms
  notes?:      string;
}

// ─── Contract Templates ───────────────────────────────────────────────────────

export interface ContractTemplate {
  name:        string;
  description: string;
  source:      string;
}

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  {
    name:        "Simple Storage",
    description: "Store and retrieve a single uint256 value",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract SimpleStorage {
    uint256 private storedValue;

    event ValueChanged(uint256 newValue);

    function set(uint256 _value) public {
        storedValue = _value;
        emit ValueChanged(_value);
    }

    function get() public view returns (uint256) {
        return storedValue;
    }
}`,
  },
  {
    name:        "Counter",
    description: "Increment, decrement and reset a counter",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract Counter {
    uint256 public count;
    address public owner;

    event Incremented(uint256 newCount);
    event Decremented(uint256 newCount);
    event Reset();

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not the owner");
        _;
    }

    function increment() public {
        count += 1;
        emit Incremented(count);
    }

    function decrement() public {
        require(count > 0, "Counter: cannot go below zero");
        count -= 1;
        emit Decremented(count);
    }

    function reset() public onlyOwner {
        count = 0;
        emit Reset();
    }
}`,
  },
  {
    name:        "ERC-20 Token",
    description: "Basic ERC-20 fungible token",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract QMSToken {
    string public name;
    string public symbol;
    uint8  public decimals = 18;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory _name, string memory _symbol, uint256 _initialSupply) {
        name        = _name;
        symbol      = _symbol;
        totalSupply = _initialSupply * (10 ** decimals);
        balanceOf[msg.sender] = totalSupply;
        emit Transfer(address(0), msg.sender, totalSupply);
    }

    function transfer(address to, uint256 amount) public returns (bool) {
        require(balanceOf[msg.sender] >= amount, "Insufficient balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to]         += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) public returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) public returns (bool) {
        require(balanceOf[from]              >= amount, "Insufficient balance");
        require(allowance[from][msg.sender]  >= amount, "Allowance exceeded");
        allowance[from][msg.sender] -= amount;
        balanceOf[from]             -= amount;
        balanceOf[to]               += amount;
        emit Transfer(from, to, amount);
        return true;
    }
}`,
  },
  {
    name:        "Basic NFT",
    description: "Minimal ERC-721 NFT contract",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract BasicNFT {
    string public name   = "QMS NFT";
    string public symbol = "QNFT";

    uint256 private _tokenId;

    mapping(uint256 => address) public ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => address) public getApproved;
    mapping(uint256 => string)  private _tokenURIs;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);

    function mint(address to, string memory tokenURI) public returns (uint256) {
        require(to != address(0), "Mint to zero address");
        _tokenId++;
        uint256 id = _tokenId;
        ownerOf[id]     = to;
        balanceOf[to]  += 1;
        _tokenURIs[id]  = tokenURI;
        emit Transfer(address(0), to, id);
        return id;
    }

    function tokenURI(uint256 tokenId) public view returns (string memory) {
        require(ownerOf[tokenId] != address(0), "Token does not exist");
        return _tokenURIs[tokenId];
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        require(ownerOf[tokenId] == from, "Not the owner");
        require(msg.sender == from || msg.sender == getApproved[tokenId], "Not authorised");
        require(to != address(0), "Transfer to zero address");
        delete getApproved[tokenId];
        ownerOf[tokenId]  = to;
        balanceOf[from]  -= 1;
        balanceOf[to]    += 1;
        emit Transfer(from, to, tokenId);
    }

    function approve(address to, uint256 tokenId) public {
        require(ownerOf[tokenId] == msg.sender, "Not the owner");
        getApproved[tokenId] = to;
        emit Approval(msg.sender, to, tokenId);
    }

    function totalMinted() public view returns (uint256) {
        return _tokenId;
    }
}`,
  },
  {
    name:        "Ownable",
    description: "Contract with owner-only access control",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract Ownable {
    address public owner;
    address public pendingOwner;

    event OwnershipTransferInitiated(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    constructor() {
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Ownable: caller is not owner");
        _;
    }

    function initiateOwnershipTransfer(address newOwner) public onlyOwner {
        require(newOwner != address(0), "New owner is zero address");
        pendingOwner = newOwner;
        emit OwnershipTransferInitiated(owner, newOwner);
    }

    function acceptOwnership() public {
        require(msg.sender == pendingOwner, "Not the pending owner");
        emit OwnershipTransferred(owner, pendingOwner);
        owner        = pendingOwner;
        pendingOwner = address(0);
    }

    function renounceOwnership() public onlyOwner {
        emit OwnershipTransferred(owner, address(0));
        owner = address(0);
    }

    // Example owner-only function
    string public message = "Hello from QMS Testnet";

    function setMessage(string calldata newMessage) public onlyOwner {
        message = newMessage;
    }
}`,
  },
];

// ─── Compiler (browser-side via dynamic import) ───────────────────────────────

export async function compileSolidity(source: string, fileName = "Contract.sol"): Promise<CompileResult> {
  if (typeof window === "undefined") throw new Error("Compilation must run in the browser.");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const solcWrapper = (window as any).solc;
  if (!solcWrapper) {
    // Guard against duplicate script injection if compileSolidity is called
    // concurrently before the first script finishes loading.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pending = (window as any).__solcLoadingPromise as Promise<CompileResult> | undefined;
    if (pending) return pending;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const promise = new Promise<CompileResult>((resolve) => {
      // Check if the wrapper script tag is already in the DOM
      const existing = document.querySelector('script[data-solc-wrapper]');
      if (existing) {
        // Script is in DOM but window.solc not set yet — wait for onload via polling
        const poll = setInterval(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          if ((window as any).solc) {
            clearInterval(poll);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            resolve(compileSolidityInternal((window as any).solc, source, fileName));
          }
        }, 100);
        return;
      }

      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/solc@0.8.26/wrapper.js";
      script.setAttribute("data-solc-wrapper", "true");
      script.onload = async () => {
        try {
          const response = await fetch("https://binaries.soliditylang.org/wasm/soljson-v0.8.26+commit.8a97fa7a.js");
          if (!response.ok) throw new Error(`CDN fetch failed: HTTP ${response.status}`);
          const wasmCode = await response.text();
          // eslint-disable-next-line @typescript-eslint/no-implied-eval
          const solcModule = new Function(wasmCode + "; return Module;")();
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const solc = (window as any).wrapper(solcModule);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).solc = solc;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          delete (window as any).__solcLoadingPromise;
          resolve(compileSolidityInternal(solc, source, fileName));
        } catch (e) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          delete (window as any).__solcLoadingPromise;
          resolve({
            success: false, contracts: [],
            errors: [{ type: "error", message: `Compiler load failed: ${extractErrorMessage(e)}`, formattedMessage: "Failed to load Solidity compiler from CDN." }],
            warnings: [], version: "unknown",
          });
        }
      };
      script.onerror = () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        delete (window as any).__solcLoadingPromise;
        resolve({
          success: false, contracts: [], errors: [{ type: "error", message: "Failed to load Solidity compiler from CDN.", formattedMessage: "Failed to load compiler." }],
          warnings: [], version: "unknown",
        });
      };
      document.head.appendChild(script);
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__solcLoadingPromise = promise;
    return promise;
  }

  return compileSolidityInternal(solcWrapper, source, fileName);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function compileSolidityInternal(solc: any, source: string, fileName: string): CompileResult {
  const input = JSON.stringify({
    language: "Solidity",
    sources:  { [fileName]: { content: source } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        "*": { "*": ["abi", "evm.bytecode", "evm.deployedBytecode", "metadata"] },
      },
    },
  });

  let outputStr: string;
  try {
    outputStr = solc.compile(input);
  } catch (e) {
    return {
      success: false, contracts: [],
      errors: [{ type: "error", message: String(e), formattedMessage: String(e) }],
      warnings: [], version: solc.version?.() ?? "unknown",
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const output: any = JSON.parse(outputStr);
  const errors:   CompileMessage[] = [];
  const warnings: CompileMessage[] = [];

  for (const e of (output.errors ?? [])) {
    const msg: CompileMessage = {
      type:             e.severity === "error" ? "error" : "warning",
      message:          e.message,
      formattedMessage: e.formattedMessage ?? e.message,
      sourceLocation:   e.sourceLocation,
      errorCode:        e.errorCode,
    };
    if (e.severity === "error") errors.push(msg);
    else warnings.push(msg);
  }

  const contracts: CompiledContract[] = [];
  for (const [file, fileContracts] of Object.entries(output.contracts ?? {})) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const [name, contract] of Object.entries(fileContracts as any)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const c = contract as any;
      contracts.push({
        name,
        abi:             c.abi ?? [],
        bytecode:        c.evm?.bytecode?.object        ?? "",
        deployedBytecode: c.evm?.deployedBytecode?.object ?? "",
        metadata:        c.metadata ?? "",
      });
      void file; // suppress unused variable
    }
  }

  return {
    success: errors.length === 0 && contracts.length > 0,
    contracts,
    errors,
    warnings,
    version: solc.version?.() ?? "0.8.26",
  };
}

// ─── Raw RPC helper ───────────────────────────────────────────────────────────

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  for (const url of [PRIMARY_RPC, FALLBACK_RPC]) {
    try {
      const res  = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) continue;
      const json = await res.json() as { result?: T; error?: { message: string } };
      if (json.error) throw new Error(json.error.message);
      // Note: result may be null for valid responses (e.g. unknown tx hash returns null)
      if (json.result === undefined && !("result" in json)) throw new Error("No result field in response");
      return json.result as T;
    } catch (e) { if (url === FALLBACK_RPC) throw e; }
  }
  throw new Error("All RPC endpoints failed");
}

// ─── Error extraction ────────────────────────────────────────────────────────
// viem throws structured error objects (e.g. ContractFunctionExecutionError)
// whose .toString() yields "[object Object]". Extract the most useful string.

function extractErrorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e == null) return "Unknown error";
  if (e instanceof Error) {
    // viem errors carry a human-readable shortMessage
    const viemErr = e as Error & { shortMessage?: string; details?: string };
    if (viemErr.shortMessage) return viemErr.shortMessage;
    if (e.message) return e.message;
  }
  // Last resort: try JSON, fall back to constructor name
  try {
    const j = JSON.stringify(e);
    if (j && j !== "{}") return j;
  } catch { /* ignore */ }
  return (e as { constructor?: { name?: string } })?.constructor?.name ?? "Unknown error";
}

// ─── Gas Estimation ───────────────────────────────────────────────────────────

export async function estimateGas(txParams: {
  from?: string;
  to?:   string;
  data?: string;
  value?: string;
}): Promise<GasEstimate> {
  try {
    const [gasHex, gasPriceHex] = await Promise.all([
      rpc<string>("eth_estimateGas", [{ ...txParams }]),
      rpc<string>("eth_gasPrice", []),
    ]);
    const gasLimit   = BigInt(gasHex);
    const gasPrice   = BigInt(gasPriceHex);
    const cost       = gasLimit * gasPrice;
    const gwei       = Number(gasPrice) / 1e9;
    const qms        = Number(cost) / 1e18;
    return {
      gasLimit, gasPrice,
      gasPriceGwei:     gwei.toFixed(4),
      estimatedCostWei: cost,
      estimatedCostQms: qms.toFixed(8),
      success: true,
    };
  } catch (e) {
    return { gasLimit: 0n, gasPrice: 0n, gasPriceGwei: "—", estimatedCostWei: 0n, estimatedCostQms: "—", success: false, error: extractErrorMessage(e) };
  }
}

// ─── Contract Deployment ──────────────────────────────────────────────────────

export async function deployContract(
  bytecode:   string,
  abi:        AbiItem[],
  ctorArgs:   unknown[],
  fromAddress: string,
): Promise<DeployResult> {
  if (typeof window === "undefined") throw new Error("Deployment must run in the browser.");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found. Connect wallet first.");

  try {
    const { createPublicClient, http, encodeDeployData } = await import("viem");
    const { qmsTestnet } = await import("./walletService");

    // Encode constructor arguments
    let deployData: `0x${string}`;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      deployData = encodeDeployData({
        abi: abi as any,
        bytecode: `0x${bytecode}` as `0x${string}`,
        args: ctorArgs as any[],
      });
    } catch (e) {
      return { success: false, error: `Constructor encoding failed: ${extractErrorMessage(e)}` };
    }

    // publicClient for read-only calls (chain check, gas estimate, receipt)
    const publicClient = createPublicClient({ chain: qmsTestnet, transport: http(PRIMARY_RPC) });

    // Verify chain before submitting anything
    const chainId = await publicClient.getChainId();
    if (chainId !== QMS_CHAIN_ID) {
      return { success: false, error: `Wrong network. Switch to QMS Testnet (Chain ${QMS_CHAIN_ID}).` };
    }

    // Send deployment transaction via MetaMask (EIP-1193 eth_sendTransaction).
    // Try to estimate gas with a 20 % buffer; fall back to 600 000 if estimation fails.
    let gasHex = "0x" + (600_000n).toString(16);
    try {
      const estimated = await publicClient.estimateGas({
        data:    deployData,
        account: fromAddress as `0x${string}`,
      });
      // Add 50 % safety buffer (matches Phase 13 Step 3 verified estimate)
      gasHex = "0x" + ((estimated * 150n) / 100n).toString(16);
    } catch {
      // estimation failed — keep the fallback
    }

    const txHash = await eth.request({
      method: "eth_sendTransaction",
      params: [{
        from: fromAddress,
        data: deployData,
        gas:  gasHex,
      }],
    }) as string;

    // Wait for receipt
    const receipt = await publicClient.waitForTransactionReceipt({
      hash:    txHash as `0x${string}`,
      timeout: 60_000,
    });

    return {
      success:         receipt.status === "success",
      txHash:          receipt.transactionHash,
      contractAddress: receipt.contractAddress ?? undefined,
      gasUsed:         receipt.gasUsed.toString(),
      error:           receipt.status !== "success" ? "Transaction reverted" : undefined,
    };
  } catch (e: unknown) {
    const msg = extractErrorMessage(e);
    if (msg.includes("4001") || msg.toLowerCase().includes("reject")) {
      return { success: false, error: "Transaction rejected by user." };
    }
    return { success: false, error: msg };
  }
}

// ─── Contract Read Call ───────────────────────────────────────────────────────

export async function callContractRead(
  contractAddress: string,
  abi:             AbiItem[],
  functionName:    string,
  args:            unknown[],
): Promise<CallResult> {
  try {
    const { createPublicClient, http } = await import("viem");
    const { qmsTestnet } = await import("./walletService");

    const client = createPublicClient({ chain: qmsTestnet, transport: http(PRIMARY_RPC) });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data   = await client.readContract({
      address:      contractAddress as `0x${string}`,
      abi:          abi as any,
      functionName,
      args:         args as any[],
    });
    return { success: true, data };
  } catch (e) {
    return { success: false, data: null, error: extractErrorMessage(e) };
  }
}

// ─── Contract Write Call ──────────────────────────────────────────────────────

export async function callContractWrite(
  contractAddress: string,
  abi:             AbiItem[],
  functionName:    string,
  args:            unknown[],
  fromAddress:     string,
  value:           bigint = 0n,
): Promise<CallResult> {
  if (typeof window === "undefined") throw new Error("Write must run in browser.");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found.");

  try {
    const { encodeFunctionData, createPublicClient, http } = await import("viem");
    const { qmsTestnet } = await import("./walletService");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = encodeFunctionData({ abi: abi as any, functionName, args: args as any[] });

    const txHash = await eth.request({
      method: "eth_sendTransaction",
      params: [{
        from:  fromAddress,
        to:    contractAddress,
        data,
        value: "0x" + value.toString(16),
      }],
    }) as string;

    const client  = createPublicClient({ chain: qmsTestnet, transport: http(PRIMARY_RPC) });
    const receipt = await client.waitForTransactionReceipt({ hash: txHash as `0x${string}`, timeout: 60_000 });

    return { success: receipt.status === "success", data: receipt.transactionHash, error: receipt.status !== "success" ? "Transaction reverted" : undefined };
  } catch (e: unknown) {
    const msg = extractErrorMessage(e);
    if (msg.includes("4001") || msg.toLowerCase().includes("reject")) return { success: false, data: null, error: "Transaction rejected by user." };
    return { success: false, data: null, error: msg };
  }
}

// ─── Contract Library (localStorage — non-sensitive metadata only) ────────────

const LIBRARY_KEY = "qms_contract_library";

export function loadContractLibrary(): SavedContract[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    // Filter out any malformed records (must have id, name, address, chainId)
    return (parsed as SavedContract[]).filter(
      c => c && typeof c.id === "string" && typeof c.address === "string" && typeof c.name === "string"
    );
  } catch { return []; }
}

export function saveContractToLibrary(contract: SavedContract): void {
  const lib = loadContractLibrary();
  const existing = lib.findIndex(c => c.id === contract.id);
  if (existing >= 0) lib[existing] = contract;
  else lib.unshift(contract);
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib));
}

export function removeContractFromLibrary(id: string): void {
  const lib = loadContractLibrary().filter(c => c.id !== id);
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib));
}

export function generateContractId(): string {
  return `qms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
