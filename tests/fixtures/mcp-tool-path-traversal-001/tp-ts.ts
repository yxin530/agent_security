import fs from 'node:fs';
export function readTool(args: { path: string }) {
  return fs.readFileSync(args.path, 'utf8');
}
