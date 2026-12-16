import { loadRules, resolveRuleId, Rule } from '../engine/loader';
import { Finding } from '../engine/scan';
import { computeFingerprint } from '../core/findings';
import { toolCallEventSchema } from './schemas/tool-call.schema';
import { llmInputEventSchema } from './schemas/llm-input.schema';
import { llmOutputEventSchema } from './schemas/llm-output.schema';
import { detectMalaysianIC, detectMalaysianPhone } from './validators';
import { createRegex } from '../matchers/regex-engine';
import { Worker } from 'node:worker_threads';
import * as path from 'node:path';

export { detectMalaysianIC, detectMalaysianPhone } from './validators';

export interface RuntimeEvent { type: 'tool-call' | 'llm-input' | 'llm-output'; data: string; }

/** Explicit opt-in helper. The caller supplies live events; this module never starts instrumentation or network activity. */
export function validateRuntimeEvent(eventType: RuntimeEvent['type'], data: string): void {
  let parsed: unknown;
  try { parsed = JSON.parse(data); } catch { throw new Error('malformed JSON runtime event'); }
  const schema = eventType === 'tool-call' ? toolCallEventSchema : eventType === 'llm-input' ? llmInputEventSchema : llmOutputEventSchema;
  const result = schema.safeParse(parsed);
  if (!result.success) throw new Error('invalid runtime event shape');
}

export function redactPiiPreview(value: string): string {
  if (value.length <= 5) return '*'.repeat(value.length);
  const head = value.slice(0, 4);
  const tail = value.slice(-1);
  return `${head}${value.slice(4, -1).replace(/[A-Za-z0-9]/g, '*')}${tail}`;
}

export function inspectRuntimeEventInline(
  rulesDir: string,
  event: RuntimeEvent,
  ruleIds?: string[],
  options: { showRedacted?: boolean } = {}
): Finding[] {
  validateRuntimeEvent(event.type, event.data);
  const resolvedRuleIds = ruleIds?.map(id => resolveRuleId(rulesDir, id));
  const findings: Finding[] = [];
  for (const rule of loadRules(rulesDir)) {
    if (!rule.runtime) continue;
    if (resolvedRuleIds && !resolvedRuleIds.includes(rule.id)) continue;
    if (rule.id === 'pii-leakage-in-output-001' && event.type !== 'llm-output') continue;

    let textToScan = event.data;
    if (rule.id === 'pii-leakage-in-output-001') {
      try {
        const parsed = JSON.parse(event.data);
        textToScan = typeof parsed.content === 'string' ? parsed.content : '';
      } catch {
        textToScan = '';
      }
    }

    const conditions = rule.detection.conditions;
    const matchedLabels: string[] = [];
    const matches = conditions.map(condition => {
      let matched: boolean;
      if (condition.validator === 'my_ic_date') {
        matched = detectMalaysianIC(textToScan);
      } else if (condition.validator === 'my_phone') {
        matched = detectMalaysianPhone(textToScan);
      } else {
        matched = createRegex(condition.pattern, condition.flags ?? '').test(textToScan);
      }
      const ok = condition.negate ? !matched : matched;
      if (ok && condition.description) matchedLabels.push(condition.description);
      return ok;
    });
    const hit = (rule.detection.logic ?? 'AND') === 'OR' ? matches.some(Boolean) : matches.every(Boolean);
    if (!hit) continue;

    const fp = computeFingerprint(rule.id, '<runtime>', textToScan);
    let message = rule.id === 'pii-leakage-in-output-001'
      ? `Detected PII patterns in LLM output: ${matchedLabels.join(', ')} (PDPA Section 9 data-integrity principle)`
      : rule.description.split('\n')[0];
    if (rule.id === 'pii-leakage-in-output-001' && options.showRedacted) {
      const m = textToScan.match(/\b\d{6}-\d{2}-\d{4}\b|\b\d{12}\b|(?:\+?60\s*|(?:\b0))(?:1[0-9][\s-]?\d{3,4}[\s-]?\d{4}|[3-9][\s-]?\d{3,4}[\s-]?\d{4})\b|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (m) message += ` [preview: ${redactPiiPreview(m[0])}]`;
    }
    findings.push({
      ruleId: rule.id,
      title: rule.title,
      severity: rule.severity,
      confidence: (rule as any).confidence ?? 'high',
      category: rule.category,
      file: '<runtime>',
      line: 1,
      column: 1,
      message,
      remediation: rule.remediation,
      fingerprint: fp,
      mapsTo: rule.maps_to,
      detectionTier: rule.detection_tier,
      source: 'runtime'
    });
  }

  return findings;
}

export function inspectRuntimeEvent(
  rulesDir: string,
  event: RuntimeEvent,
  ruleIds?: string[],
  options: { maxEventBytes?: number; timeoutMs?: number; showRedacted?: boolean } = {}
): Promise<Finding[]> {
  const maxEventBytes = options.maxEventBytes ?? 1_000_000;
  if (Buffer.byteLength(event.data, 'utf8') > maxEventBytes) return Promise.reject(new Error('runtime event exceeds configured size limit'));
  const timeoutMs = options.timeoutMs ?? 30_000;
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'event-worker.js'), {
      workerData: { rulesDir, event, ruleIds, showRedacted: options.showRedacted }
    });
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      void worker.terminate().finally(() => reject(new Error('runtime event scan timed out')));
    }, timeoutMs);
    worker.once('message', (message: { findings?: Finding[]; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      if (message.error) reject(new Error(message.error));
      else resolve(message.findings ?? []);
    });
    worker.once('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
  });
}
