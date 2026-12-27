param([string]$Destination='Dot', [switch]$Check)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
New-Item -ItemType Directory -Path 'work',$Destination -Force | Out-Null
$version='1.0.4402.50'
$pkg="work/webview-$version.zip"
if (!(Test-Path $pkg)) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -UseBasicParsing -OutFile $pkg
}
if ((Get-FileHash $pkg -Algorithm SHA256).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') {
    throw 'Unexpected WebView2 package contents'
}
if (!(Test-Path "work/webview-$version/lib/net462/Microsoft.Web.WebView2.Wpf.dll")) {
    Expand-Archive -LiteralPath $pkg -DestinationPath "work/webview-$version"
}
$kit="work/webview-$version"
$lib="$kit/lib/net462"
Copy-Item "$lib/Microsoft.Web.WebView2.Core.dll","$lib/Microsoft.Web.WebView2.Wpf.dll","$kit/runtimes/win-x64/native/WebView2Loader.dll" -Destination $Destination -Force
$notices = foreach ($file in 'LICENSE',"$kit/LICENSE.txt",'node_modules/three/LICENSE') {
    Get-Content -LiteralPath $file -Raw
}
$notices | Set-Content "$Destination/Notices.txt" -Encoding utf8
Copy-Item -LiteralPath "$PSScriptRoot/Read me.txt" -Destination $Destination -Force
& "$PSScriptRoot/icon.ps1"
if ($Check) { node build.mjs --desktop --test } else { node build.mjs --desktop }
if ($LASTEXITCODE) { throw "Three.js build failed" }

$fw = "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319"
$refs = @('System.dll','System.Core.dll','System.Drawing.dll','System.Windows.Forms.dll','System.Xaml.dll','System.Web.Extensions.dll',
    "$fw/WPF/PresentationFramework.dll","$fw/WPF/PresentationCore.dll","$fw/WPF/WindowsBase.dll",
    "$lib/Microsoft.Web.WebView2.Wpf.dll","$lib/Microsoft.Web.WebView2.Core.dll") | ForEach-Object { "/reference:$_" }
$sources=@('desktop\Dot.cs','desktop\Panel.cs','/resource:work\grab.cur,grab.cur')
if ($Check) { $sources+=@('/define:CHECK','test\DesktopCheck.cs') }
& "$fw/csc.exe" /nologo /platform:x64 /optimize+ /target:winexe "/out:$Destination\Dot.exe" /win32icon:work\dot.ico /resource:work\desktop.html,dot.html /resource:desktop\Panel.xaml,panel.xaml @refs @sources
if ($LASTEXITCODE) { throw "Windows build failed" }
Get-Item "$Destination/Dot.exe" | Select-Object FullName, Length
