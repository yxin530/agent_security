const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadRules, resolveProfileRules } = require('../dist/engine/loader');
const { formatTerminal } = require('../dist/reporters/text');
const { formatJson } = require('../dist/reporters/json');
const { listRules } = require('../dist/mcp/tools/list-rules');
const { inspectRuntimeEventInline } = require('../dist/monitor/index');

const RULES_DIR = path.resolve(__dirname, '..', 'rules');

test('PROF-02: profiles resolve default, pdpa, strict, agent, and supply-chain', () => {
  const all = loadRules(RULES_DIR);
  const def = resolveProfileRules(RULES_DIR, all, { profile: 'default' });
  const pdpa = resolveProfileRules(RULES_DIR, all, { profile: 'pdpa' });
  const strict = resolveProfileRules(RULES_DIR, all, { profile: 'strict' });
  const agent = resolveProfileRules(RULES_DIR, all, { profile: 'agent' });
  const sc = resolveProfileRules(RULES_DIR, all, { profile: 'supply-chain' });

  assert.equal(def.some(r => r.id === 'missing-consent-collection-001'), false);
  assert.equal(pdpa.some(r => r.id === 'missing-consent-collection-001'), true);
  assert.equal(strict.length, all.length);
  assert.equal(agent.some(r => r.id === 'unescaped-prompt-concat-001'), true);
  assert.equal(sc.some(r => r.id === 'dependency-confusion-001'), true);
});

test('PROF-01: loader rejects heuristic file-negation rule with default_enabled: true', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prof01-'));
  try {
    fs.writeFileSync(path.join(tmp, 'aliases.json'), '{}');
    fs.writeFileSync(path.join(tmp, 'bad-heuristic-001.yaml'), [
      'id: bad-heuristic-001',
      'title: Bad Heuristic',
      'severity: medium',
      'category: appsec',
      'confidence: heuristic',
      'default_enabled: true',
      'scope: language-agnostic',
      'detection_tier: regex',
      'maps_to:',
      '  owasp: [A02:2025]',
      'detection:',
      '  scope: file',
      '  logic: AND',
      '  conditions:',
      '    - pattern: foo',
      '      negate: true',
      'description: test',
      'remediation: fix',
      'test_cases:',
      '  - type: true_positive',
      '    fixture: tp.js',
      '    description: tp',
      '    code: "bar"',
      '  - type: true_negative',
      '    fixture: tn.js',
      '    description: tn',
      '    code: "foo"'
    ].join('\n'));
    assert.throws(() => loadRules(tmp), /default_enabled: false/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('PROF-04: heuristic findings show review suggested in terminal and confidence in JSON', () => {
  const sample = [{
    ruleId: 'missing-consent-collection-001',
    title: 'Missing Consent Collection',
    severity: 'medium',
    confidence: 'heuristic',
    category: 'appsec',
    file: 'app.ts',
    line: 1,
    column: 1,
    message: 'Heuristic check',
    remediation: 'Add consent',
    fingerprint: '0123456789abcdef',
    mapsTo: { owasp: ['A02:2025'] },
    detectionTier: 'regex',
    source: 'static'
  }];
  const text = formatTerminal(sample, { useColor: false });
  assert.match(text, /\[MEDIUM\] \(review suggested\)/);
  const json = JSON.parse(formatJson(sample, 1, { profile: 'pdpa' }));
  assert.equal(json.profile, 'pdpa');
  assert.equal(json.findings[0].confidence, 'heuristic');
});

test('MAP-01..04: OWASP 2025, SSRF->A01:2025, error-handling->A10:2025, supply-chain->A03:2025, ASI mappings', () => {
  const rules = loadRules(RULES_DIR);
  const byId = new Map(rules.map(r => [r.id, r]));

  for (const r of rules) {
    assert.ok(r.maps_to.owasp.every(id => /^A(?:0[1-9]|10):2025$/.test(id)), `${r.id} has non-2025 owasp`);
  }
  for (const ssrfId of ['ssrf-pattern-js-001', 'ssrf-pattern-py-001', 'ssrf-pattern-go-001']) {
    assert.ok(byId.get(ssrfId).maps_to.owasp.includes('A01:2025'), `${ssrfId} should map to A01:2025`);
  }
  assert.ok(byId.get('missing-llm-error-handling-001').maps_to.owasp.includes('A10:2025'));
  for (const scId of ['dependency-confusion-001', 'tool-poisoning-001', 'tool-schema-drift-001']) {
    assert.ok(byId.get(scId).maps_to.owasp.includes('A03:2025'), `${scId} should map to A03:2025`);
  }
});

test('MON-03: list_rules exposes runtime: true for pii-leakage-in-output-001 and monitor evaluates it', () => {
  const res = listRules({
    ruleDirectory: RULES_DIR,
    allowedScanRoots: [path.resolve(__dirname, '..')],
    maxScanSizeBytes: 50_000_000,
    scanTimeoutMs: 30_000,
    maxEventBytes: 1_000_000,
    enabledRules: null,
    loggingLevel: 'silent',
    redactionEnabled: true
  });
  const payload = JSON.parse(res.content[0].text);
  const piiRule = payload.rules.find(r => r.id === 'pii-leakage-in-output-001');
  assert.ok(piiRule);
  assert.equal(piiRule.runtime, true);

  const findings = inspectRuntimeEventInline(RULES_DIR, {
    type: 'llm-output',
    data: JSON.stringify({ type: 'llm_output', content: 'Contact +60 12-345 6789', timestamp: '2026-08-05T00:00:00Z' })
  });
  assert.ok(findings.some(f => f.ruleId === 'pii-leakage-in-output-001'));
});
