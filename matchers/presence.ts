import * as fs from 'node:fs';
import * as path from 'node:path';
import { Rule } from '../engine/loader';
import { MatchSpan } from './regex';
import { parseStructuredDocument, selectJsonPath } from './structured';

export interface PresenceMatcherSpec {
  requires_any_sibling: string[];
  only_if?: {
    structured?: { select: string; exists?: boolean };
  };
}

export function matchPresenceRule(
  rule: Rule,
  content: string,
  fullPath: string,
  precomputedLines?: string[]
): MatchSpan[] {
  const det = rule.detection as unknown as PresenceMatcherSpec;
  const siblings = det.requires_any_sibling ?? [];
  if (siblings.length === 0) return [];

  if (det.only_if?.structured) {
    const root = parseStructuredDocument(content, fullPath, 'auto');
    if (!root) return [];
    const nodes = selectJsonPath(root, det.only_if.structured.select);
    const hasVal = nodes.some(n => {
      if (n.value && typeof n.value === 'object' && !Array.isArray(n.value)) {
        return Object.keys(n.value as Record<string, unknown>).length > 0;
      }
      return n.value !== null && n.value !== undefined;
    });
    if (det.only_if.structured.exists !== false && !hasVal) return [];
  }

  const dir = path.dirname(fullPath);
  const foundSibling = siblings.some(name => fs.existsSync(path.join(dir, name)));
  if (foundSibling) return [];

  const lines = precomputedLines ?? content.split(/\r?\n/);
  return [{ line: 1, column: 1, lineText: lines[0] ?? '' }];
}
