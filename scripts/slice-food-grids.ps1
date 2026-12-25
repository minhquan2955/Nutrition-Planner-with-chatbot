param(
  [string]$GridDir = "frontend/public/foods/grids",
  [string]$ListFile = "frontend/public/foods/items/DANH_SACH_MA_MON.txt",
  [string]$OutDir = "frontend/public/foods/items",
  [int]$TargetSize = 480
)

Add-Type -AssemblyName System.Drawing
$lines = Get-Content -Encoding UTF8 $ListFile
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$count = 0
for ($b = 0; $b -lt [Math]::Ceiling($lines.Count / 9.0); $b++) {
  $num = "{0:D2}" -f ($b + 1)
  $file = Get-ChildItem -Path $GridDir -Filter "grid-$num.*" -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $file) { continue }

  $bmp = [System.Drawing.Bitmap]::FromFile($file.FullName)
  $cw = [int][Math]::Floor($bmp.Width / 3.0)
  $ch = [int][Math]::Floor($bmp.Height / 3.0)

  for ($i = 0; $i -lt 9; $i++) {
    $idx = $b * 9 + $i
    if ($idx -ge $lines.Count) { break }
    $fileName = ($lines[$idx] -split " \| ")[0].Trim()
    $r = [int][Math]::Floor($i / 3)
    $c = $i % 3
    $srcRect = New-Object System.Drawing.Rectangle ($c * $cw), ($r * $ch), $cw, $ch
    $dstBmp = New-Object System.Drawing.Bitmap $TargetSize, $TargetSize
    $g = [System.Drawing.Graphics]::FromImage($dstBmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $dstRect = New-Object System.Drawing.Rectangle 0, 0, $TargetSize, $TargetSize
    $g.DrawImage($bmp, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $dstBmp.Save((Join-Path $OutDir $fileName), [System.Drawing.Imaging.ImageFormat]::Png)
    $dstBmp.Dispose()
    $count++
  }
  $bmp.Dispose()
  Write-Host "Da cat $($file.Name) -> 9 mon (Lo $num)"
}

Write-Host "Hoan tat! Tong cong da xuat $count anh vao $OutDir"
