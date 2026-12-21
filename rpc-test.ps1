$rpc = "https://rpc.testnet.qms.finance"
$backup = "https://qms-testnet.drpc.org"
$bs = "https://testnet.qmsscan.io/api/v2"
$out = @()

function Rpc($url, $method, $params) {
    $body = @{ jsonrpc="2.0"; id=1; method=$method; params=$params } | ConvertTo-Json -Depth 5 -Compress
    $t = [Diagnostics.Stopwatch]::StartNew()
    try {
        $r = Invoke-RestMethod -Uri $url -Method POST -Body $body -ContentType "application/json" -TimeoutSec 15
        $t.Stop()
        if ($r.error) { return "FAIL $($t.ElapsedMilliseconds)ms ERR:$($r.error.message)" }
        $val = if ($null -ne $r.result) { ($r.result | ConvertTo-Json -Compress -Depth 2) } else { "null" }
        return "PASS $($t.ElapsedMilliseconds)ms $($val.ToString().Substring(0,[Math]::Min(60,$val.ToString().Length)))"
    } catch {
        $t.Stop()
        return "FAIL $($t.ElapsedMilliseconds)ms $($_.Exception.Message)"
    }
}

$out += "=== PRIMARY RPC: $rpc ==="
$out += "eth_chainId: $(Rpc $rpc 'eth_chainId' @())"
$out += "eth_blockNumber: $(Rpc $rpc 'eth_blockNumber' @())"
$out += "eth_getBlockByNumber: $(Rpc $rpc 'eth_getBlockByNumber' @('latest',$false))"
$out += "eth_getTransactionByHash: $(Rpc $rpc 'eth_getTransactionByHash' @('0x0000000000000000000000000000000000000000000000000000000000000000'))"
$out += "eth_getBalance: $(Rpc $rpc 'eth_getBalance' @('0x0000000000000000000000000000000000000000','latest'))"
$out += "eth_gasPrice: $(Rpc $rpc 'eth_gasPrice' @())"
$out += "eth_estimateGas: $(Rpc $rpc 'eth_estimateGas' @(@{from='0x0000000000000000000000000000000000000001';to='0x0000000000000000000000000000000000000002';value='0x1'}))"
$out += "eth_call: $(Rpc $rpc 'eth_call' @(@{to='0x0000000000000000000000000000000000000000';data='0x'},'latest'))"

$out += ""
$out += "=== BACKUP RPC: $backup ==="
$out += "eth_chainId: $(Rpc $backup 'eth_chainId' @())"
$out += "eth_blockNumber: $(Rpc $backup 'eth_blockNumber' @())"
$out += "eth_getBlockByNumber: $(Rpc $backup 'eth_getBlockByNumber' @('latest',$false))"
$out += "eth_getTransactionByHash: $(Rpc $backup 'eth_getTransactionByHash' @('0x0000000000000000000000000000000000000000000000000000000000000000'))"
$out += "eth_getBalance: $(Rpc $backup 'eth_getBalance' @('0x0000000000000000000000000000000000000000','latest'))"
$out += "eth_gasPrice: $(Rpc $backup 'eth_gasPrice' @())"
$out += "eth_estimateGas: $(Rpc $backup 'eth_estimateGas' @(@{from='0x0000000000000000000000000000000000000001';to='0x0000000000000000000000000000000000000002';value='0x1'}))"
$out += "eth_call: $(Rpc $backup 'eth_call' @(@{to='0x0000000000000000000000000000000000000000';data='0x'},'latest'))"

$out += ""
$out += "=== FALLBACK TEST (intentional primary failure sim) ==="
$out += "Using backup direct: $(Rpc $backup 'eth_blockNumber' @())"

$out += ""
$out += "=== BLOCKSCOUT API ==="
try {
    $stats = Invoke-RestMethod -Uri "$bs/stats" -TimeoutSec 15
    $out += "stats: PASS total_tx=$($stats.total_transactions) total_blocks=$($stats.total_blocks) finalized=$($stats.finalized_block_number) avg_block_ms=$($stats.average_block_time)"
} catch { $out += "stats: FAIL $($_.Exception.Message)" }

try {
    $blocks = Invoke-RestMethod -Uri "$bs/blocks?type=block" -TimeoutSec 15
    $b0 = $blocks.items[0]
    $out += "blocks: PASS count=$($blocks.items.Count) latest=$($b0.height) finality=$($b0.finality) txs=$($b0.transactions_count)"
} catch { $out += "blocks: FAIL $($_.Exception.Message)" }

try {
    $txs = Invoke-RestMethod -Uri "$bs/transactions" -TimeoutSec 15
    $t0 = $txs.items[0]
    $out += "transactions: PASS count=$($txs.items.Count) status=$($t0.status) method=$($t0.method) created_contract=$($null -ne $t0.created_contract)"
} catch { $out += "transactions: FAIL $($_.Exception.Message)" }

$out += ""
$out += "=== DATA CONSISTENCY CHECK ==="
try {
    $rpcBlock = Rpc $rpc 'eth_blockNumber' @()
    $bsLatest = $blocks.items[0].height
    $rpcNum = [Convert]::ToInt64(($rpcBlock -replace 'PASS \d+ms ','').Trim('"'), 16)
    $diff = [Math]::Abs($rpcNum - $bsLatest)
    $out += "RPC block: $rpcNum | Blockscout latest: $bsLatest | Diff: $diff blocks"
    if ($diff -le 5) { $out += "Consistency: PASS (diff <= 5 blocks)" } else { $out += "Consistency: WARN (diff=$diff)" }
} catch { $out += "Consistency check: FAIL $($_.Exception.Message)" }

$out | Set-Content "C:\Users\AJmul\Desktop\q\p8-rpc-results.txt"
Get-Content "C:\Users\AJmul\Desktop\q\p8-rpc-results.txt"
