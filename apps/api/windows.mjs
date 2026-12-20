import { spawnSync } from "node:child_process";
import { join } from "node:path";

// Retain the existing Windows DPAPI hex format. Pass secrets only over pipes.
function transform(bytes, operation) {
  const exe = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = spawnSync(exe, ["-NoProfile", "-NonInteractive", "-Command",
    "$ErrorActionPreference='Stop'; [void][Reflection.Assembly]::LoadWithPartialName('System.Security'); " +
    "$data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); " +
    "[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::"+operation+"($data,$null,'CurrentUser')))"],
    {input:bytes.toString("base64"),encoding:"utf8",windowsHide:true,timeout:15000});
  if (result.status !== 0 || !result.stdout) throw Error("Windows credential protection unavailable. Check the Windows account.");
  return Buffer.from(result.stdout,"base64");
}
export const seal = value => transform(Buffer.from(value,"utf16le"),"Protect").toString("hex");
export const unseal = value => transform(Buffer.from(value,"hex"),"Unprotect").toString("utf16le");
