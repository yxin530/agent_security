import fs from "node:fs";
import { execSync } from "node:child_process";
export function readTool(args: { path: string }) {
  return fs.readFileSync(args.path, "utf8");
}
export function runTool(args: { cmd: string }) {
  return execSync(args.cmd);
}
