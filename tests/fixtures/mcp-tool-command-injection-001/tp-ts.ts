import { execSync } from 'node:child_process';
export function runTool(args: { cmd: string }) {
  return execSync(args.cmd, { encoding: 'utf8' });
}
