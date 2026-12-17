Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$examples = @(
  @{ Path = 'client/public/seo-examples/link-result.png'; Icons = @('874,78', '530,312', '375,369') },
  @{ Path = 'client/public/seo-examples/python-result.png'; Icons = @('907,18', '887,159') },
  @{ Path = 'client/public/seo-examples/trig-result.png'; Icons = @('720,10', '720,80', '704,209') },
  @{ Path = 'client/public/seo-examples/excel-result.png'; Icons = @('363,279') },
  @{ Path = 'client/public/seo-examples/pancakes-result.png'; Icons = @('694,54') },
  @{ Path = 'client/public/seo-examples/rules-result.png'; Icons = @('688,47') },
  @{ Path = 'client/public/handwriting-examples/marketplace-plan-result.png'; Icons = @('712,45', '712,96', '696,240') },
  @{ Path = 'client/public/handwriting-examples/promotion-result.png'; Icons = @('718,50', '718,101', '719,258') },
  @{ Path = 'client/public/handwriting-examples/logistics-result.png'; Icons = @('723,18', '723,70', '706,215') }
)

foreach ($example in $examples) {
  $sourcePath = (Resolve-Path $example.Path).Path
  $source = [System.Drawing.Image]::FromFile($sourcePath)
  $scale = $source.Width / 900.0
  $hintHeight = [int][Math]::Ceiling(24 * $scale)
  $pointer = [int][Math]::Ceiling(6 * $scale)
  $gap = [int][Math]::Ceiling(2 * $scale)
  $minY = ($example.Icons | ForEach-Object { [int]($_.Split(',')[1]) } | Measure-Object -Minimum).Minimum
  $margin = [Math]::Max(0, $hintHeight + $pointer + $gap - $minY)
  $bitmap = [System.Drawing.Bitmap]::new($source.Width, ($source.Height + $margin))
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $graphics.Clear([System.Drawing.Color]::FromArgb(245, 246, 248))
  $graphics.DrawImageUnscaled($source, 0, $margin)
  $brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(41, 45, 49))
  $font = [System.Drawing.Font]::new('Segoe UI', [single](14 * $scale), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $previousY = -1000
  foreach ($iconText in $example.Icons) {
    $icon = $iconText.Split(',')
    $center = [int]$icon[0]
    $bottom = [int]$icon[1] + $margin - $gap
    $label = 'Скопировать текст'
    $hintWidth = [int][Math]::Ceiling($graphics.MeasureString($label, $font).Width + 14 * $scale)
    $side = $center -lt ($source.Width * 0.72)
    $below = (-not $side) -and (([int]$icon[1] - $previousY) -lt (58 * $scale))
    $previousY = [int]$icon[1]
    if ($side) {
      $left = $center + [int](24 * $scale) + $pointer
      $top = [int]$icon[1] + $margin + [int](8 * $scale)
    } elseif ($below) {
      $left = [Math]::Max(1, [Math]::Min(($center - $hintWidth + [int](10 * $scale)), ($source.Width - $hintWidth - 1)))
      $top = [int]$icon[1] + $margin + [int](40 * $scale) + $pointer
    } else {
      $left = [Math]::Max(1, [Math]::Min(($center - $hintWidth + [int](10 * $scale)), ($source.Width - $hintWidth - 1)))
      $top = $bottom - $pointer - $hintHeight
    }
    $radius = [int][Math]::Ceiling(5 * $scale)
    $shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $shape.AddArc($left, $top, 2*$radius, 2*$radius, 180, 90)
    $shape.AddArc(($left+$hintWidth-2*$radius), $top, 2*$radius, 2*$radius, 270, 90)
    $shape.AddArc(($left+$hintWidth-2*$radius), ($top+$hintHeight-2*$radius), 2*$radius, 2*$radius, 0, 90)
    $shape.AddArc($left, ($top+$hintHeight-2*$radius), 2*$radius, 2*$radius, 90, 90)
    $shape.CloseFigure()
    $graphics.FillPath($brush, $shape)
    $points = if ($side) {
      [System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(($left+1), ($top+4)),
        [System.Drawing.Point]::new(($left+1), ($top+$hintHeight-4)),
        [System.Drawing.Point]::new(($left-$pointer), ($top+[int]($hintHeight/2)))
      )
    } elseif ($below) {
      [System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(($center-$pointer), ($top+1)),
        [System.Drawing.Point]::new(($center+$pointer), ($top+1)),
        [System.Drawing.Point]::new($center, ($top-$pointer))
      )
    } else {
      [System.Drawing.Point[]]@(
        [System.Drawing.Point]::new(($center-$pointer), ($top+$hintHeight-1)),
        [System.Drawing.Point]::new(($center+$pointer), ($top+$hintHeight-1)),
        [System.Drawing.Point]::new($center, $bottom)
      )
    }
    $graphics.FillPolygon($brush, $points)
    $graphics.DrawString($label, $font, [System.Drawing.Brushes]::White, [single]($left+7*$scale), [single]($top+3*$scale))
    $shape.Dispose()
  }
  $outputPath = [System.IO.Path]::ChangeExtension($sourcePath, '.hint.png')
  $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $font.Dispose()
  $brush.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
  $source.Dispose()
}
