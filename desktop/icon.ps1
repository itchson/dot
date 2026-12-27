Add-Type -AssemblyName System.Drawing

function Write-IconBundle($file, [short]$type, $items) {
    $writer = [IO.BinaryWriter]::new([IO.File]::Create("$pwd/work/$file"))
    try {
        $writer.Write([short]0); $writer.Write($type); $writer.Write([short]$items.Count)
        $offset = 6 + 16*$items.Count
        foreach ($item in $items) {
            $writer.Write($item.Size); $writer.Write($item.Size); $writer.Write([short]0)
            if ($type -eq 1) {
                $writer.Write([short]1); $writer.Write([short]32)
            } else {
                $writer.Write([short]($item.Size/2)); $writer.Write([short]($item.Size/2))
            }
            $writer.Write([int]$item.Data.Length); $writer.Write([int]$offset)
            $offset += $item.Data.Length
        }
        foreach ($item in $items) { $writer.Write($item.Data) }
    } finally { $writer.Dispose() }
}

# Draw an original 6-lobe glyph from circles at each icon size.
$images = foreach ($n in 16,24,32,48,64,128,256) {
    $bitmap = [Drawing.Bitmap]::new($n,$n)
    $g = [Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'
    $g.ScaleTransform($n/32,$n/32)
    $g.FillEllipse([Drawing.Brushes]::White,5,5,22,22)
    for ($i=0;$i -lt 6;$i++) {
        $a = ($i*60+10)*[Math]::PI/180
        $g.FillEllipse([Drawing.Brushes]::White,[float](8.5+8*[math]::Cos($a)),[float](8.5+8*[math]::Sin($a)),[float]15,[float]15)
    }
    foreach ($x in 11,17) { $g.FillEllipse([Drawing.Brushes]::Black,$x,11,4,7) }
    $stream = [IO.MemoryStream]::new()
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    [pscustomobject]@{ Size=[byte]($n%256); Data=$stream.ToArray() }
    $stream.Dispose(); $g.Dispose(); $bitmap.Dispose()
}
Write-IconBundle 'dot.ico' 1 $images

# A closed glove with a palm-centred hotspot. Include common Windows DPI sizes.
$hands = foreach ($n in 32,40,48,56,64,80,96,128) {
    $bitmap = [Drawing.Bitmap]::new($n,$n)
    $g = [Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'
    $g.ScaleTransform($n/32,$n/32)
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    $coords = @(
            9,16, 8,13, 8,9, 10,9,
            11,8.5, 12,9, 12.5,10,
            12.5,6.5, 16,6, 17,9,
            18,6.5, 21,7.5, 21,10,
            22,8, 25,9, 25,12,
            26,19, 23,20, 23,24,
            21,24, 15,24, 13,24,
            13,21, 8,20, 6,16,
            4,13, 7,12, 9,16
    )
    $path.AddBeziers([Drawing.PointF[]]@(
        for ($j=0; $j -lt $coords.Length; $j+=2) {
            [Drawing.PointF]::new($coords[$j],$coords[$j+1])
        }
    ))
    $path.CloseFigure()
    $pen = [Drawing.Pen]::new([Drawing.Color]::Black,1.35)
    $pen.LineJoin = 'Round'
    $pen.EndCap = 'Round'
    $g.FillPath([Drawing.Brushes]::White,$path)
    $g.DrawPath($pen,$path)
    foreach ($x in 12.5,17,21) { $g.DrawLine($pen,[float]$x,[float]9.6,[float]$x,[float]12.4) }
    $stream = [IO.MemoryStream]::new()
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    [pscustomobject]@{ Size=[byte]$n; Data=$stream.ToArray() }
    $stream.Dispose(); $path.Dispose(); $pen.Dispose(); $g.Dispose(); $bitmap.Dispose()
}
Write-IconBundle 'grab.cur' 2 $hands
