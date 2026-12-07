# Crowbar 批量反编译自动化（官方反编译工具，无 CLI，通过 Win32 消息驱动 UI）
# 用法：pwsh -File crowbar-decompile.ps1 -InputFolder <mdl根目录> -ExpectQc <预期QC数> [-TimeoutSec 7200]
# 流程：启动 Crowbar（参数=输入文件夹，自动切到 Decompile 页签并填充输入框）
#       → 向 &Decompile 按钮发送 BM_CLICK → 轮询输出 QC 数量与按钮可用性判断完成
param(
    [Parameter(Mandatory = $true)][string]$InputFolder,
    [int]$ExpectQc = 0,
    [int]$TimeoutSec = 7200
)
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class Win32Auto {
    public delegate bool EnumChildProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumChildProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
}
"@

$inputFolder = (Resolve-Path $InputFolder).Path
$running = Get-Process -Name Crowbar -ErrorAction SilentlyContinue
if ($running) { $running | Stop-Process -Force; Start-Sleep 2 }

$p = Start-Process "C:\Program Files (x86)\Crowbar\Crowbar.exe" -ArgumentList "`"$inputFolder`"" -PassThru
Start-Sleep -Seconds 12
if ($p.HasExited) { throw "Crowbar 已退出" }
$p.Refresh()
$mainHwnd = $p.MainWindowHandle
if ($mainHwnd -eq 0) { throw "未找到主窗口" }

# 枚举主窗口全部按钮（Win32 BUTTON），按文本定位 &Decompile
$buttons = @{}
[Win32Auto]::EnumChildWindows($mainHwnd, [Win32Auto+EnumChildProc]{ param($h, $l)
    $cls = New-Object System.Text.StringBuilder 256
    [Win32Auto]::GetClassName($h, $cls, 256) | Out-Null
    if ($cls.ToString().StartsWith("WindowsForms10.BUTTON")) {
        $txt = New-Object System.Text.StringBuilder 512
        [Win32Auto]::GetWindowText($h, $txt, 512) | Out-Null
        $buttons[$txt.ToString()] = $h
    }
    return $true
}, [IntPtr]::Zero) | Out-Null
Write-Host "按钮数: $($buttons.Count)"
if (-not $buttons.ContainsKey('&Decompile')) { $p | Stop-Process -Force; throw "未找到 &Decompile 按钮" }
$target = $buttons['&Decompile']

# 点击（BM_CLICK）
[Win32Auto]::SendMessage($target, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
Write-Host "已点击 Decompile，开始轮询..."

# 轮询完成：QC 数量达到预期且按钮恢复可用（按钮在反编译期间被禁用）
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$lastCount = -1
$stableTicks = 0
$started = $false
while ($sw.Elapsed.TotalSeconds -lt $TimeoutSec) {
    Start-Sleep -Seconds 10
    if ($p.HasExited) { Write-Host "Crowbar 进程退出"; break }
    $enabled = [Win32Auto]::IsWindowEnabled($target)
    if (-not $enabled) { $started = $true; $stableTicks = 0; continue }
    if (-not $started) { continue }
    $count = (Get-ChildItem "D:\gm\mio_glb_work\decomp_out" -Recurse -Filter *.qc -ErrorAction SilentlyContinue | Measure-Object).Count
    if ($ExpectQc -gt 0 -and $count -ge $ExpectQc) { Write-Host "QC 数量达到预期 $count/$ExpectQc"; break }
    if ($count -eq $lastCount) { $stableTicks++ } else { $stableTicks = 0 }
    $lastCount = $count
    if ($stableTicks -ge 6) { Write-Host "QC 数量稳定在 $count（60 秒无增长）"; break }
}
$sw.Stop()
Write-Host "耗时: $([math]::Round($sw.Elapsed.TotalMinutes, 1)) 分钟，QC 总数: $((Get-ChildItem 'D:\gm\mio_glb_work\decomp_out' -Recurse -Filter *.qc -ErrorAction SilentlyContinue | Measure-Object).Count)"
Start-Sleep -Seconds 2
$p.CloseMainWindow() | Out-Null
Start-Sleep -Seconds 3
if (-not $p.HasExited) { $p | Stop-Process -Force }
Write-Host "DONE"
