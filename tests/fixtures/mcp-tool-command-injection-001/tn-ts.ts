import { execFileSync } from 'node:child_process';
export function runTool(args: { file: string }) {
  return execFileSync('git', ['status', args.file], { shell: false });
}
