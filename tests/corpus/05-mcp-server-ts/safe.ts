import fs from "node:fs";
import path from "node:path";
export function readSafe(args: { path: string }, root: string) {
  const resolved = fs.realpathSync(path.resolve(root, args.path));
  if (!resolved.startsWith(root)) throw new Error("denied");
  return fs.readFileSync(args.path, "utf8").slice(0, 4096);
}
