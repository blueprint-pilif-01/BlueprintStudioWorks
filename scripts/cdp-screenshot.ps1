param(
  [Parameter(Mandatory = $true)][string]$Url,
  [Parameter(Mandatory = $true)][string]$OutputPath
)

$target = Invoke-RestMethod -Method Put -Uri (
  "http://127.0.0.1:9223/json/new?" + [Uri]::EscapeDataString("about:blank")
)
$socket = [System.Net.WebSockets.ClientWebSocket]::new()
$socket.ConnectAsync(
  [Uri]$target.webSocketDebuggerUrl,
  [Threading.CancellationToken]::None
).GetAwaiter().GetResult()
$script:commandId = 0

function Send-CdpCommand {
  param([string]$Method, [hashtable]$Params = @{})

  $script:commandId += 1
  $id = $script:commandId
  $payload = @{
    id = $id
    method = $Method
    params = $Params
  } | ConvertTo-Json -Depth 12 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($payload)
  $socket.SendAsync(
    [ArraySegment[byte]]::new($bytes),
    [System.Net.WebSockets.WebSocketMessageType]::Text,
    $true,
    [Threading.CancellationToken]::None
  ).GetAwaiter().GetResult()

  while ($true) {
    $builder = [Text.StringBuilder]::new()
    do {
      $buffer = [byte[]]::new(1048576)
      $result = $socket.ReceiveAsync(
        [ArraySegment[byte]]::new($buffer),
        [Threading.CancellationToken]::None
      ).GetAwaiter().GetResult()
      [void]$builder.Append([Text.Encoding]::UTF8.GetString($buffer, 0, $result.Count))
    } while (-not $result.EndOfMessage)

    $message = $builder.ToString() | ConvertFrom-Json
    if ($message.id -eq $id) {
      if ($message.error) { throw $message.error.message }
      return $message.result
    }
  }
}

Send-CdpCommand -Method "Page.enable" | Out-Null
Send-CdpCommand -Method "Runtime.enable" | Out-Null
Send-CdpCommand -Method "Page.addScriptToEvaluateOnNewDocument" -Params @{
  source = @"
    window.__codexErrors = [];
    const originalError = console.error.bind(console);
    console.error = (...args) => {
      window.__codexErrors.push(args.map((value) => String(value)).join(" "));
      originalError(...args);
    };
    window.addEventListener("error", (event) => {
      window.__codexErrors.push(event.message + "\n" + (event.error?.stack || ""));
    });
    window.addEventListener("unhandledrejection", (event) => {
      window.__codexErrors.push("Unhandled rejection: " + String(event.reason));
    });
"@
} | Out-Null
Send-CdpCommand -Method "Emulation.setDeviceMetricsOverride" -Params @{
  width = 1440
  height = 900
  deviceScaleFactor = 1
  mobile = $false
} | Out-Null
Send-CdpCommand -Method "Page.navigate" -Params @{ url = $Url } | Out-Null
Start-Sleep -Seconds 4

$errors = Send-CdpCommand -Method "Runtime.evaluate" -Params @{
  expression = "JSON.stringify(window.__codexErrors || [])"
  returnByValue = $true
}
if ($errors.result.value -ne "[]") {
  Write-Output $errors.result.value
}

$capture = Send-CdpCommand -Method "Page.captureScreenshot" -Params @{
  format = "png"
  fromSurface = $true
}
[IO.File]::WriteAllBytes($OutputPath, [Convert]::FromBase64String($capture.data))

Invoke-RestMethod -Uri "http://127.0.0.1:9223/json/close/$($target.id)" | Out-Null
$socket.Dispose()
