/**
 * defiService.ts
 * QWAP DEX integration for QMS Testnet 2.
 * Handles token balances, swap quotes, liquidity, and approvals.
 * Never stores private keys. All transactions require MetaMask confirmation.
 *
 * Confirmed contract addresses (verified on-chain via RPC + Blockscout):
 *   WQMS:    0x9AA510295aC664A3d5A3182a3eFe959DE2B12c34
 *   USDC:    0xDd4D61DF875cc613E1372c78827a5F4C2741bf11
 *   Router:  0x59Ca63b6C1e0B42377edB27d93AA9c1a211f1cb1
 *   Factory: 0x2654735749D263ae355565a448d75c7D4184646b
 *   Pool:    0x4B27678442acd1C273dbA99E250eFdc6FEEBdB10
 */

const RPC_PRIMARY  = "https://rpc.testnet.qms.finance";
const RPC_FALLBACK = "https://qms-testnet.drpc.org";

// ─── QWAP Contract Addresses ──────────────────────────────────────────────────

export const QWAP = {
  WQMS:    "0x9AA510295aC664A3d5A3182a3eFe959DE2B12c34" as `0x${string}`,
  USDC:    "0xDd4D61DF875cc613E1372c78827a5F4C2741bf11" as `0x${string}`,
  ROUTER:  "0x59Ca63b6C1e0B42377edB27d93AA9c1a211f1cb1" as `0x${string}`,
  FACTORY: "0x2654735749D263ae355565a448d75c7D4184646b" as `0x${string}`,
  POOL:    "0x4B27678442acd1C273dbA99E250eFdc6FEEBdB10" as `0x${string}`,
} as const;

// ─── Token list ───────────────────────────────────────────────────────────────

export interface Token {
  symbol:   string;
  name:     string;
  address:  `0x${string}` | "NATIVE";
  decimals: number;
  color:    string;
}

export const TOKENS: Token[] = [
  {
    symbol:   "QMS",
    name:     "QMS (Native)",
    address:  "NATIVE",
    decimals: 18,
    color:    "text-purple-400",
  },
  {
    symbol:   "WQMS",
    name:     "Wrapped QMS",
    address:  QWAP.WQMS,
    decimals: 18,
    color:    "text-cyan-400",
  },
  {
    symbol:   "USDC",
    name:     "USD Coin",
    address:  QWAP.USDC,
    decimals: 6,
    color:    "text-green-400",
  },
];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TokenBalance {
  symbol:   string;
  address:  string;
  raw:      bigint;
  formatted: string;
  decimals: number;
}

export interface SwapQuote {
  amountIn:    bigint;
  amountOut:   bigint;
  amountOutMin: bigint; // with slippage
  path:        `0x${string}`[];
  priceImpact: string;
  rate:        string;
}

export interface PoolReserves {
  reserve0:    bigint;
  reserve1:    bigint;
  token0:      string;
  token1:      string;
  totalSupply: bigint;
}

export interface LiquidityPosition {
  lpBalance:   bigint;
  lpFormatted: string;
  share:       string; // "0.52%"
  token0Amount: string;
  token1Amount: string;
}

// ─── RPC helper ───────────────────────────────────────────────────────────────

async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  const body = JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 });
  for (const url of [RPC_PRIMARY, RPC_FALLBACK]) {
    try {
      const res  = await fetch(url, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal:  AbortSignal.timeout(12_000),
      });
      const json = await res.json() as { result?: T; error?: { message: string } };
      if (json.error) throw new Error(json.error.message);
      return json.result as T;
    } catch (e) {
      if (url === RPC_FALLBACK) throw e;
    }
  }
  throw new Error("All RPC endpoints failed");
}

function eth_call(to: string, data: string): Promise<string> {
  return rpcCall<string>("eth_call", [{ to, data }, "latest"]);
}

function hexToAddr(hex: string): string {
  if (!hex || hex.length < 66) return "0x" + "0".repeat(40);
  return "0x" + hex.slice(-40);
}

function hexToBigInt(hex: string): bigint {
  if (!hex || hex === "0x") return 0n;
  return BigInt(hex);
}

function formatUnits(value: bigint, decimals: number): string {
  if (value === 0n) return "0.000000";
  const divisor = 10n ** BigInt(decimals);
  const whole   = value / divisor;
  const frac    = value % divisor;
  const fracStr = frac.toString().padStart(decimals, "0").slice(0, 6);
  return `${whole}.${fracStr}`;
}

function parseUnits(value: string, decimals: number): bigint {
  const [whole, frac = ""] = value.split(".");
  const fracPadded = frac.padEnd(decimals, "0").slice(0, decimals);
  return BigInt(whole || "0") * (10n ** BigInt(decimals)) + BigInt(fracPadded || "0");
}

function padAddr(addr: string): string {
  return "000000000000000000000000" + addr.slice(2).toLowerCase();
}

function padUint256(n: bigint): string {
  return n.toString(16).padStart(64, "0");
}

// ─── ERC-20 helpers ───────────────────────────────────────────────────────────

export async function getErc20Balance(tokenAddr: string, walletAddr: string): Promise<bigint> {
  // balanceOf(address) = 0x70a08231
  const data   = "0x70a08231" + padAddr(walletAddr);
  const result = await eth_call(tokenAddr, data);
  return hexToBigInt(result);
}

export async function getErc20Allowance(tokenAddr: string, owner: string, spender: string): Promise<bigint> {
  // allowance(address,address) = 0xdd62ed3e
  const data   = "0xdd62ed3e" + padAddr(owner) + padAddr(spender);
  const result = await eth_call(tokenAddr, data);
  return hexToBigInt(result);
}

export async function getNativeBalance(walletAddr: string): Promise<bigint> {
  const result = await rpcCall<string>("eth_getBalance", [walletAddr, "latest"]);
  return hexToBigInt(result);
}

// ─── Get all token balances ───────────────────────────────────────────────────

export async function getAllBalances(walletAddr: string): Promise<TokenBalance[]> {
  const [native, wqms, usdc] = await Promise.all([
    getNativeBalance(walletAddr),
    getErc20Balance(QWAP.WQMS, walletAddr),
    getErc20Balance(QWAP.USDC, walletAddr),
  ]);

  return [
    { symbol: "QMS",  address: "NATIVE",    raw: native, formatted: formatUnits(native, 18), decimals: 18 },
    { symbol: "WQMS", address: QWAP.WQMS,   raw: wqms,   formatted: formatUnits(wqms, 18),   decimals: 18 },
    { symbol: "USDC", address: QWAP.USDC,   raw: usdc,   formatted: formatUnits(usdc, 6),    decimals: 6  },
  ];
}

// ─── Pool reserves ────────────────────────────────────────────────────────────

export async function getPoolReserves(): Promise<PoolReserves> {
  const [reservesHex, t0Hex, t1Hex, tsHex] = await Promise.all([
    eth_call(QWAP.POOL, "0x0902f1ac"),  // getReserves()
    eth_call(QWAP.POOL, "0x0dfe1681"),  // token0()
    eth_call(QWAP.POOL, "0xd21220a7"),  // token1()
    eth_call(QWAP.POOL, "0x18160ddd"),  // totalSupply()
  ]);

  // getReserves() returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)
  // ABI-encoded: each slot is 32 bytes (64 hex chars), strip 0x first
  const hex = reservesHex.startsWith("0x") ? reservesHex.slice(2) : reservesHex;

  // slot 0: reserve0 (uint112, right-aligned in 32 bytes)
  // slot 1: reserve1 (uint112, right-aligned in 32 bytes)
  // slot 2: blockTimestampLast (uint32)
  const reserve0 = BigInt("0x" + hex.slice(0,   64));
  const reserve1 = BigInt("0x" + hex.slice(64,  128));

  return {
    reserve0,
    reserve1,
    token0:      hexToAddr(t0Hex),
    token1:      hexToAddr(t1Hex),
    totalSupply: hexToBigInt(tsHex),
  };
}

// ─── Swap quote (Uniswap V2 formula) ─────────────────────────────────────────

export async function getSwapQuote(
  tokenIn:    Token,
  tokenOut:   Token,
  amountInHuman: string,
  slippagePct: number = 0.5,
): Promise<SwapQuote | null> {
  if (!amountInHuman || parseFloat(amountInHuman) <= 0) return null;

  try {
    const amountIn = parseUnits(amountInHuman, tokenIn.decimals);

    const inIsNative  = tokenIn.address  === "NATIVE";
    const outIsNative = tokenOut.address === "NATIVE";
    const inIsWQMS    = tokenIn.address  !== "NATIVE" && tokenIn.address.toLowerCase()  === QWAP.WQMS.toLowerCase();
    const outIsWQMS   = tokenOut.address !== "NATIVE" && tokenOut.address.toLowerCase() === QWAP.WQMS.toLowerCase();

    // ── QMS ↔ WQMS: 1:1 wrap/unwrap, no pool needed ──────────────────────
    if ((inIsNative && outIsWQMS) || (inIsWQMS && outIsNative)) {
      const amountOut    = amountIn;
      const amountOutMin = (amountOut * BigInt(Math.floor((1 - slippagePct / 100) * 10000))) / 10000n;
      return {
        amountIn,
        amountOut,
        amountOutMin,
        path:        inIsNative ? [QWAP.WQMS] : [QWAP.WQMS],
        priceImpact: "0.00%",
        rate:        "1.000000",
      };
    }

    const reserves = await getPoolReserves();
    const wqmsIsToken0 = reserves.token0.toLowerCase() === QWAP.WQMS.toLowerCase();

    let reserveIn:  bigint;
    let reserveOut: bigint;

    // QMS (native) swaps as WQMS through the pool
    const effectiveInIsWQMS  = inIsWQMS  || inIsNative;
    const effectiveOutIsWQMS = outIsWQMS || outIsNative;

    if (effectiveInIsWQMS && !effectiveOutIsWQMS) {
      // WQMS/QMS → USDC
      reserveIn  = wqmsIsToken0 ? reserves.reserve0 : reserves.reserve1;
      reserveOut = wqmsIsToken0 ? reserves.reserve1 : reserves.reserve0;
    } else if (!effectiveInIsWQMS && effectiveOutIsWQMS) {
      // USDC → WQMS/QMS
      reserveIn  = wqmsIsToken0 ? reserves.reserve1 : reserves.reserve0;
      reserveOut = wqmsIsToken0 ? reserves.reserve0 : reserves.reserve1;
    } else {
      return null; // same token or unsupported pair
    }

    if (reserveIn === 0n || reserveOut === 0n) return null;

    // Uniswap V2 getAmountOut: amountOut = (amountIn * 997 * reserveOut) / (reserveIn * 1000 + amountIn * 997)
    const amountInWithFee = amountIn * 997n;
    const numerator       = amountInWithFee * reserveOut;
    const denominator     = reserveIn * 1000n + amountInWithFee;
    const amountOut       = numerator / denominator;

    const slippageMultiplier = BigInt(Math.floor((1 - slippagePct / 100) * 10000));
    const amountOutMin       = (amountOut * slippageMultiplier) / 10000n;

    // Price impact
    const priceImpactBps = Number((amountIn * 10000n) / (reserveIn + amountIn));
    const priceImpact    = (priceImpactBps / 100).toFixed(2) + "%";

    // Rate
    const rate = (
      parseFloat(formatUnits(amountOut, tokenOut.decimals)) /
      parseFloat(formatUnits(amountIn,  tokenIn.decimals))
    ).toFixed(6);

    // Build swap path
    let path: `0x${string}`[];
    if (inIsNative && !effectiveOutIsWQMS) {
      // QMS → USDC: wrap QMS to WQMS then swap WQMS→USDC
      path = [QWAP.WQMS, QWAP.USDC];
    } else if (outIsNative && !effectiveInIsWQMS) {
      // USDC → QMS: swap USDC→WQMS then unwrap
      path = [QWAP.USDC, QWAP.WQMS];
    } else if (inIsWQMS) {
      path = [QWAP.WQMS, QWAP.USDC];
    } else {
      path = [QWAP.USDC, QWAP.WQMS];
    }

    return { amountIn, amountOut, amountOutMin, path, priceImpact, rate };
  } catch {
    return null;
  }
}

// ─── Approve ERC-20 ───────────────────────────────────────────────────────────

export async function approveToken(
  tokenAddr: string,
  spender:   string,
  amount:    bigint,
  from:      string,
): Promise<string> {
  // approve(address,uint256) = 0x095ea7b3
  const data = "0x095ea7b3" + padAddr(spender) + padUint256(amount);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth  = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: tokenAddr, data }],
  }) as Promise<string>;
}

// ─── Wrap QMS → WQMS ─────────────────────────────────────────────────────────

export async function wrapQms(amountWei: bigint, from: string): Promise<string> {
  // deposit() = 0xd0e30db0
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{
      from,
      to:    QWAP.WQMS,
      data:  "0xd0e30db0",
      value: "0x" + amountWei.toString(16),
    }],
  }) as Promise<string>;
}

// ─── Unwrap WQMS → QMS ───────────────────────────────────────────────────────

export async function unwrapWqms(amountWei: bigint, from: string): Promise<string> {
  // withdraw(uint256) = 0x2e1a7d4d
  const data = "0x2e1a7d4d" + padUint256(amountWei);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth  = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: QWAP.WQMS, data }],
  }) as Promise<string>;
}

// ─── Swap exact tokens ────────────────────────────────────────────────────────

export async function executeSwap(
  quote:    SwapQuote,
  tokenIn:  Token,
  tokenOut: Token,
  from:     string,
): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");

  const deadline   = BigInt(Math.floor(Date.now() / 1000) + 1200);
  const inIsNative = tokenIn.address  === "NATIVE";
  const outIsWQMS  = tokenOut.address !== "NATIVE" && tokenOut.address.toLowerCase() === QWAP.WQMS.toLowerCase();
  const outIsNative= tokenOut.address === "NATIVE";
  const inIsWQMS   = tokenIn.address  !== "NATIVE" && tokenIn.address.toLowerCase()  === QWAP.WQMS.toLowerCase();

  // ── QMS → WQMS: just deposit() ──────────────────────────────────────────
  if (inIsNative && outIsWQMS) {
    return eth.request({
      method: "eth_sendTransaction",
      params: [{
        from,
        to:    QWAP.WQMS,
        data:  "0xd0e30db0",   // deposit()
        value: "0x" + quote.amountIn.toString(16),
      }],
    }) as Promise<string>;
  }

  // ── WQMS → QMS: just withdraw() ─────────────────────────────────────────
  if (inIsWQMS && outIsNative) {
    const data = "0x2e1a7d4d" + padUint256(quote.amountIn);
    return eth.request({
      method: "eth_sendTransaction",
      params: [{ from, to: QWAP.WQMS, data }],
    }) as Promise<string>;
  }

  // ── QMS → USDC: swapExactETHForTokens ───────────────────────────────────
  if (inIsNative) {
    const data =
      "0x7ff36ab5" +
      padUint256(quote.amountOutMin) +
      padUint256(128n) +
      padAddr(from) +
      padUint256(deadline) +
      padUint256(BigInt(quote.path.length)) +
      quote.path.map(a => padAddr(a)).join("");

    return eth.request({
      method: "eth_sendTransaction",
      params: [{
        from,
        to:    QWAP.ROUTER,
        data,
        value: "0x" + quote.amountIn.toString(16),
      }],
    }) as Promise<string>;
  }

  // ── USDC → QMS: swapExactTokensForETH ───────────────────────────────────
  if (outIsNative) {
    const data =
      "0x18cbafe5" +
      padUint256(quote.amountIn) +
      padUint256(quote.amountOutMin) +
      padUint256(160n) +
      padAddr(from) +
      padUint256(deadline) +
      padUint256(BigInt(quote.path.length)) +
      quote.path.map(a => padAddr(a)).join("");

    return eth.request({
      method: "eth_sendTransaction",
      params: [{ from, to: QWAP.ROUTER, data }],
    }) as Promise<string>;
  }

  // ── ERC20 → ERC20: swapExactTokensForTokens ─────────────────────────────
  const data =
    "0x38ed1739" +
    padUint256(quote.amountIn) +
    padUint256(quote.amountOutMin) +
    padUint256(160n) +
    padAddr(from) +
    padUint256(deadline) +
    padUint256(BigInt(quote.path.length)) +
    quote.path.map(a => padAddr(a)).join("");

  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: QWAP.ROUTER, data }],
  }) as Promise<string>;
}

// ─── Send ERC-20 token ────────────────────────────────────────────────────────

export async function sendToken(
  tokenAddr: string,
  to:        string,
  amount:    bigint,
  from:      string,
): Promise<string> {
  // transfer(address,uint256) = 0xa9059cbb
  const data = "0xa9059cbb" + padAddr(to) + padUint256(amount);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth  = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: tokenAddr, data }],
  }) as Promise<string>;
}

// ─── Add liquidity ────────────────────────────────────────────────────────────

export async function addLiquidity(
  amountWQMS:    bigint,
  amountUSDC:    bigint,
  amountWQMSMin: bigint,
  amountUSDCMin: bigint,
  from:          string,
): Promise<string> {
  // addLiquidity(tokenA,tokenB,amountADesired,amountBDesired,amountAMin,amountBMin,to,deadline)
  // selector = 0xe8e33700
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
  const data =
    "0xe8e33700" +
    padAddr(QWAP.WQMS) +
    padAddr(QWAP.USDC) +
    padUint256(amountWQMS) +
    padUint256(amountUSDC) +
    padUint256(amountWQMSMin) +
    padUint256(amountUSDCMin) +
    padAddr(from) +
    padUint256(deadline);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: QWAP.ROUTER, data }],
  }) as Promise<string>;
}

// ─── Remove liquidity ─────────────────────────────────────────────────────────

export async function removeLiquidity(
  lpAmount:      bigint,
  amountWQMSMin: bigint,
  amountUSDCMin: bigint,
  from:          string,
): Promise<string> {
  // removeLiquidity(tokenA,tokenB,liquidity,amountAMin,amountBMin,to,deadline)
  // selector = 0xbaa2abde
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
  const data =
    "0xbaa2abde" +
    padAddr(QWAP.WQMS) +
    padAddr(QWAP.USDC) +
    padUint256(lpAmount) +
    padUint256(amountWQMSMin) +
    padUint256(amountUSDCMin) +
    padAddr(from) +
    padUint256(deadline);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eth = (window as any).ethereum;
  if (!eth) throw new Error("MetaMask not found");
  return eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: QWAP.ROUTER, data }],
  }) as Promise<string>;
}

// ─── Get LP position ──────────────────────────────────────────────────────────

export async function getLiquidityPosition(walletAddr: string): Promise<LiquidityPosition> {
  const [lpBalRaw, reserves] = await Promise.all([
    getErc20Balance(QWAP.POOL, walletAddr),
    getPoolReserves(),
  ]);

  const totalSupply = reserves.totalSupply;
  if (totalSupply === 0n) {
    return { lpBalance: 0n, lpFormatted: "0.000000", share: "0%", token0Amount: "0", token1Amount: "0" };
  }

  // Use high-precision share calculation to avoid BigInt division truncation
  const sharePct    = totalSupply > 0n
    ? (Number(lpBalRaw) / Number(totalSupply)) * 100
    : 0;
  const token0Amt   = totalSupply > 0n
    ? formatUnits((lpBalRaw * reserves.reserve0) / totalSupply, 18)
    : "0";
  const token1Amt   = totalSupply > 0n
    ? formatUnits((lpBalRaw * reserves.reserve1) / totalSupply, 6)
    : "0";

  // Use 10 decimal places so very small LP values still show
  const lpNum = Number(lpBalRaw) / 1e18;
  const lpFormatted = lpNum >= 0.000001
    ? lpNum.toFixed(6)
    : lpNum.toExponential(4);

  return {
    lpBalance:    lpBalRaw,
    lpFormatted,
    share:        sharePct.toFixed(6) + "%",
    token0Amount: token0Amt,
    token1Amount: token1Amt,
  };
}

// ─── Wait for tx ─────────────────────────────────────────────────────────────

export async function waitForTx(hash: string, timeout = 60_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await rpcCall<{ status: string } | null>("eth_getTransactionReceipt", [hash]);
      if (res?.status === "0x1") return true;
      if (res?.status === "0x0") return false;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 2000));
  }
  return false;
}

// ─── Re-exports ───────────────────────────────────────────────────────────────

export { formatUnits, parseUnits };
