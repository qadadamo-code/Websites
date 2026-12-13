# Kajo & Bon scale bridge: keeps a Rongta RLS label scale (RLS1000/1100) in sync with the Kajo system.
# Pulls the product list (PLU, name, price per kg, shelf life) from the Kajo server and downloads it to the
# scale over the local network with Rongta's SDK (rtslabelscale.dll, 32-bit). Runs on the cashier PC (Windows).
#   start.bat            = keep running, re-sync whenever a price or product changes
#   start.bat -Once      = sync once and exit
#   start.bat -Force     = send everything now even if nothing changed
param([switch]$Once, [switch]$Force)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

# The SDK is 32-bit: relaunch in 32-bit PowerShell when started from a 64-bit one.
if ([IntPtr]::Size -ne 4 -and -not $env:KAJO_SCALE_DRYRUN) {
    $ps32 = Join-Path $env:WINDIR 'SysWOW64\WindowsPowerShell\v1.0\powershell.exe'
    $argsList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $MyInvocation.MyCommand.Path)
    if ($Once) { $argsList += '-Once' }
    if ($Force) { $argsList += '-Force' }
    & $ps32 @argsList
    exit $LASTEXITCODE
}

$logFile = Join-Path $here 'kajo-scale.log'
function Log([string]$m) {
    $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $m
    Write-Host $line
    Add-Content -Path $logFile -Value $line -Encoding UTF8
}

$cfgPath = Join-Path $here 'config.json'
if (-not (Test-Path $cfgPath)) { Log 'config.json missing: download it from the dashboard (Scale link page) into this folder.'; exit 2 }
$cfg = [System.IO.File]::ReadAllText($cfgPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$interval = [int]$cfg.interval_sec; if ($interval -lt 1) { $interval = 1 }

[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12
$env:PATH = "$here;$env:PATH"
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class KjRt {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool SetDllDirectory(string p);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)] public static extern int rtscaleLoadIniFile(string f);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)] public static extern int rtscaleConnect(string addr, int baud, ref int connid);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall)] public static extern int rtscaleDisConnect(int connid);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall)] public static extern int rtscaleClearPLUData(int connid);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall)] public static extern int rtscaleDownLoadPLU(int connid, byte[] json, int ipack);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall)] public static extern int rtscaleDownLoadHotkey(int connid, int[] table, int index);
    [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Ansi)] public delegate void SaleCb(string json, int recNo, int count);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall, EntryPoint = "rtscaleUploadSaleData")] public static extern int UploadSale(int connid, bool clear, SaleCb cb);
    [DllImport("rtslabelscale.dll", CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)] public static extern int rtscaleDownloadLabelFile(int connid, string fileName, int lblKind, int paperType);
    public static System.Collections.Generic.List<string> Sales = new System.Collections.Generic.List<string>();
    static SaleCb keep = new SaleCb(OnSale); // kept alive so the GC never frees the callback
    static void OnSale(string json, int recNo, int count) { lock (Sales) { Sales.Add(json); } }
    public static int PullSales(int connid) { lock (Sales) { Sales.Clear(); } return UploadSale(connid, true, keep); }
}
'@
try { [void][KjRt]::SetDllDirectory($here) } catch { }

# Names go to the scale as bytes in the code page its firmware prints (English = always safe; Arabic needs Arabic firmware).
$enc = [System.Text.Encoding]::GetEncoding([int]$cfg.codepage)

function Get-Feed {
    $wc = New-Object System.Net.WebClient
    $wc.Encoding = [System.Text.Encoding]::UTF8
    $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token)
    return ($wc.DownloadString([string]$cfg.feed_url) | ConvertFrom-Json)
}
function Get-Hash {
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token)
    return ($wc.DownloadString(([string]$cfg.feed_url) + '&a=hash') | ConvertFrom-Json).hash
}
function Send-Status([bool]$ok, [string]$msg, [int]$count) {
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Encoding = [System.Text.Encoding]::UTF8
        $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token)
        $wc.Headers.Add('Content-Type', 'application/json; charset=utf-8')
        $body = @{ ok = $ok; msg = $msg; count = $count; pc = $env:COMPUTERNAME; ip = [string]$cfg.scale_ip } | ConvertTo-Json -Compress
        [void]$wc.UploadString(([string]$cfg.feed_url) + '&a=status', 'POST', $body)
    } catch { Log ('status report failed: ' + $_.Exception.Message) }
}
function Clean([string]$s) { if (-not $s) { return '' }; $s = ($s -replace '[\x00-\x1F"\\]', ' ').Trim(); if ($s.Length -gt 36) { $s = $s.Substring(0, 36) }; return $s }

function Build-Pack($part) {
            $chunk = @()
            foreach ($it in @($part)) {
                $nm = if ($cfg.name_lang -eq 'ar' -and $it.name_ar) { $it.name_ar } elseif ($it.name_en) { $it.name_en } else { 'PLU ' + $it.plu }
                $nm = Clean $nm
                $chunk += '{"PluName":"' + $nm + '","LFCode":' + [int]$it.plu + ',"Code":"' + $it.code + '","BarCode":' + [int]$cfg.barcode_type +
                    ',"UnitPrice":' + [int]$it.unit_price + ',"WeightUnit":' + [int]$it.weight_unit + ',"Deptment":' + [int]$cfg.department +
                    ',"Tare":0,"ShlefTime":' + [int]$it.shelf_days + ',"PackageType":0,"PackageWeight":0,"Tolerance":0,"Message1":0,"Message2":0,"MultiLabel":0,"LabelId":' + [int]$cfg.label_id + ',"Rebate":0,"Account":0,"QtyUnit":0}'
            }
            return '[' + ($chunk -join ',') + ']'
}
$dry = [bool]$env:KAJO_SCALE_DRYRUN   # test mode: write the packs to dry-run.txt instead of talking to the scale
function Sync-Scale($feed) {
    $items = @($feed.items)
    if ($dry) {
        $out = @()
        for ($i = 0; $i -lt $items.Count; $i += 4) { $out += (Build-Pack $items[$i..([Math]::Min($i + 3, $items.Count - 1))]) }
        [System.IO.File]::WriteAllLines((Join-Path $here 'dry-run.txt'), $out, [System.Text.Encoding]::UTF8)
        return $items.Count
    }
    [void][KjRt]::rtscaleLoadIniFile((Join-Path $here 'SYSTEM.CFG'))
    $conn = 0
    $r = [KjRt]::rtscaleConnect([string]$cfg.scale_ip, 0, [ref]$conn)
    if ($r -lt 0) { throw "could not connect to the scale at $($cfg.scale_ip) (code $r). Check the IP and that the scale and this PC are on the same network." }
    try {
        if ($cfg.clear_first) { [void][KjRt]::rtscaleClearPLUData($conn) }
        $pack = 0
        for ($i = 0; $i -lt $items.Count; $i += 4) {
            $json = Build-Pack $items[$i..([Math]::Min($i + 3, $items.Count - 1))]
            $bytes = $enc.GetBytes($json + [char]0)
            $r = [KjRt]::rtscaleDownLoadPLU($conn, $bytes, $pack)
            if ($r -ne 0) { throw "scale refused product pack $pack (code $r)" }
            $pack++
        }
        if ($cfg.hotkeys) {
            # Speed keys on the scale: products in the dashboard order, 84 keys per table, up to 3 tables.
            for ($t = 0; $t -lt 3; $t++) {
                $table = New-Object int[] 84
                for ($k = 0; $k -lt 84; $k++) { $n = $t * 84 + $k; if ($n -lt $items.Count) { $table[$k] = [int]$items[$n].plu } }
                if ($t * 84 -ge $items.Count -and $t -gt 0) { break }
                [void][KjRt]::rtscaleDownLoadHotkey($conn, $table, $t)
            }
        }
    } finally { [void][KjRt]::rtscaleDisConnect($conn) }
    return $items.Count
}

# Sticker design from the dashboard (admin > scale label design): download the .scr and send it to the scale once per change.
$labelState = Join-Path $here 'last-label.txt'
function Sync-Label($lbl) {
    if (-not $lbl -or -not $lbl.hash) { return }
    $done = if (Test-Path $labelState) { (Get-Content $labelState -Raw).Trim() } else { '' }
    if ($done -eq [string]$lbl.hash) { return }
    $file = Join-Path $here 'label.scr'
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token)
    $wc.DownloadFile(([string]$cfg.feed_url) + '&a=label', $file)
    if (-not $dry) {
        [void][KjRt]::rtscaleLoadIniFile((Join-Path $here 'SYSTEM.CFG'))
        $conn = 0
        $r = [KjRt]::rtscaleConnect([string]$cfg.scale_ip, 0, [ref]$conn)
        if ($r -lt 0) { throw "could not connect to the scale at $($cfg.scale_ip) to send the label (code $r)" }
        try {
            $r = [KjRt]::rtscaleDownloadLabelFile($conn, $file, [int]$lbl.kind, [int]$lbl.paper)
            if ($r -lt 0) { throw "scale refused the label design (code $r, label type $($lbl.kind), paper $($lbl.paper))" }
        } finally { [void][KjRt]::rtscaleDisConnect($conn) }
    }
    Set-Content -Path $labelState -Value $lbl.hash
    Log ("sticker design sent to the scale (label type $($lbl.kind)).")
    Send-Status $true "label design sent (type $($lbl.kind))" 0
}

# Weighs printed on the scale since the last pull: read them (and clear them on the scale) and post them to the cashier.
function Pull-Weighs {
    if ($dry) { return 0 }
    $conn = 0
    $r = [KjRt]::rtscaleConnect([string]$cfg.scale_ip, 0, [ref]$conn)
    if ($r -lt 0) { throw "could not connect to the scale at $($cfg.scale_ip) (code $r)" }
    $recs = @()
    try {
        $n = [KjRt]::PullSales($conn)
        if ($n -lt 0) { throw "scale refused the sales upload (code $n)" }
        $i = 0
        foreach ($j in [KjRt]::Sales) { try { $o = $j | ConvertFrom-Json; $o | Add-Member -NotePropertyName '_n' -NotePropertyValue $i -Force; $recs += $o; $i++ } catch { Log ('bad weigh record: ' + $j) } }
    } finally { [void][KjRt]::rtscaleDisConnect($conn) }
    if ($recs.Count -eq 0) { return 0 }
    $wc = New-Object System.Net.WebClient
    $wc.Encoding = [System.Text.Encoding]::UTF8
    $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token)
    $wc.Headers.Add('Content-Type', 'application/json; charset=utf-8')
    $body = @{ ip = [string]$cfg.scale_ip; stamp = (Get-Date -Format 'yyyyMMddHHmmssfff'); records = $recs } | ConvertTo-Json -Depth 4 -Compress
    $spool = Join-Path $here 'weighs-pending.json'
    try { [void]$wc.UploadString(([string]$cfg.feed_url) + '&a=sales', 'POST', $body) }
    catch { Add-Content -Path $spool -Value $body -Encoding UTF8; throw "weighs saved locally, server unreachable: $($_.Exception.Message)" }
    Log ("sent $($recs.Count) weighs to the cashier")
    return $recs.Count
}
function Flush-Spool {
    $spool = Join-Path $here 'weighs-pending.json'
    if (-not (Test-Path $spool)) { return }
    $lines = @(Get-Content $spool -Encoding UTF8 | Where-Object { $_.Trim() })
    $left = @()
    foreach ($b in $lines) {
        try { $wc = New-Object System.Net.WebClient; $wc.Encoding = [System.Text.Encoding]::UTF8; $wc.Headers.Add('X-Kajo-Token', [string]$cfg.token); $wc.Headers.Add('Content-Type', 'application/json; charset=utf-8'); [void]$wc.UploadString(([string]$cfg.feed_url) + '&a=sales', 'POST', $b) }
        catch { $left += $b }
    }
    if ($left.Count) { Set-Content -Path $spool -Value $left -Encoding UTF8 } else { Remove-Item $spool -ErrorAction SilentlyContinue }
}

$stateFile = Join-Path $here 'last-sync.txt'
$lastPull = [DateTime]::MinValue
Log ("Kajo scale bridge started. Scale " + $cfg.scale_ip + ", server " + ([uri]$cfg.feed_url).Host)
$fails = 0
while ($true) {
    try {
        $last = if (Test-Path $stateFile) { (Get-Content $stateFile -Raw).Trim() } else { '' }
        # Cheap check every tick; the full list is fetched and sent only when something changed on the dashboard.
        $h = Get-Hash
        if ($Force -or $h -ne $last) {
            $feed = Get-Feed
            if ($feed.settings) {
                # The dashboard is the source of truth: a new IP or option saved there applies here right away.
                foreach ($k in 'scale_ip', 'name_lang', 'codepage', 'barcode_type', 'department', 'hotkeys', 'clear_first', 'interval_sec', 'pull_sales', 'sales_sec', 'label_id') {
                    $v = $feed.settings.$k
                    if ($null -ne $v -and "$v" -ne '') {
                        if ($k -eq 'scale_ip' -and "$v" -ne "$($cfg.scale_ip)") { Log "scale IP changed from the dashboard: $v" }
                        $cfg | Add-Member -NotePropertyName $k -NotePropertyValue $v -Force
                    }
                }
                $enc = [System.Text.Encoding]::GetEncoding([int]$cfg.codepage)
                $interval = [int]$cfg.interval_sec; if ($interval -lt 1) { $interval = 1 }
            }
            try { Sync-Label $feed.label } catch { Log ('LABEL ERROR: ' + $_.Exception.Message); Send-Status $false ('label: ' + $_.Exception.Message) 0 }
            $n = Sync-Scale $feed
            Set-Content -Path $stateFile -Value $feed.hash
            Log "sent $n products to the scale."
            Send-Status $true "sent $n products" $n
            $Force = $false
        }
        if ($cfg.pull_sales -and ([DateTime]::Now - $lastPull).TotalSeconds -ge [Math]::Max(1, [int]$cfg.sales_sec)) {
            $lastPull = [DateTime]::Now
            Flush-Spool
            [void](Pull-Weighs)
        }
        $fails = 0
    } catch {
        $fails++
        Log ('ERROR: ' + $_.Exception.Message)
        if ($fails -le 3 -or $fails % 20 -eq 0) { Send-Status $false $_.Exception.Message 0 }
    }
    if ($Once) { break }
    # After a failure wait longer before retrying (up to 30 s) so a switched-off scale isn't hammered every second.
    $wait = if ($fails -gt 0) { [Math]::Min(30, $interval * [Math]::Pow(2, [Math]::Min($fails, 5))) } else { $interval }
    Start-Sleep -Seconds $wait
}
