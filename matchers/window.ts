import { Rule } from '../engine/loader';
import { createRegex, RegexHandle } from './regex-engine';
import { MatchSpan } from './regex';

export interface WindowMatcherSpec {
  anchor: { pattern: string; flags?: string };
  require_absent?: { within: { before: number; after: number }; pattern: string; flags?: string };
  require_present?: { within: { before: number; after: number }; pattern: string; flags?: string };
}

export function matchWindowRule(rule: Rule, content: string, precomputedLines?: string[]): MatchSpan[] {
  const det = rule.detection as unknown as WindowMatcherSpec & { report?: 'all' | 'first' };
  if (!det.anchor?.pattern) return [];

  const anchorRe: RegexHandle = createRegex(det.anchor.pattern, det.anchor.flags ?? '');
  const absentRe = det.require_absent?.pattern ? createRegex(det.require_absent.pattern, det.require_absent.flags ?? '') : null;
  const presentRe = det.require_present?.pattern ? createRegex(det.require_present.pattern, det.require_present.flags ?? '') : null;

  const lines = precomputedLines ?? content.split(/\r?\n/);
  const results: MatchSpan[] = [];

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const exec = anchorRe.exec(lineText, 0);
    if (!exec) continue;

    if (absentRe && det.require_absent) {
      const start = Math.max(0, i - (det.require_absent.within?.before ?? 0));
      const end = Math.min(lines.length - 1, i + (det.require_absent.within?.after ?? 0));
      const windowText = lines.slice(start, end + 1).join('\n');
      if (absentRe.test(windowText)) continue;
    }

    if (presentRe && det.require_present) {
      const start = Math.max(0, i - (det.require_present.within?.before ?? 0));
      const end = Math.min(lines.length - 1, i + (det.require_present.within?.after ?? 0));
      const windowText = lines.slice(start, end + 1).join('\n');
      if (!presentRe.test(windowText)) continue;
    }

    results.push({
      line: i + 1,
      column: exec.index + 1,
      lineText
    });

    if (det.report === 'first') break;
  }

  return results;
}
