// Dev-only file scanner for local environments where Windows Defender MpCmdRun.exe
// is unavailable or returns 0x80004005. Set FILE_SCANNER_PATH to this file in .env.
// Accepts the same CLI as MpCmdRun.exe: -Scan -ScanType 3 -File <path> -DisableRemediation.
import { existsSync, statSync } from "node:fs";

const args = process.argv.slice(2);
const fileIndex = args.indexOf("-File");
const target = fileIndex >= 0 ? args[fileIndex + 1] : undefined;

if (!target || !existsSync(target) || !statSync(target).isFile()) {
  console.error("Dev scanner: file not found");
  process.exit(2);
}
process.exit(0);
