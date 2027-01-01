import { Finding, Severity } from '../core/findings';
import { SuppressedRecord } from '../core/suppressions';
import { getVersion } from '../core/version';
import { Rule } from '../engine/loader';

export interface SarifReportOptions {
  rules?: Rule[];
  suppressed?: SuppressedRecord[];
}

const SECURITY_SEVERITY: Record<Severity, string> = {
  critical: '9.5',
  high: '8.0',
  medium: '5.5',
  low: '3.0',
  informational: '1.0'
};

const SARIF_LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note',
  informational: 'note'
};

function collectTags(mapsTo: Rule['maps_to'] | Finding['mapsTo']): string[] {
  const tags: string[] = ['security'];
  if (!mapsTo) return tags;
  for (const v of mapsTo.owasp ?? []) tags.push(v);
  for (const v of mapsTo.owasp_llm ?? []) tags.push(v);
  for (const v of mapsTo.owasp_agentic ?? []) tags.push(v);
  for (const v of mapsTo.cwe ?? []) tags.push(v);
  if (mapsTo.atlas) tags.push(mapsTo.atlas);
  if (mapsTo.pdpa) tags.push('PDPA');
  return [...new Set(tags)];
}

export function formatSarif(findings: Finding[], options: SarifReportOptions = {}): string {
  const ruleMap = new Map<string, any>();

  for (const rule of options.rules ?? []) {
    const mappings = collectTags(rule.maps_to).filter(t => t !== 'security').join(', ');
    ruleMap.set(rule.id, {
      id: rule.id,
      name: rule.title,
      shortDescription: { text: rule.title },
      fullDescription: { text: rule.description.trim() },
      help: {
        text: `${rule.description.trim()}\n\nRemediation: ${rule.remediation}${mappings ? `\n\nMappings: ${mappings}` : ''}`
      },
      properties: {
        'security-severity': SECURITY_SEVERITY[rule.severity],
        tags: collectTags(rule.maps_to)
      }
    });
  }

  for (const f of findings) {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, {
        id: f.ruleId,
        name: f.title,
        shortDescription: { text: f.title },
        fullDescription: { text: f.message },
        help: { text: `${f.message}\n\nRemediation: ${f.remediation}` },
        properties: {
          'security-severity': SECURITY_SEVERITY[f.severity],
          tags: collectTags(f.mapsTo)
        }
      });
    }
  }

  const results: any[] = findings.map(f => ({
    ruleId: f.ruleId,
    level: SARIF_LEVEL[f.severity],
    message: { text: `${f.message} (${f.remediation})` },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: f.file, uriBaseId: '%SRCROOT%' },
          region: {
            startLine: f.line,
            startColumn: f.column,
            ...(f.endLine ? { endLine: f.endLine } : {})
          }
        }
      }
    ],
    partialFingerprints: {
      primaryLocationLineHash: f.fingerprint
    }
  }));

  for (const s of options.suppressed ?? []) {
    results.push({
      ruleId: s.ruleId,
      level: 'error',
      message: { text: `Suppressed critical finding (${s.ruleId})` },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: s.file, uriBaseId: '%SRCROOT%' },
            region: { startLine: s.line, startColumn: s.column }
          }
        }
      ],
      suppressions: [{ kind: s.kind, justification: s.reason }]
    });
  }

  const sarif = {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'agent-security-engine',
            version: getVersion(),
            rules: [...ruleMap.values()]
          }
        },
        results
      }
    ]
  };

  return JSON.stringify(sarif, null, 2);
}
