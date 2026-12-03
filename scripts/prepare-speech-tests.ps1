# Windows PowerShell 5.1 provides the built-in .NET Framework System.Speech API.
# Generates test-only synthesized audio locally. Does not use a microphone.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$root=Join-Path $PSScriptRoot '../android/app/src/androidTest/assets/speech-fixtures'
$list=Get-Content -LiteralPath (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$format=[System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
foreach($item in $list){
 if($item.file -notmatch '^\d{2}\.wav$'){throw 'Invalid fixture name'}
 $s=[System.Speech.Synthesis.SpeechSynthesizer]::new()
 try {
   $s.SelectVoice($item.voice)
   $s.SetOutputToWaveFile((Join-Path $root $item.file),$format)
   $s.Speak($item.text)
 } finally {$s.Dispose()}
}
