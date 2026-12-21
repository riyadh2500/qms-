const https = require("https");
const http = require("http");

function rpcCall(url, method, params) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    const isHttps = url.startsWith("https");
    const lib = isHttps ? https : http;
    const urlObj = new URL(url);
    const opts = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname,
      method: "POST",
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
          resolve({ method, latency, status: res.statusCode, result: json.result, error: json.error });
        } catch(e) {
          resolve({ method, latency, status: res.statusCode, result: null, error: e.message });
        }
      });
    });
    req.on("error", e => resolve({ method, latency: Date.now() - start, status: 0, result: null, error: e.message }));
    req.setTimeout(15000, () => { req.destroy(); });
    req.write(body);
    req.end();
  });
}

async function runTests() {
  const PRIMARY = "https://rpc.testnet.qms.finance";
  const BACKUP  = "https://qms-testnet.drpc.org";
  
  const tests = [
    { method: "eth_chainId",         params: [] },
    { method: "eth_blockNumber",     params: [] },
    { method: "eth_getBlockByNumber",params: ["latest", false] },
    { method: "eth_getTransactionByHash", params: ["0x" + "0".repeat(64)] },
    { method: "eth_getBalance",      params: ["0x0000000000000000000000000000000000000000", "latest"] },
    { method: "eth_gasPrice",        params: [] },
    { method: "eth_estimateGas",     params: [{ from: "0x0000000000000000000000000000000000000001", to: "0x0000000000000000000000000000000000000002", value: "0x1" }] },
    { method: "eth_call",            params: [{ to: "0x0000000000000000000000000000000000000000", data: "0x" }, "latest"] },
  ];
  
  console.log("=== PRIMARY RPC:", PRIMARY, "===");
  for (const t of tests) {
    const r = await rpcCall(PRIMARY, t.method, t.params);
    const pass = r.result !== undefined && !r.error;
    // For eth_getTransactionByHash with zero hash, null result is expected (not an error)
    const passActual = (r.result !== undefined) || (t.method === "eth_getTransactionByHash" && r.result === null && !r.error) || (t.method === "eth_call" && r.result !== undefined);
    const status = (r.result !== undefined && r.result !== null) ? "PASSED" :
                   (r.result === null && t.method === "eth_getTransactionByHash") ? "PASSED(null=not found)" :
                   (r.result === null && t.method === "eth_call") ? "PASSED(null)" :
                   r.error ? "FAILED: " + JSON.stringify(r.error) : "PASSED";
    const val = r.result !== null && r.result !== undefined ? 
      (typeof r.result === "object" ? JSON.stringify(r.result).slice(0,80) : String(r.result).slice(0,80)) : "null";
    console.log(`  [${status}] ${t.method} (${r.latency}ms) => ${val}`);
  }
  
  console.log("\n=== BACKUP RPC:", BACKUP, "===");
  for (const t of tests) {
    const r = await rpcCall(BACKUP, t.method, t.params);
    const status = (r.result !== undefined && r.result !== null) ? "PASSED" :
                   (r.result === null && (t.method === "eth_getTransactionByHash" || t.method === "eth_call")) ? "PASSED(null)" :
                   r.error ? "FAILED: " + JSON.stringify(r.error) : "PASSED";
    const val = r.result !== null && r.result !== undefined ? 
      (typeof r.result === "object" ? JSON.stringify(r.result).slice(0,80) : String(r.result).slice(0,80)) : "null";
    console.log(`  [${status}] ${t.method} (${r.latency}ms) => ${val}`);
  }
}

runTests().catch(console.error);
