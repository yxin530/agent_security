import * as fs from 'node:fs';
import * as path from 'node:path';
import { Finding } from './findings';
import { getVersion } from './version';

export interface BaselineFile {
  version: 1;
  engineVersion: string;
  createdAt: string;
  fingerprints: Record<string, { ruleId: string; file: string }>;
}

export function writeBaselineFile(filePath: string, findings: Finding[]): void {
  const fingerprints: Record<string, { ruleId: string; file: string }> = {};
  for (const f of findings) {
    fingerprints[f.fingerprint] = { ruleId: f.ruleId, file: f.file };
  }
  const payload: BaselineFile = {
    version: 1,
    engineVersion: getVersion(),
    createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    fingerprints
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2) + '\n');
}

export function loadBaselineFingerprints(filePath: string): Set<string> {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as BaselineFile;
  if (!raw || raw.version !== 1 || !raw.fingerprints || typeof raw.fingerprints !== 'object') {
    throw new Error(`Invalid baseline file: ${filePath}`);
  }
  return new Set(Object.keys(raw.fingerprints));
}

export function applyBaseline(
  findings: Finding[],
  baselinePath?: string
): { findings: Finding[]; baselineSuppressed: number } {
  if (!baselinePath) return { findings, baselineSuppressed: 0 };
  const known = loadBaselineFingerprints(baselinePath);
  const kept: Finding[] = [];
  let baselineSuppressed = 0;
  for (const f of findings) {
    if (known.has(f.fingerprint)) baselineSuppressed++;
    else kept.push(f);
  }
  return { findings: kept, baselineSuppressed };
}
