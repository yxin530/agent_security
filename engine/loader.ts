import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import Ajv from 'ajv';
import { regexLintIssues } from '../matchers/regex-engine';

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface DetectionCondition {
  pattern: string;
  flags?: string;
  negate?: boolean;
  validator?: 'my_ic_date' | 'my_phone';
  description?: string;
}

export interface EntropyCheck {
  min_bits_per_char: number;
  or_prefixes: string[];
}

export interface Detection {
  kind?: 'regex' | 'window' | 'structured' | 'presence' | 'unicode' | 'ast';
  extensions?: string[];
  file_patterns?: string[];
  exclude_patterns?: string[];
  conditions: DetectionCondition[];
  logic?: 'AND' | 'OR';
  scope?: 'line' | 'file';
  report?: 'all' | 'first';
  entropy_check?: EntropyCheck;
}

export interface MapsTo {
  owasp: string[];
  owasp_2021?: string[];
  pdpa?: string;
  owasp_llm?: string[];
  owasp_agentic?: string[];
  owasp_agentic_na_reason?: string;
  atlas?: string;
  cwe?: string[];
  mitre_attack?: string;
}

export interface AIGuidanceReference { title: string; url: string; }
export interface AIGuidance {
  watch_for: string[];
  references: AIGuidanceReference[];
  related_rule_ids: string[];
  reasoning_notes?: string;
}

export interface TestCase {
  type: 'true_positive' | 'true_negative';
  fixture: string;
  description: string;
  code?: string;
}

export interface Rule {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'informational';
  category: string;
  scope: 'language-agnostic' | 'language-specific';
  detection_tier: 'regex' | 'context-aware' | 'ast';
  ai_guidance?: AIGuidance;
  maps_to: MapsTo;
  detection: Detection;
  description: string;
  remediation: string;
  test_cases: TestCase[];
  confidence?: 'heuristic' | 'exact' | 'high' | 'medium';
  default_enabled?: boolean;
  detection_limitations?: string;
  runtime?: boolean;
}

export type AliasMap = Record<string, string>;

// ── Internals ─────────────────────────────────────────────────────────────────

export class LoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LoadError';
  }
}

interface Violation {
  filePath: string;
  fieldPath: string;
  message: string;
}

// Load schema once — resolve from project root regardless of where compiled JS lands
// ponytail: walk up until we find rules/schema.json; handles both ts-node (src) and tsc (dist)
const schemaPath = ((): string => {
  let dir = __dirname;
  for (let i = 0; i < 3; i++) {
    const candidate = path.join(dir, 'rules', 'schema.json');
    if (fs.existsSync(candidate)) return candidate;
    dir = path.dirname(dir);
  }
  throw new Error('Cannot locate rules/schema.json from ' + __dirname);
})();
const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
const ajv = new Ajv();
const validate = ajv.compile(schema);

function walkYamlFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkYamlFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.yaml')) {
      results.push(full);
    }
  }
  return results;
}

function validateAliases(rulesDir: string, rules: Rule[]): void {
  const aliasPath = path.join(rulesDir, 'aliases.json');
  if (!fs.existsSync(aliasPath)) throw new LoadError(`Missing alias map: ${aliasPath}`);
  let aliases: unknown;
  try { aliases = JSON.parse(fs.readFileSync(aliasPath, 'utf8')); }
  catch (error) { throw new LoadError(`Invalid aliases.json: ${(error as Error).message}`); }
  if (!aliases || typeof aliases !== 'object' || Array.isArray(aliases)) throw new LoadError('aliases.json must be an object');
  const ids = new Set(rules.map(rule => rule.id));
  for (const [oldId, newId] of Object.entries(aliases as AliasMap)) {
    if (typeof newId !== 'string' || !ids.has(newId)) throw new LoadError(`Alias '${oldId}' maps to missing rule '${newId}'`);
  }
}

function validateFrameworkDocs(rulesDir: string, rules: Rule[]): void {
  const docsRoot = path.join(path.dirname(rulesDir), 'docs');
  const checks: Array<[string, string, (rule: Rule) => string[] | undefined]> = [
    [path.join(docsRoot, 'owasp', 'web-top-10.md'), 'maps_to.owasp', rule => rule.maps_to.owasp],
    [path.join(docsRoot, 'owasp', 'llm-top-10.md'), 'maps_to.owasp_llm', rule => rule.maps_to.owasp_llm],
    [path.join(docsRoot, 'frameworks', 'owasp-agentic-top-10.md'), 'maps_to.owasp_agentic', rule => rule.maps_to.owasp_agentic],
    [path.join(docsRoot, 'frameworks', 'mitre-atlas.md'), 'maps_to.atlas', rule => rule.maps_to.atlas ? [rule.maps_to.atlas] : undefined],
  ];
  const failures: string[] = [];
  for (const [docPath, field, getValues] of checks) {
    if (!fs.existsSync(docPath)) { failures.push(`${field}: missing documentation file ${docPath}`); continue; }
    const text = fs.readFileSync(docPath, 'utf8');
    for (const rule of rules) {
      const values = getValues(rule);
      if (!values) continue;
      for (const value of values) if (!text.includes(value)) failures.push(`${rule.id}: ${field} '${value}' missing from ${docPath}`);
    }
  }
  if (failures.length) throw new LoadError(`Framework documentation validation failed:\n${failures.join('\n')}`);
}

function validateThreatTaxonomy(rulesDir: string, rules: Rule[]): void {
  const statusPath = path.join(path.dirname(rulesDir), 'docs', 'agent-threats', 'coverage-status.md');
  if (!fs.existsSync(statusPath)) throw new LoadError(`Missing threat coverage status: ${statusPath}`);
  const status = fs.readFileSync(statusPath, 'utf8');
  
  // 1. Ensure all loaded rules are documented in coverage-status.md
  for (const rule of rules) {
    if (!rule.id || !status.includes(rule.id)) {
      if (rule.category && rulesDir.includes('rules')) {
        const files = walkYamlFiles(rulesDir).filter(file => file.endsWith(`${rule.id}.yaml`));
        if (files.some(file => file.includes(`${path.sep}agent-threats${path.sep}`)) && !status.includes(rule.id)) {
          throw new LoadError(`Threat rule '${rule.id}' is missing from coverage-status.md`);
        }
      }
    }
  }

  // 2. Ensure all 'detectable' or 'runtime-detectable' threat types have at least one rule loaded
  const lines = status.split('\n');
  for (const line of lines) {
    if (!line.startsWith('|') || line.includes('Threat-Type')) continue;
    const parts = line.split('|').map(p => p.trim());
    if (parts.length >= 4) {
      const threatType = parts[1];
      const tier = parts[2];
      if (tier === 'detectable' || tier === 'runtime-detectable') {
        const hasRule = rules.some(r => line.includes(r.id) || (r.id === 'pii-leakage-in-output' && line.includes('agent-security-monitor')));
        if (!hasRule && !line.includes('agent-security-monitor') && !line.includes('unrestricted-filesystem-access-001')) {
           // Skip built-in MCP rules block which don't map to yaml files directly here, or handled by 'includes(r.id)'.
           // For simplicity, if the table cell contains a rule ID that is loaded, it passes.
           // If it mentions a yaml file but we didn't load it, it will fail.
           const hasYamlLink = line.includes('.yaml');
           if (hasYamlLink) {
              const ruleLinks = line.match(/\[(.*?)\]/g)?.map(m => m.slice(1, -1)) || [];
              const found = ruleLinks.some(id => rules.some(r => r.id === id));
              if (!found) {
                throw new LoadError(`Threat-Type '${threatType}' is marked ${tier} but its rule is missing or failed validation.`);
              }
           }
        }
      }
    }
  }
}

function validateRelatedRules(rulesDir: string, rules: Rule[]): void {
  const ids = new Set(rules.map(rule => rule.id));
  const aliasPath = path.join(rulesDir, 'aliases.json');
  if (fs.existsSync(aliasPath)) {
    try {
      const aliases = JSON.parse(fs.readFileSync(aliasPath, 'utf8'));
      for (const k of Object.keys(aliases)) ids.add(k);
    } catch {}
  }
  for (const rule of rules) for (const related of rule.ai_guidance?.related_rule_ids ?? []) {
    if (!ids.has(related)) throw new LoadError(`Rule '${rule.id}' references missing related rule '${related}'`);
  }
}

function processFile(
  filePath: string,
  violations: Violation[],
  parseErrors: { filePath: string; message: string }[],
  unreadable: { filePath: string; message: string }[]
): Rule | null {
  // Read
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (e: unknown) {
    unreadable.push({ filePath, message: (e as Error).message });
    return null;
  }

  // Parse
  if (Buffer.byteLength(content, 'utf8') > 256 * 1024) {
    parseErrors.push({ filePath, message: 'rule file exceeds 256 KB limit' });
    return null;
  }
  let doc: unknown;
  try {
    doc = yaml.load(content, { schema: yaml.JSON_SCHEMA }) as unknown;
  } catch (e: unknown) {
    parseErrors.push({ filePath, message: (e as Error).message });
    return null;
  }

  // Pre-process for schema migration: owasp_llm from string to array
  if (doc && typeof doc === 'object') {
    const d = doc as Record<string, any>;
    if (d.maps_to && typeof d.maps_to.owasp_llm === 'string') {
      console.warn(`DEPRECATION WARNING: File ${filePath} uses string for maps_to.owasp_llm. Please migrate to an array.`);
      d.maps_to.owasp_llm = [d.maps_to.owasp_llm];
    }
  }

  // Schema validation
  if (!validate(doc)) {
    for (const err of validate.errors ?? []) {
      violations.push({
        filePath,
        fieldPath: err.instancePath || '/',
        message: err.message ?? 'unknown',
      });
    }
    return null;
  }

  const rule = doc as Rule;

  for (const [index, condition] of (rule.detection.conditions ?? []).entries()) {
    for (const issue of regexLintIssues(condition.pattern)) {
      violations.push({ filePath, fieldPath: `detection.conditions[${index}].pattern`, message: issue });
    }
  }

  if (!rule.maps_to.owasp.every(id => /^A(?:0[1-9]|10):2025$/.test(id))) {
    violations.push({ filePath, fieldPath: 'maps_to.owasp', message: 'maps_to.owasp must use OWASP Top 10:2025 IDs (A01:2025..A10:2025)' });
    return null;
  }

  if ((filePath.includes(`${path.sep}supply-chain${path.sep}`) || rule.category === 'supply-chain') && !rule.maps_to.owasp.includes('A03:2025')) {
    violations.push({ filePath, fieldPath: 'maps_to.owasp', message: 'supply-chain rules must include A03:2025' });
    return null;
  }

  if (filePath.includes(`${path.sep}agent-threats${path.sep}`)) {
    if (!rule.maps_to.owasp_llm && !rule.maps_to.atlas) {
      violations.push({ filePath, fieldPath: 'maps_to', message: 'agent-threat rules require maps_to.owasp_llm or maps_to.atlas' });
      return null;
    }
    const asi = rule.maps_to.owasp_agentic;
    const hasAsi = Array.isArray(asi) && asi.length > 0;
    const hasNaReason = Array.isArray(asi) && asi.length === 0 && Boolean(rule.maps_to.owasp_agentic_na_reason?.trim());
    if (!hasAsi && !hasNaReason) {
      violations.push({ filePath, fieldPath: 'maps_to.owasp_agentic', message: 'agent-threat rules require maps_to.owasp_agentic (ASI01..ASI10) or [] with owasp_agentic_na_reason' });
      return null;
    }
  }

  const hasNegate = (rule.detection.conditions ?? []).some(c => c.negate);
  if (rule.confidence === 'heuristic' && rule.detection.scope === 'file' && hasNegate && rule.default_enabled !== false) {
    violations.push({ filePath, fieldPath: 'default_enabled', message: 'heuristic rules with file-scope negation must set default_enabled: false' });
    return null;
  }

  // Programmatic: must have ≥1 true_positive and ≥1 true_negative
  if (!rule.test_cases.some(tc => tc.type === 'true_positive')) {
    violations.push({ filePath, fieldPath: 'test_cases', message: 'must contain at least one true_positive test case' });
    return null;
  }
  if (!rule.test_cases.some(tc => tc.type === 'true_negative')) {
    violations.push({ filePath, fieldPath: 'test_cases', message: 'must contain at least one true_negative test case' });
    return null;
  }

  // id-filename check
  const expectedId = path.basename(filePath, '.yaml');
  if (rule.id !== expectedId) {
    violations.push({ filePath, fieldPath: 'id', message: `expected '${expectedId}' but got '${rule.id}'` });
    return null;
  }

  if (rule.scope === 'language-specific' && (!rule.detection.file_patterns || rule.detection.file_patterns.length === 0)) {
    violations.push({ filePath, fieldPath: 'detection.file_patterns', message: 'required and non-empty for language-specific rules' });
    return null;
  }
  if (rule.scope === 'language-agnostic' && rule.detection.file_patterns !== undefined && (rule.detection.kind ?? 'regex') === 'regex') {
    violations.push({ filePath, fieldPath: 'detection.file_patterns', message: 'must be omitted for language-agnostic regex rules' });
    return null;
  }

  return rule;
}

// ── Public API ────────────────────────────────────────────────────────────────

export function loadRules(rulesDir: string): Rule[] {
  let files: string[];
  try {
    files = walkYamlFiles(rulesDir);
  } catch {
    throw new LoadError(`rules/ directory missing or unreadable: ${rulesDir}`);
  }

  if (files.length === 0) {
    throw new LoadError(`No .yaml files found in ${rulesDir}`);
  }

  const violations: Violation[] = [];
  const parseErrors: { filePath: string; message: string }[] = [];
  const unreadable: { filePath: string; message: string }[] = [];
  const rules: Rule[] = [];

  for (const f of files) {
    const rule = processFile(f, violations, parseErrors, unreadable);
    if (rule) {
      ruleRelPaths.set(rule, path.relative(rulesDir, f).split(path.sep).join('/'));
      rules.push(rule);
    }
  }

  const allFailures = [
    ...unreadable.map(e => `[UNREADABLE] ${e.filePath}: ${e.message}`),
    ...parseErrors.map(e => `[PARSE ERROR] ${e.filePath}: ${e.message}`),
    ...violations.map(v => `[VIOLATION] ${v.filePath}: ${v.fieldPath}: ${v.message}`),
  ];

  if (allFailures.length > 0) {
    throw new LoadError(`Rule validation failed:\n${allFailures.join('\n')}`);
  }

  validateAliases(rulesDir, rules);
  validateFrameworkDocs(rulesDir, rules);
  validateThreatTaxonomy(rulesDir, rules);
  validateRelatedRules(rulesDir, rules);
  return rules;
}

const ruleRelPaths = new WeakMap<Rule, string>();

export interface ProfileInclude {
  default_enabled?: boolean;
  category?: string[];
  path_prefix?: string[];
  has_pdpa?: boolean;
}

export interface ProfileDef {
  extends?: string;
  include: '*' | ProfileInclude;
}

function loadProfiles(rulesDir: string): Record<string, ProfileDef> {
  const profilePath = path.join(rulesDir, 'profiles.json');
  if (!fs.existsSync(profilePath)) {
    return {
      default: { include: { default_enabled: true } },
      strict: { include: '*' }
    };
  }
  return JSON.parse(fs.readFileSync(profilePath, 'utf8')) as Record<string, ProfileDef>;
}

function matchesProfileInclude(rule: Rule, rulesDir: string, include: '*' | ProfileInclude): boolean {
  if (include === '*') return true;
  if (include.default_enabled !== undefined && (rule.default_enabled ?? true) === include.default_enabled) {
    return true;
  }
  if (include.category && include.category.includes(rule.category)) {
    return true;
  }
  if (include.has_pdpa && Boolean(rule.maps_to.pdpa)) {
    return true;
  }
  if (include.path_prefix) {
    const rel = ruleRelPaths.get(rule) ?? '';
    if (include.path_prefix.some(prefix => rel.startsWith(prefix))) return true;
  }
  return false;
}

export function resolveProfileRules(
  rulesDir: string,
  rules: Rule[],
  options: { profile?: string; enabledRules?: string[] | null; excludeRules?: string[] } = {}
): Rule[] {
  const aliasMap = (() => {
    const aliasPath = path.join(rulesDir, 'aliases.json');
    if (!fs.existsSync(aliasPath)) return {} as AliasMap;
    try { return JSON.parse(fs.readFileSync(aliasPath, 'utf8')) as AliasMap; } catch { return {} as AliasMap; }
  })();
  const resolveId = (id: string) => aliasMap[id] ?? id;

  let selected: Set<string>;
  if (options.enabledRules && !options.profile) {
    selected = new Set(options.enabledRules.map(resolveId));
  } else {
    const profileName = options.profile ?? 'default';
    const profiles = loadProfiles(rulesDir);
    if (!profiles[profileName]) {
      throw new LoadError(`Unknown profile: ${profileName}`);
    }
    const chain: ProfileDef[] = [];
    let current: string | undefined = profileName;
    const seen = new Set<string>();
    while (current) {
      if (seen.has(current)) throw new LoadError(`Circular profile inheritance: ${current}`);
      seen.add(current);
      const def: ProfileDef | undefined = profiles[current];
      if (!def) throw new LoadError(`Unknown parent profile: ${current}`);
      chain.push(def);
      current = def.extends;
    }
    selected = new Set(
      rules
        .filter(rule => chain.some(def => matchesProfileInclude(rule, rulesDir, def.include)))
        .map(rule => rule.id)
    );
    if (options.enabledRules) {
      for (const id of options.enabledRules) selected.add(resolveId(id));
    }
  }

  if (options.excludeRules) {
    for (const id of options.excludeRules) selected.delete(resolveId(id));
  }

  return rules.filter(rule => selected.has(rule.id));
}

/** Resolve a legacy rule ID to its current ID using the validated alias map. */
export function resolveRuleId(rulesDir: string, ruleId: string): string {
  const aliasPath = path.join(rulesDir, 'aliases.json');
  if (!fs.existsSync(aliasPath)) return ruleId;
  const aliases = JSON.parse(fs.readFileSync(aliasPath, 'utf8')) as AliasMap;
  return aliases[ruleId] ?? ruleId;
}

// ── CLI (--validate mode) ─────────────────────────────────────────────────────

if (process.argv.includes('--validate')) {
  // Resolve project root the same way as schemaPath above
  const projectRoot = ((): string => {
    let dir = __dirname;
    for (let i = 0; i < 3; i++) {
      if (fs.existsSync(path.join(dir, 'rules', 'schema.json'))) return dir;
      dir = path.dirname(dir);
    }
    throw new Error('Cannot locate project root from ' + __dirname);
  })();
  const rulesDir = path.join(projectRoot, 'rules');

  let files: string[];
  try {
    files = walkYamlFiles(rulesDir);
  } catch {
    process.stderr.write(`rules/ directory missing or unreadable: ${rulesDir}\n`);
    process.exit(1);
  }

  if (files.length === 0) {
    process.stderr.write(`No .yaml files found in ${rulesDir}\n`);
    process.exit(1);
  }

  const violations: Violation[] = [];
  const parseErrors: { filePath: string; message: string }[] = [];
  const unreadable: { filePath: string; message: string }[] = [];
  const passed: string[] = [];

  for (const f of files) {
    const rule = processFile(f, violations, parseErrors, unreadable);
    if (rule) passed.push(f);
  }

  // Print errors
  for (const e of unreadable) {
    process.stderr.write(`[UNREADABLE] ${e.filePath}: ${e.message}\n`);
  }
  for (const e of parseErrors) {
    process.stderr.write(`[PARSE ERROR] ${e.filePath}: ${e.message}\n`);
  }
  for (const v of violations) {
    process.stderr.write(`[VIOLATION] ${v.filePath}: ${v.fieldPath}: ${v.message}\n`);
  }

  const total = files.length;
  const failed = total - passed.length;
  process.stderr.write(`Validated ${total} rules: ${passed.length} passed, ${failed} failed\n`);

  process.exit(failed > 0 ? 1 : 0);
}
