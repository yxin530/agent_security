import * as fs from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { Rule } from '../engine/loader';
import { compileConditions, matchAnyRule, ruleAppliesToFile } from '../matchers/index';
import { computeFingerprint, Finding } from './findings';

interface WorkerFile { fullPath: string; relativePath: string; }
interface WorkerInput { rules: Rule[]; files: WorkerFile[]; }

function run(input: WorkerInput): void {
  const compiled = new Map(input.rules.map(rule => [rule.id, compileConditions(rule)]));
  const byId = new Map(input.rules.map(rule => [rule.id, rule]));
  const ruleLookup = (id: string) => byId.get(id);
  let pendingScanned = 0;
  for (const file of input.files) {
    let content: string;
    try { content = fs.readFileSync(file.fullPath, 'utf8'); }
    catch { continue; }
    const lines = content.split(/\r?\n/);
    const findings: Finding[] = [];
    let applicable = false;
    for (const rule of input.rules) {
      if (!ruleAppliesToFile(rule, file.relativePath)) continue;
      applicable = true;
      for (const match of matchAnyRule(rule, content, file, { compiled: compiled.get(rule.id), lines, ruleLookup })) {
        findings.push({
          ruleId: rule.id, title: rule.title, severity: match.severityOverride ?? rule.severity,
          confidence: (rule as any).confidence ?? 'high', category: rule.category,
          file: file.relativePath, line: match.line, column: match.column, endLine: match.endLine,
          message: match.detailMessage ?? rule.description.split('\n')[0], remediation: rule.remediation,
          fingerprint: computeFingerprint(rule.id, file.relativePath, match.lineText),
          mapsTo: rule.maps_to, detectionTier: rule.detection_tier, source: 'static'
        });
      }
    }
    if (applicable) pendingScanned++;
    if (findings.length > 0 || pendingScanned >= 100) {
      parentPort?.postMessage({ scannedFiles: pendingScanned, findings });
      pendingScanned = 0;
    }
  }
  if (pendingScanned > 0) {
    parentPort?.postMessage({ scannedFiles: pendingScanned, findings: [] });
  }
  parentPort?.postMessage({ done: true });
}

if (!parentPort) throw new Error('scan worker requires a parent port');
run(workerData as WorkerInput);
