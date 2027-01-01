export interface SuppressedRecord {
  ruleId: string;
  file: string;
  line: number;
  column: number;
  reason: string;
  kind: 'inSource';
}

const COMMENT_PREFIXES = ['//', '#', '--', '/*', '<!--'];

function extractCommentBody(line: string): string | null {
  const idx = line.indexOf('agent-security-ignore');
  if (idx === -1) return null;
  const before = line.slice(0, idx);
  if (!COMMENT_PREFIXES.some(p => before.includes(p))) return null;
  let trimmed = line.slice(idx).trim();
  if (trimmed.endsWith('*/')) trimmed = trimmed.slice(0, -2).trim();
  else if (trimmed.endsWith('-->')) trimmed = trimmed.slice(0, -3).trim();
  return trimmed;
}

function isStandaloneCommentLine(line: string): boolean {
  const trimmed = line.trim();
  return COMMENT_PREFIXES.some(p => trimmed.startsWith(p));
}

export function parseSuppressionsForFile(
  file: string,
  content: string
): { map: Map<number, Map<string, string>>; warnings: string[] } {
  const lines = content.split(/\r?\n/);
  const map = new Map<number, Map<string, string>>();
  const warnings: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const body = extractCommentBody(lines[i]);
    if (!body) continue;

    const match = body.match(/^agent-security-ignore\[([^\]]+)\](?::\s*(.*))?$/);
    if (!match) {
      warnings.push(`${file}:${i + 1}: invalid suppression syntax (expected agent-security-ignore[rule-id]: <reason>)`);
      continue;
    }

    const ruleIds = match[1].split(',').map(s => s.trim()).filter(Boolean);
    const reason = (match[2] ?? '').trim();
    if (reason.length < 3) {
      warnings.push(`${file}:${i + 1}: suppression for [${ruleIds.join(', ')}] ignored because reason is missing or shorter than 3 characters`);
      continue;
    }

    let targetLine = i + 1;
    if (isStandaloneCommentLine(lines[i])) {
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim() === '') nextIdx++;
      if (nextIdx < lines.length) targetLine = nextIdx + 1;
    }

    if (!map.has(targetLine)) map.set(targetLine, new Map());
    const lineMap = map.get(targetLine)!;
    for (const id of ruleIds) lineMap.set(id, reason);
  }

  return { map, warnings };
}
