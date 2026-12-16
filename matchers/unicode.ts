import { Rule } from '../engine/loader';
import { MatchSpan } from './regex';
import { matchGlobPattern } from './index';

export type UnicodeClass = 'zero_width' | 'bidi_control' | 'tag_chars';

export interface UnicodeMatcherSpec {
  classes?: UnicodeClass[];
  allow?: { bom_at_offset_0?: boolean };
  severity_by_path?: Array<{ pattern: string; severity: Rule['severity']; classes?: UnicodeClass[] }>;
}

function classifyCodePoint(cp: number): UnicodeClass | null {
  if ((cp >= 0x200b && cp <= 0x200d) || cp === 0x2060 || cp === 0xfeff) return 'zero_width';
  if ((cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069)) return 'bidi_control';
  if (cp >= 0xe0000 && cp <= 0xe007f) return 'tag_chars';
  return null;
}

export function matchUnicodeRule(
  rule: Rule,
  content: string,
  relativePath: string,
  precomputedLines?: string[]
): Array<MatchSpan & { severityOverride?: Rule['severity']; detailMessage?: string }> {
  const det = rule.detection as unknown as UnicodeMatcherSpec;
  let activeClasses = new Set<UnicodeClass>(det.classes ?? ['zero_width', 'bidi_control', 'tag_chars']);
  let severityOverride: Rule['severity'] | undefined;

  if (det.severity_by_path) {
    for (const entry of det.severity_by_path) {
      if (matchGlobPattern(relativePath, entry.pattern)) {
        severityOverride = entry.severity;
        if (entry.classes) activeClasses = new Set(entry.classes);
        break;
      }
    }
  }

  const allowBom = det.allow?.bom_at_offset_0 ?? true;
  const lines = precomputedLines ?? content.split(/\r?\n/);
  const results: Array<MatchSpan & { severityOverride?: Rule['severity']; detailMessage?: string }> = [];

  let line = 1;
  let col = 1;
  let runStartLine = 0;
  let runStartCol = 0;
  let runCounts: Map<number, number> | null = null;

  const flushRun = () => {
    if (!runCounts || runCounts.size === 0) return;
    const summary = [...runCounts.entries()]
      .map(([cp, count]) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')} ×${count}`)
      .join(', ');
    results.push({
      line: runStartLine,
      column: runStartCol,
      lineText: lines[runStartLine - 1] ?? '',
      severityOverride,
      detailMessage: `Hidden Unicode characters detected: ${summary}`
    });
    runCounts = null;
  };

  for (let i = 0; i < content.length; ) {
    const cp = content.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;

    if (cp === 0x0a) {
      flushRun();
      line++;
      col = 1;
      i += step;
      continue;
    }

    const cls = classifyCodePoint(cp);
    const isBomAt0 = i === 0 && cp === 0xfeff && allowBom;
    if (cls && activeClasses.has(cls) && !isBomAt0) {
      if (!runCounts) {
        runStartLine = line;
        runStartCol = col;
        runCounts = new Map();
      }
      runCounts.set(cp, (runCounts.get(cp) ?? 0) + 1);
    } else {
      flushRun();
    }

    col++;
    i += step;
  }
  flushRun();

  return results;
}
