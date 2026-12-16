const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const OWASP_2021_TO_2025 = {
  'A01:2021': 'A01:2025',
  'A02:2021': 'A04:2025',
  'A03:2021': 'A05:2025',
  'A04:2021': 'A06:2025',
  'A05:2021': 'A02:2025',
  'A06:2021': 'A03:2025',
  'A07:2021': 'A07:2025',
  'A08:2021': 'A08:2025',
  'A09:2021': 'A09:2025',
  'A10:2021': 'A01:2025'
};

const AGENTIC_MAP = {
  'unescaped-prompt-concat-001': ['ASI01'],
  'indirect-prompt-injection-001': ['ASI01'],
  'indirect-tool-injection-001': ['ASI01'],
  'system-prompt-injection-001': ['ASI01'],
  'tool-description-prompt-injection-001': ['ASI01'],
  'tool-output-injection-001': ['ASI01', 'ASI06'],
  'unsafe-server-instructions-001': ['ASI01'],
  'system-prompt-leakage-001': ['ASI01'],
  'unvalidated-tool-args-001': ['ASI02'],
  'excessive-tool-permissions-001': ['ASI02', 'ASI03'],
  'missing-destructive-action-confirmation-001': ['ASI02', 'ASI09'],
  'missing-tool-arg-validation-001': ['ASI02'],
  'missing-tool-rate-limiting-001': ['ASI02', 'ASI08'],
  'tool-ssrf-001': ['ASI02'],
  'unbounded-tool-output-001': ['ASI02', 'ASI08'],
  'unrestricted-filesystem-access-001': ['ASI02'],
  'unrestricted-shell-exec-001': ['ASI02', 'ASI05'],
  'permissive-mcp-grant-001': ['ASI02', 'ASI03'],
  'missing-output-validation-001': ['ASI02'],
  'missing-output-sanitisation-001': ['ASI02'],
  'hardcoded-llm-key-001': ['ASI03'],
  'agent-credential-exposure-001': ['ASI03'],
  'missing-tool-auth-001': ['ASI03'],
  'missing-audit-logging-001': ['ASI03'],
  'sensitive-data-in-resources-001': ['ASI03'],
  'sensitive-retrieval-in-prompt-001': ['ASI03'],
  'rag-retrieval-access-control-001': ['ASI03'],
  'vector-store-tenant-isolation-001': ['ASI03'],
  'credential-stuffing-pattern-001': ['ASI03'],
  'session-fixation-001': ['ASI03'],
  'dependency-confusion-001': ['ASI04'],
  'tool-poisoning-001': ['ASI04'],
  'tool-schema-drift-001': ['ASI04'],
  'unverified-fine-tune-source-001': ['ASI04'],
  'model-integrity-verification-001': ['ASI04'],
  'training-data-provenance-missing-001': ['ASI04'],
  'insecure-auto-update-001': ['ASI04'],
  'agent-config-tampering-001': ['ASI04'],
  'unrestricted-code-exec-001': ['ASI05'],
  'unvalidated-agent-write-001': ['ASI05'],
  'remote-payload-exec-001': ['ASI05'],
  'onion-callback-endpoint-001': ['ASI05'],
  'i2p-endpoint-001': ['ASI05'],
  'agent-context-poisoning-001': ['ASI06'],
  'memory-write-without-integrity-001': ['ASI06'],
  'unsanitized-rag-write-001': ['ASI06'],
  'graph-query-injection-001': ['ASI06'],
  'embedding-sensitive-data-001': ['ASI06'],
  'missing-llm-error-handling-001': ['ASI08'],
  'no-llm-rate-limit-001': ['ASI08'],
  'unthrottled-model-output-001': ['ASI08'],
  'high-impact-action-without-approval-001': ['ASI09'],
  'agent-loop-budget-missing-001': ['ASI10']
};

const HEURISTIC_FORCE = new Set([
  'missing-consent-collection-001',
  'missing-privacy-notice-001',
  'unrestricted-pii-api-001',
  'missing-data-ttl-001',
  'missing-dsar-endpoint-001',
  'pii-sent-to-third-party-001',
  'missing-breach-log-js-001',
  'missing-breach-notification-001',
  'missing-rate-limit-java-001',
  'missing-rate-limit-py-001',
  'missing-nextjs-auth-001'
]);

function walkYaml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkYaml(full));
    else if (entry.isFile() && entry.name.endsWith('.yaml')) out.push(full);
  }
  return out.sort();
}

function migrateFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = yaml.load(raw, { schema: yaml.JSON_SCHEMA });
  if (!doc || typeof doc !== 'object') return false;

  let changed = false;
  const id = doc.id;
  const owasp = Array.isArray(doc.maps_to?.owasp) ? doc.maps_to.owasp : [];
  const has2021 = owasp.some(v => typeof v === 'string' && v.endsWith(':2021'));

  if (has2021) {
    const old2021 = owasp.filter(v => v.endsWith(':2021'));
    let next2025 = owasp.map(v => OWASP_2021_TO_2025[v] ?? v);
    if (id === 'missing-llm-error-handling-001') next2025 = ['A10:2025'];
    if (filePath.includes(`${path.sep}supply-chain${path.sep}`) || id === 'tool-poisoning-001' || id === 'tool-schema-drift-001') {
      next2025 = ['A03:2025'];
    }
    doc.maps_to.owasp = [...new Set(next2025)];
    doc.maps_to.owasp_2021 = [...new Set(old2021)];
    changed = true;
  }

  if (filePath.includes(`${path.sep}agent-threats${path.sep}`) && !doc.maps_to.owasp_agentic) {
    const asi = AGENTIC_MAP[id];
    if (!asi) throw new Error(`Missing ASI mapping for ${id}`);
    doc.maps_to.owasp_agentic = asi;
    changed = true;
  }

  if (HEURISTIC_FORCE.has(id) && doc.confidence !== 'heuristic') {
    doc.confidence = 'heuristic';
    changed = true;
  }

  const hasNegate = Array.isArray(doc.detection?.conditions) && doc.detection.conditions.some(c => c.negate);
  const mustDisable = doc.confidence === 'heuristic' && doc.detection?.scope === 'file' && hasNegate;
  if (doc.default_enabled === undefined || (mustDisable && doc.default_enabled !== false)) {
    doc.default_enabled = mustDisable ? false : true;
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, yaml.dump(doc, { lineWidth: 120, noRefs: true, quotingType: "'" }));
  }
  return changed;
}

const rulesDir = path.resolve(__dirname, '..', 'rules');
const files = walkYaml(rulesDir);
let updated = 0;
for (const file of files) {
  if (migrateFile(file)) updated++;
}
console.log(`Migrated ${updated}/${files.length} rule files.`);
