import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import { Finding } from '../engine/scan';
import { computeFingerprint } from '../core/findings';

export interface ToolManifestEntry {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',')}}`;
}

export function hashToolDefinition(tool: ToolManifestEntry): string {
  const payload = canonicalize({
    name: tool.name,
    description: tool.description ?? '',
    inputSchema: tool.inputSchema ?? {}
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export class ManifestDriftDetector {
  private readonly sessionHashes = new Map<string, string>();
  private readonly pinnedHashes = new Map<string, string>();

  constructor(pinnedManifestPath?: string) {
    if (pinnedManifestPath) {
      const raw = JSON.parse(fs.readFileSync(pinnedManifestPath, 'utf8')) as
        | { tools?: ToolManifestEntry[] }
        | Record<string, string>;
      if (Array.isArray((raw as { tools?: ToolManifestEntry[] }).tools)) {
        for (const t of (raw as { tools: ToolManifestEntry[] }).tools) {
          this.pinnedHashes.set(t.name, hashToolDefinition(t));
        }
      } else {
        for (const [name, hash] of Object.entries(raw as Record<string, string>)) {
          this.pinnedHashes.set(name, hash);
        }
      }
    }
  }

  inspectToolsList(tools: ToolManifestEntry[]): Finding[] {
    const findings: Finding[] = [];
    for (const tool of tools) {
      if (!tool?.name) continue;
      const hash = hashToolDefinition(tool);
      const pinned = this.pinnedHashes.get(tool.name);
      const previous = this.sessionHashes.get(tool.name);

      if ((pinned && pinned !== hash) || (previous && previous !== hash)) {
        findings.push({
          ruleId: 'tool-manifest-drift',
          title: 'MCP Tool Manifest Drift (Rug-Pull Risk)',
          severity: 'high',
          confidence: 'high',
          category: 'supply-chain',
          file: '<runtime>',
          line: 1,
          column: 1,
          message: `tool ${tool.name} definition changed (rug-pull risk)`,
          remediation: 'Pin MCP tool manifests and require user re-approval when a tool description or schema changes.',
          fingerprint: computeFingerprint('tool-manifest-drift', '<runtime>', `${tool.name}:${hash}`),
          mapsTo: { owasp: ['A03:2025'], owasp_agentic: ['ASI04'], owasp_llm: ['LLM03:2025'] },
          detectionTier: 'structured',
          source: 'runtime'
        });
      }
      this.sessionHashes.set(tool.name, hash);
    }
    return findings;
  }
}

export function extractToolsFromEvent(parsed: unknown): ToolManifestEntry[] | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, any>;
  if (obj.type === 'tools_list' && Array.isArray(obj.tools)) return obj.tools;
  if (obj.result && Array.isArray(obj.result.tools)) return obj.result.tools;
  return null;
}
