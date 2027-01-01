const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { scanDetailed } = require('../dist/core/scan-session');
const { inspectRuntimeEventInline } = require('../dist/monitor/index');

const RULES_DIR = path.resolve(__dirname, '..', 'rules');

test('NFR-04: engine and runtime monitor make zero outbound network calls', () => {
  const origNetConnect = net.connect;
  const origHttpRequest = http.request;
  const origHttpsRequest = https.request;
  const origFetch = globalThis.fetch;

  net.connect = () => { throw new Error('Network call blocked (NFR-04)'); };
  http.request = () => { throw new Error('HTTP call blocked (NFR-04)'); };
  https.request = () => { throw new Error('HTTPS call blocked (NFR-04)'); };
  globalThis.fetch = async () => { throw new Error('fetch blocked (NFR-04)'); };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nfr04-'));
  try {
    fs.writeFileSync(path.join(tmp, 'app.ts'), 'const k = "ghp_FAKE00000000000000000000000000000000";\n');
    const scanRes = scanDetailed(RULES_DIR, tmp, { profile: 'strict' });
    assert.ok(scanRes.findings.length >= 1);

    const monRes = inspectRuntimeEventInline(RULES_DIR, {
      type: 'llm-output',
      data: JSON.stringify({ type: 'llm_output', content: 'IC 900101-14-5678', timestamp: '2026-08-05T00:00:00Z' })
    });
    assert.ok(monRes.length >= 1);
  } finally {
    net.connect = origNetConnect;
    http.request = origHttpRequest;
    https.request = origHttpsRequest;
    globalThis.fetch = origFetch;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
