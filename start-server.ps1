param(
  [int]$Port = 8080
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$MimeTypes = @{
  ".html"        = "text/html; charset=utf-8"
  ".css"         = "text/css; charset=utf-8"
  ".js"          = "application/javascript; charset=utf-8"
  ".json"        = "application/json; charset=utf-8"
  ".svg"         = "image/svg+xml"
  ".png"         = "image/png"
  ".ico"         = "image/x-icon"
  ".webmanifest" = "application/manifest+json; charset=utf-8"
}

$Listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
$Listener.Start()
Write-Host "GymPilot PWA rodando em http://127.0.0.1:$Port/" -ForegroundColor Green
Write-Host "Abra no navegador (ou no celular na mesma rede). Pressione Ctrl+C para encerrar." -ForegroundColor DarkGray

try {
  while ($true) {
    $Client = $Listener.AcceptTcpClient()
    try {
      $Stream = $Client.GetStream()
      $Reader = [System.IO.StreamReader]::new($Stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
      $RequestLine = $Reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($RequestLine)) { continue }

      # Drain request headers
      while (($HeaderLine = $Reader.ReadLine()) -and $HeaderLine.Length -gt 0) { }

      $Parts = $RequestLine.Split(' ')
      $RawUrl = if ($Parts.Length -ge 2) { $Parts[1] } else { "/" }
      $DecodedUrl = [System.Uri]::UnescapeDataString(($RawUrl -split '\?')[0])
      $CleanPath = $DecodedUrl.TrimStart('/')
      if ([string]::IsNullOrWhiteSpace($CleanPath)) { $CleanPath = "index.html" }

      $RootFull = [System.IO.Path]::GetFullPath($Root)
      $FullPath = $null
      try {
        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root ($CleanPath -replace '/', '\')))
      } catch {
        $FullPath = $null
      }

      if ($FullPath -and $FullPath.StartsWith($RootFull) -and (Test-Path $FullPath) -and -not (Get-Item $FullPath).PSIsContainer) {
        $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
        $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
        $Body = [System.IO.File]::ReadAllBytes($FullPath)
        $Header = "HTTP/1.1 200 OK`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      } else {
        $Body = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $CleanPath")
        $Header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($Body.Length)`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      }
      $Stream.Flush()
    } catch {
      # Ignore malformed client connections so server stays alive
    } finally {
      $Client.Close()
    }
  }
} finally {
  $Listener.Stop()
}
