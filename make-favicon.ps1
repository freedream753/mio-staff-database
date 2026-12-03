# 从 favicon.svg 提取内嵌源图并生成 16/32px 精确尺寸（高质量重采样）
Add-Type -AssemblyName System.Drawing

$svg = Get-Content "$PSScriptRoot\favicon\favicon.svg" -Raw
# 提取 base64 内嵌 PNG
$match = [regex]::Match($svg, 'data:image/png;base64,([A-Za-z0-9+/=]+)')
if (-not $match.Success) { Write-Error "未找到内嵌PNG"; exit 1 }
$srcBytes = [Convert]::FromBase64String($match.Groups[1].Value)
$srcStream = New-Object System.IO.MemoryStream(,$srcBytes)
$src = [System.Drawing.Image]::FromStream($srcStream)
Write-Host "源图: $($src.Width)x$($src.Height)"

foreach ($size in 16, 32) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  # 高质量重采样设置：消除默认低质量插值带来的锯齿糊化
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, $size, $size)))
  $g.Dispose()
  $bmp.Save("$PSScriptRoot\docs\public\favicon-$size`x$size.png", [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "已生成 favicon-$size x$size png ($((Get-Item "$PSScriptRoot\docs\public\favicon-$size`x$size.png").Length) B)"
}
$src.Dispose(); $srcStream.Dispose()
