process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const https = require("https");
const http = require("http");

function rpcCall(url, method, params) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    const isHttps = url.startsWith("https");
    const lib = isHttps ? https : http;
    const urlObj = new URL(url);
    const opts = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname || "/",
      method: "POST",
      rejectUnauthorized: false,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };
    const start = Date.now();
    const req = lib.request(opts, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        const latency = Date.now() - start;
        try {
          const json = JSON.parse(data);
          resolve({ method, latency, status: res.statusCode, result: json.result, error: json.error, raw: data.slice(0,200) });
        } catch(e) {
          resolve({ method, latency, status: res.statusCode, result: null, error: e.message, raw: data.slice(0,200) });
        }
      });
    });
    req.on("error", e => resolve({ method, latency: Date.now() - start, status: 0, result: null, error: e.message, raw: "" }));
    req.setTimeout(15000, () => { req.destroy(); });
    req.write(body);
    req.end();
  });
}

async function runTests() {
  const ENDPOINTS = [
    { name: "Primary", url: "https://rpc.testnet.qms.finance" },
    { name: "Backup",  url: "https://qms-testnet.drpc.org" }
  ];
  
  const tests = [
    { method: "eth_chainId",         params: [], expectedChain: "0x4c18" },
    { method: "eth_blockNumber",     params: [] },
    { method: "eth_getBlockByNumber",params: ["latest", false] },
    { method: "eth_getTransactionByHash", params: ["0x" + "0".repeat(64)], nullOk: true },
    { method: "eth_getBalance",      params: ["0x0000000000000000000000000000000000000000", "latest"] },
    { method: "eth_gasPrice",        params: [] },
    { method: "eth_estimateGas",     params: [{ from: "0x0000000000000000000000000000000000000001", to: "0x0000000000000000000000000000000000000002", value: "0x1" }] },
    { method: "eth_call",            params: [{ to: "0x0000000000000000000000000000000000000000", data: "0x" }, "latest"], nullOk: true },
  ];
  
  for (const ep of ENDPOINTS) {
    console.log(`\n=== ${ep.name} RPC: ${ep.url} ===`);
    for (const t of tests) {
      const r = await rpcCall(ep.url, t.method, t.params);
      let status;
      if (r.error && !r.result && r.result !== null) {
        status = "FAILED: " + JSON.stringify(r.error).slice(0,80);
      } else if (r.result === null && t.nullOk) {
        status = "PASSED (null result = expected)";
      } else if (r.result === null && !t.nullOk) {
        status = "FAILED (null unexpected)";
      } else if (r.result !== undefined) {
        if (t.expectedChain && r.result !== t.expectedChain) {
          status = `FAILED (expected ${t.expectedChain} got ${r.result})`;
        } else {
          status = "PASSED";
        }
      } else {
        status = "UNKNOWN";
      }
      const val = r.result !== null && r.result !== undefined ? 
        (typeof r.result === "object" ? JSON.stringify(r.result).slice(0,100) : String(r.result).slice(0,100)) : "(null)";
      console.log(`  [${status}] ${t.method} (${r.latency}ms)`);
      if (r.result !== null && r.result !== undefined) {
        console.log(`    result: ${val}`);
      }
    }
  }
  
  // Block number cross-check
  console.log("\n=== CROSS-CHECK: Block Number Consistency ===");
  const primBlock = await rpcCall("https://rpc.testnet.qms.finance", "eth_blockNumber", []);
  const backBlock = await rpcCall("https://qms-testnet.drpc.org", "eth_blockNumber", []);
  if (primBlock.result && backBlock.result) {
    const p = parseInt(primBlock.result, 16);
    const b = parseInt(backBlock.result, 16);
    console.log(`  Primary: ${p} (#${primBlock.result})`);
    console.log(`  Backup:  ${b} (#${backBlock.result})`);
    console.log(`  Diff: ${Math.abs(p-b)} blocks`);
    console.log(`  Consistent: ${Math.abs(p-b) <= 5 ? "YES" : "DIVERGED"}`);
  }
}

runTests().catch(e => console.error("FATAL:", e.message));
