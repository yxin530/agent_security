import * as fs from 'fs';
import * as path from 'path';
import { loadRules, resolveProfileRules, Rule } from '../engine/loader';
import {
  Finding,
  computeFingerprint,
  deduplicateFindings,
  sortFindings,
  normalizePathPosix
} from './findings';
import { walkDirectory, SkippedFiles, WalkerOptions } from './walker';
import { matchAnyRule, compileConditions, ruleAppliesToFile } from '../matchers/index';
import { CompiledRuleConditions } from '../matchers/regex';
import { scanFilesInWorkers } from './worker-pool';
import { parseSuppressionsForFile, SuppressedRecord } from './suppressions';
import { applyBaseline, writeBaselineFile } from './baseline';

export interface ScanOptions extends WalkerOptions {
  timeoutMs?: number;
  workers?: number;
  profile?: string;
  enabledRules?: string[] | null;
  excludeRules?: string[];
  baseline?: string;
  writeBaseline?: string;
  includeSnippets?: boolean;
  now?: () => number;
}

export interface ScanResult {
  findings: Finding[];
  truncated: boolean;
  scannedFiles: number;
  skippedFiles: SkippedFiles;
  durationMs: number;
  suppressed?: SuppressedRecord[];
  baselineSuppressed?: number;
  warnings?: string[];
  activeRules?: Rule[];
}

export function matchesPattern(relativePath: string, pattern: string): boolean {
  const normalized = normalizePathPosix(relativePath);
  const parts = pattern.split('/');
  const expression = parts.map(part => {
    if (part === '**') return '(?:.*/)?';
    return part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*');
  }).join('');
  const regex = '^' + expression + '$';
  return new RegExp(regex).test(normalized);
}

function loadAliasMap(rulesDir: string): Record<string, string> {
  const aliasPath = path.join(rulesDir, 'aliases.json');
  if (fs.existsSync(aliasPath)) {
    try {
      return JSON.parse(fs.readFileSync(aliasPath, 'utf8'));
    } catch {}
  }
  return {};
}

function postProcessFindings(
  rawFindings: Finding[],
  filePaths: Map<string, string>,
  options: ScanOptions
): { findings: Finding[]; suppressed: SuppressedRecord[]; baselineSuppressed: number; warnings: string[] } {
  const deduped = deduplicateFindings(rawFindings);
  const warnings: string[] = [];
  const suppressed: SuppressedRecord[] = [];
  const suppressionCache = new Map<string, Map<number, Map<string, string>>>();

  for (const [relPath, fullPath] of filePaths.entries()) {
    try {
      const text = fs.readFileSync(fullPath, 'utf8');
      if (text.includes('agent-security-ignore')) {
        const parsed = parseSuppressionsForFile(relPath, text);
        suppressionCache.set(relPath, parsed.map);
        warnings.push(...parsed.warnings);
      }
    } catch {}
  }

  const afterSuppressions: Finding[] = [];
  for (const f of deduped) {
    const fileMap = suppressionCache.get(f.file);
    const reason = fileMap?.get(f.line)?.get(f.ruleId);
    if (reason) {
      if (f.severity === 'critical') {
        suppressed.push({
          ruleId: f.ruleId,
          file: f.file,
          line: f.line,
          column: f.column,
          reason,
          kind: 'inSource'
        });
      }
      continue;
    }
    afterSuppressions.push(f);
  }

  const sorted = sortFindings(afterSuppressions);
  if (options.writeBaseline) {
    writeBaselineFile(options.writeBaseline, sorted);
  }
  const baselined = applyBaseline(sorted, options.baseline);
  return {
    findings: baselined.findings,
    suppressed,
    baselineSuppressed: baselined.baselineSuppressed,
    warnings
  };
}

/**
 * Legacy synchronous API retained for compatibility. It runs inline and cannot terminate a running RegExp.
 * Use scanDetailedInWorkers for CLI, MCP, or any untrusted/custom rule pack.
 */
export function scanDetailed(rulesDir: string, targetDir: string, options: ScanOptions = {}): ScanResult {
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    throw new Error(`Target must be an existing directory: ${targetDir}`);
  }

  const now = options.now ?? Date.now;
  const started = now();

  const loadedRules = loadRules(rulesDir);
  const rules = resolveProfileRules(rulesDir, loadedRules, {
    profile: options.profile,
    enabledRules: options.enabledRules,
    excludeRules: options.excludeRules
  }).filter(rule => rule.id !== 'pii-leakage-in-output-001' || Boolean(options.enabledRules?.includes(rule.id)));

  // Compile conditions once per rule
  const compiledMap = new Map<string, CompiledRuleConditions>();
  for (const rule of rules) {
    compiledMap.set(rule.id, compileConditions(rule));
  }

  const { files, skippedFiles } = walkDirectory(targetDir, {
    maxFileBytes: options.maxFileBytes,
    followSymlinks: options.followSymlinks,
    diffRef: options.diffRef
  });

  const rawFindings: Finding[] = [];
  let truncated = false;
  let scannedFiles = 0;

  for (const fileObj of files) {
    if (options.timeoutMs !== undefined && now() - started >= options.timeoutMs) {
      truncated = true;
      break;
    }

    const fullPath = fileObj.fullPath;
    const relative = fileObj.relativePath;
    let content: string;
    try {
      content = fs.readFileSync(fullPath, 'utf8');
    } catch {
      continue;
    }

    const byId = new Map(loadedRules.map(r => [r.id, r]));
    const ruleLookup = (id: string) => byId.get(id);
    const applicableRules = rules.filter(rule => ruleAppliesToFile(rule, relative));
    const lines = content.split(/\r?\n/);

    if (applicableRules.length > 0) {
      scannedFiles++;
    }

    for (const rule of applicableRules) {
      if (options.timeoutMs !== undefined && now() - started >= options.timeoutMs) {
        truncated = true;
        break;
      }

      const compiled = compiledMap.get(rule.id);
      const matches = matchAnyRule(rule, content, fileObj, { compiled, lines, ruleLookup });

      for (const m of matches) {
        const fp = computeFingerprint(rule.id, relative, m.lineText);
        rawFindings.push({
          ruleId: rule.id,
          title: rule.title,
          severity: m.severityOverride ?? rule.severity,
          confidence: (rule as any).confidence ?? 'high',
          category: rule.category,
          file: relative,
          line: m.line,
          column: m.column,
          endLine: m.endLine,
          message: m.detailMessage ?? rule.description.split('\n')[0],
          remediation: rule.remediation,
          fingerprint: fp,
          mapsTo: rule.maps_to,
          detectionTier: rule.detection_tier,
          source: 'static'
        });
      }
    }
  }

  const fileMap = new Map(files.map(f => [f.relativePath, f.fullPath]));
  const processed = postProcessFindings(rawFindings, fileMap, options);
  const durationMs = now() - started;

  return {
    findings: processed.findings,
    truncated,
    scannedFiles,
    skippedFiles,
    durationMs,
    suppressed: processed.suppressed,
    baselineSuppressed: processed.baselineSuppressed,
    warnings: processed.warnings,
    activeRules: rules
  };
}

/** @deprecated Use scanDetailedInWorkers for untrusted or custom rule packs. */
export function scan(rulesDir: string, targetDir: string, options: ScanOptions = {}): Finding[] {
  return scanDetailed(rulesDir, targetDir, options).findings;
}

/** Asynchronous scan path used by the CLI and MCP server. Rule matching runs only in terminable workers. */
export async function scanDetailedInWorkers(rulesDir: string, targetDir: string, options: ScanOptions = {}): Promise<ScanResult> {
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    throw new Error(`Target must be an existing directory: ${targetDir}`);
  }
  const started = Date.now();
  const loadedRules = loadRules(rulesDir);
  const rules = resolveProfileRules(rulesDir, loadedRules, {
    profile: options.profile,
    enabledRules: options.enabledRules,
    excludeRules: options.excludeRules
  }).filter(rule => rule.id !== 'pii-leakage-in-output-001' || Boolean(options.enabledRules?.includes(rule.id)));
  const { files, skippedFiles } = walkDirectory(targetDir, options);
  const totalTimeoutMs = options.timeoutMs ?? 30_000;
  const remainingMs = Math.max(0, totalTimeoutMs - (Date.now() - started));
  const result = await scanFilesInWorkers(rules, files, { timeoutMs: remainingMs, workers: options.workers });
  const fileMap = new Map(files.map(f => [f.relativePath, f.fullPath]));
  const processed = postProcessFindings(result.findings, fileMap, options);
  return {
    findings: processed.findings,
    truncated: result.truncated,
    scannedFiles: result.scannedFiles,
    skippedFiles,
    durationMs: Date.now() - started,
    suppressed: processed.suppressed,
    baselineSuppressed: processed.baselineSuppressed,
    warnings: processed.warnings,
    activeRules: rules
  };
}
