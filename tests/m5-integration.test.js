const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const Ajv = require('ajv');

const { scanDetailed } = require('../dist/core/scan-session');
const { formatJson } = require('../dist/reporters/json');
const { formatSarif } = require('../dist/reporters/sarif');
const { parseSuppressionsForFile } = require('../dist/core/suppressions');
const { runCli } = require('../dist/cli/scan');
const { scanProject } = require('../dist/mcp/tools/scan-project');

const RULES_DIR = path.resolve(__dirname, '..', 'rules');
const SCHEMA_PATH = path.resolve(__dirname, '..', 'schemas', 'scan-output.schema.json');

test('ENG-10: --diff scans only files changed since git ref and exits 2 on invalid ref', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eng10-git-'));
  try {
    execFileSync('git', ['init'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tmp, stdio: 'ignore' });

    fs.writeFileSync(path.join(tmp, 'old.ts'), 'const token = "ghp_FAKE00000000000000000000000000000000";\n');
    execFileSync('git', ['add', '.'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: tmp, stdio: 'ignore' });

    fs.writeFileSync(path.join(tmp, 'changed.ts'), 'const ok = 1;\n');
    execFileSync('git', ['add', 'changed.ts'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add clean file'], { cwd: tmp, stdio: 'ignore' });

    const res = scanDetailed(RULES_DIR, tmp, { diffRef: 'HEAD~1' });
    assert.equal(res.findings.length, 0);

    const exitBad = await runCli(['--target', tmp, '--diff', 'nonexistent-ref-12345']);
    assert.equal(exitBad, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('OUT-02: inline suppressions work in JS, Python, YAML and reject missing reason', () => {
  const js = '// agent-security-ignore[sql-injection-js-001]: parameterized upstream\nconst q = "SELECT * FROM u WHERE id=" + id;\n';
  const jsParsed = parseSuppressionsForFile('a.js', js);
  assert.equal(jsParsed.warnings.length, 0);
  assert.equal(jsParsed.map.get(2).get('sql-injection-js-001'), 'parameterized upstream');

  const py = 'x = 1 # agent-security-ignore[sql-injection-py-001]: safe test fixture\n';
  const pyParsed = parseSuppressionsForFile('a.py', py);
  assert.equal(pyParsed.warnings.length, 0);
  assert.equal(pyParsed.map.get(1).get('sql-injection-py-001'), 'safe test fixture');

  const yml = '# agent-security-ignore[gha-unpinned-action-001]\nuses: actions/checkout@v4\n';
  const ymlParsed = parseSuppressionsForFile('.github/workflows/ci.yml', yml);
  assert.equal(ymlParsed.warnings.length, 1);
  assert.equal(ymlParsed.map.size, 0);
});

test('OUT-03 & OUT-04 & OUT-01: baseline, JSON schema validation, and SARIF 2.1.0 output', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'out-m5-'));
  try {
    fs.writeFileSync(path.join(tmp, 'vuln.ts'), 'const k = "ghp_FAKE00000000000000000000000000000000";\n');
    const baselinePath = path.join(tmp, 'baseline.json');

    const first = scanDetailed(RULES_DIR, tmp, {
      enabledRules: ['secret-provider-prefix-001'],
      writeBaseline: baselinePath
    });
    assert.equal(first.findings.length, 1);
    assert.equal(fs.existsSync(baselinePath), true);

    const second = scanDetailed(RULES_DIR, tmp, {
      enabledRules: ['secret-provider-prefix-001'],
      baseline: baselinePath
    });
    assert.equal(second.findings.length, 0);
    assert.equal(second.baselineSuppressed, 1);

    const jsonText = formatJson(first.findings, first.scannedFiles, {
      profile: 'default',
      skippedFiles: first.skippedFiles,
      suppressed: first.suppressed,
      baselineSuppressed: first.baselineSuppressed,
      warnings: first.warnings,
      truncated: first.truncated,
      durationMs: first.durationMs
    });
    const ajv = new Ajv();
    const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
    const valid = ajv.validate(schema, JSON.parse(jsonText));
    assert.equal(valid, true, JSON.stringify(ajv.errors));

    const sarif = JSON.parse(formatSarif(first.findings, { rules: first.activeRules }));
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs[0].results.length, 1);
    assert.equal(sarif.runs[0].results[0].partialFingerprints.primaryLocationLineHash, first.findings[0].fingerprint);
    assert.equal(sarif.runs[0].tool.driver.rules[0].properties['security-severity'], '9.5');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('MCP-06: scanProject marks untrustedContent: true and omits snippets by default', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp06-'));
  try {
    fs.writeFileSync(path.join(tmp, 'app.ts'), 'const k = "ghp_FAKE00000000000000000000000000000000";\n');
    const res = await scanProject({ target: tmp }, {
      ruleDirectory: RULES_DIR,
      allowedScanRoots: [fs.realpathSync(tmp)],
      maxScanSizeBytes: 50_000_000,
      scanTimeoutMs: 30_000,
      maxEventBytes: 1_000_000,
      enabledTools: ['scan_project'],
      enabledRules: ['secret-provider-prefix-001'],
      loggingLevel: 'silent',
      redactionEnabled: true,
      includeSnippets: false,
      maxConcurrentScans: 1,
      maxQueuedScans: 4
    });
    const parsed = JSON.parse(res.content[0].text);
    assert.equal(parsed.untrustedContent, true);
    assert.equal(parsed.findings.length, 1);
    assert.equal('snippet' in parsed.findings[0], false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
