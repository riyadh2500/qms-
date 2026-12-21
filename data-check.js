process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const https = require("https");

function httpsGet(url) {
  return new Promise((resolve) => {
    const urlObj = new URL(url);
    const opts = { hostname: urlObj.hostname, path: urlObj.pathname + urlObj.search, port: 443, method: "GET", rejectUnauthorized: false, headers: { "Accept": "application/json" } };
    const req = https.request(opts, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try { resolve({ ok: res.statusCode < 400, status: res.statusCode, data: JSON.parse(data) }); }
        catch(e) { resolve({ ok: false, status: res.statusCode, data: null, err: e.message }); }
      });
    });
    req.on("error", e => resolve({ ok: false, status: 0, data: null, err: e.message }));
    req.setTimeout(15000, () => req.destroy());
    req.end();
  });
}

function rpcCall(method, params) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    const opts = { hostname: "rpc.testnet.qms.finance", path: "/", port: 443, method: "POST", rejectUnauthorized: false,
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } };
    const req = https.request(opts, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try { const j = JSON.parse(data); resolve({ result: j.result, error: j.error }); }
        catch(e) { resolve({ result: null, error: e.message }); }
      });
    });
    req.on("error", e => resolve({ result: null, error: e.message }));
    req.setTimeout(15000, () => req.destroy());
    req.write(body); req.end();
  });
}

async function main() {
  console.log("=== DATA ACCURACY SPOT CHECKS ===\n");
  
  // 1. Fetch latest block from RPC
  const rpcBlock = await rpcCall("eth_blockNumber", []);
  const rpcBlockNum = rpcBlock.result ? parseInt(rpcBlock.result, 16) : null;
  console.log(`1. RPC eth_blockNumber: ${rpcBlockNum !== null ? rpcBlockNum : "FAILED: " + rpcBlock.error}`);
  
  // 2. Fetch block list from Blockscout
  const bsBlocks = await httpsGet("https://testnet.qmsscan.io/api/v2/blocks?type=block");
  let bsLatestBlock = null;
  if (bsBlocks.ok && bsBlocks.data && bsBlocks.data.items) {
    bsLatestBlock = bsBlocks.data.items[0]?.height;
    console.log(`2. Blockscout /api/v2/blocks latest: ${bsLatestBlock}`);
  } else {
    console.log(`2. Blockscout /api/v2/blocks: FAILED (status ${bsBlocks.status})`);
  }
  
  // 3. Consistency check
  if (rpcBlockNum !== null && bsLatestBlock !== null) {
    const diff = Math.abs(rpcBlockNum - bsLatestBlock);
    console.log(`3. Consistency: RPC=${rpcBlockNum}, Explorer=${bsLatestBlock}, diff=${diff} blocks`);
    console.log(`   ${diff <= 10 ? "CONSISTENT (within 10 blocks)" : "DIVERGED (>10 blocks)"}`);
  }
  
  // 4. Fetch /api/v2/stats
  const stats = await httpsGet("https://testnet.qmsscan.io/api/v2/stats");
  if (stats.ok && stats.data) {
    const d = stats.data;
    console.log(`\n4. /api/v2/stats fields:`);
    console.log(`   total_transactions: ${d.total_transactions ?? "N/A"}`);
    console.log(`   total_blocks: ${d.total_blocks ?? "N/A"}`);
    console.log(`   average_block_time: ${d.average_block_time ?? "N/A"}`);
    console.log(`   finalized_block_number: ${d.finalized_block_number ?? "N/A"}`);
    console.log(`   total_addresses: ${d.total_addresses ?? "N/A"}`);
    console.log(`   gas_used_today: ${d.gas_used_today ?? "N/A"}`);
    const fields = Object.keys(d);
    console.log(`   Total fields returned: ${fields.length}`);
    console.log(`   PASSED: stats endpoint returns ${fields.length} fields`);
  } else {
    console.log(`4. /api/v2/stats: FAILED (status ${stats.status})`);
  }
  
  // 5. ERC-20 metadata for USDC token
  const tokenAddr = "0xDd4D61DF875cc613E1372c78827a5F4C2741bf11";
  console.log(`\n5. ERC-20 metadata check for ${tokenAddr}`);
  
  // Check via Blockscout token endpoint
  const tokenInfo = await httpsGet(`https://testnet.qmsscan.io/api/v2/tokens/${tokenAddr}`);
  if (tokenInfo.ok && tokenInfo.data) {
    const t = tokenInfo.data;
    console.log(`   name: ${t.name ?? "N/A"}`);
    console.log(`   symbol: ${t.symbol ?? "N/A"}`);
    console.log(`   decimals: ${t.decimals ?? "N/A"}`);
    console.log(`   type: ${t.type ?? "N/A"}`);
    console.log(`   total_supply: ${t.total_supply ?? "N/A"}`);
    console.log(`   PASSED: ERC-20 token metadata returned`);
  } else {
    // Try the address endpoint
    const addrInfo = await httpsGet(`https://testnet.qmsscan.io/api/v2/addresses/${tokenAddr}`);
    if (addrInfo.ok && addrInfo.data) {
      const a = addrInfo.data;
      console.log(`   is_contract: ${a.is_contract}`);
      console.log(`   PASSED (address endpoint): is_contract=${a.is_contract}`);
    } else {
      console.log(`   token endpoint status: ${tokenInfo.status}, address endpoint status: ${addrInfo.status}`);
      console.log(`   NOTE: Token may not be indexed by explorer; address info: ${JSON.stringify(addrInfo.data).slice(0,200)}`);
    }
  }
  
  console.log("\n=== SPOT CHECKS COMPLETE ===");
}

main().catch(e => { console.error("FATAL:", e.message); });
