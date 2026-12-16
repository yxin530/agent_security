import * as yaml from 'yaml';
import { Rule } from '../engine/loader';
import { createRegex } from './regex-engine';
import { MatchSpan } from './regex';

export interface StructuredNode {
  value: unknown;
  key?: string;
  parent?: StructuredNode;
  line: number;
  column: number;
  children?: Map<string, StructuredNode>;
  items?: StructuredNode[];
}

export interface StructuredPredicate {
  path?: string;
  value_matches?: string;
  value_matches_flags?: string;
  value_not_matches?: string;
  key_matches?: string;
  exists?: boolean;
  not_exists?: boolean;
  sibling_not_exists?: string;
  rule_ref?: string;
}

export interface StructuredMatcherSpec {
  format?: 'json' | 'jsonc' | 'yaml' | 'auto';
  when?: { select: string; where?: StructuredPredicate[] };
  select: string;
  where?: StructuredPredicate[];
  severity_override_if_no_where?: Rule['severity'];
}

function makeLineResolver(content: string): (offset: number) => { line: number; column: number } {
  const starts = [0];
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return (offset: number) => {
    let lo = 0, hi = starts.length - 1, idx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid] <= offset) { idx = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    return { line: idx + 1, column: offset - starts[idx] + 1 };
  };
}

function parseJsoncWithPositions(content: string): StructuredNode | null {
  const posOf = makeLineResolver(content);
  let i = 0;
  const len = content.length;

  function skipWsAndComments() {
    while (i < len) {
      const ch = content[i];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { i++; continue; }
      if (ch === '/' && content[i + 1] === '/') {
        i += 2;
        while (i < len && content[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && content[i + 1] === '*') {
        i += 2;
        while (i < len && !(content[i] === '*' && content[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      break;
    }
  }

  function parseString(): string {
    i++; // "
    let out = '';
    while (i < len) {
      const ch = content[i++];
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = content[i++];
        if (esc === 'n') out += '\n';
        else if (esc === 'r') out += '\r';
        else if (esc === 't') out += '\t';
        else if (esc === 'u') {
          out += String.fromCharCode(parseInt(content.slice(i, i + 4), 16));
          i += 4;
        } else out += esc;
      } else {
        out += ch;
      }
    }
    throw new Error('Unterminated string');
  }

  function parseValue(key?: string, parent?: StructuredNode): StructuredNode {
    skipWsAndComments();
    const start = i;
    const { line, column } = posOf(start);
    const ch = content[i];

    if (ch === '{') {
      i++;
      const children = new Map<string, StructuredNode>();
      const obj: Record<string, unknown> = {};
      const node: StructuredNode = { value: obj, key, parent, line, column, children };
      skipWsAndComments();
      while (i < len && content[i] !== '}') {
        skipWsAndComments();
        if (content[i] === '}') break;
        if (content[i] !== '"') throw new Error('Expected string key');
        const k = parseString();
        skipWsAndComments();
        if (content[i] !== ':') throw new Error('Expected :');
        i++;
        const child = parseValue(k, node);
        children.set(k, child);
        obj[k] = child.value;
        skipWsAndComments();
        if (content[i] === ',') { i++; skipWsAndComments(); }
        else break;
      }
      if (content[i] !== '}') throw new Error('Expected }');
      i++;
      return node;
    }

    if (ch === '[') {
      i++;
      const items: StructuredNode[] = [];
      const arr: unknown[] = [];
      const node: StructuredNode = { value: arr, key, parent, line, column, items };
      skipWsAndComments();
      while (i < len && content[i] !== ']') {
        skipWsAndComments();
        if (content[i] === ']') break;
        const item = parseValue(undefined, node);
        items.push(item);
        arr.push(item.value);
        skipWsAndComments();
        if (content[i] === ',') { i++; skipWsAndComments(); }
        else break;
      }
      if (content[i] !== ']') throw new Error('Expected ]');
      i++;
      return node;
    }

    if (ch === '"') {
      const val = parseString();
      return { value: val, key, parent, line, column };
    }

    // primitive (number, boolean, null)
    const m = content.slice(i).match(/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
    if (!m) throw new Error(`Unexpected token at ${i}`);
    i += m[0].length;
    const val = m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : Number(m[0]);
    return { value: val, key, parent, line, column };
  }

  try {
    return parseValue();
  } catch {
    return null;
  }
}

function buildYamlNode(
  node: unknown,
  lineCounter: yaml.LineCounter,
  key?: string,
  parent?: StructuredNode
): StructuredNode {
  const range = (node as { range?: [number, number, number?] } | null)?.range;
  const pos = range ? lineCounter.linePos(range[0]) : { line: 1, col: 1 };
  const line = pos.line;
  const column = pos.col;

  if (yaml.isMap(node)) {
    const children = new Map<string, StructuredNode>();
    const obj: Record<string, unknown> = {};
    const out: StructuredNode = { value: obj, key, parent, line, column, children };
    for (const pair of node.items) {
      const k = yaml.isScalar(pair.key) ? String(pair.key.value) : String(pair.key);
      const child = buildYamlNode(pair.value, lineCounter, k, out);
      if (yaml.isScalar(pair.key) && pair.key.range) {
        const kPos = lineCounter.linePos(pair.key.range[0]);
        child.line = kPos.line;
        child.column = kPos.col;
      }
      children.set(k, child);
      obj[k] = child.value;
    }
    return out;
  }

  if (yaml.isSeq(node)) {
    const items: StructuredNode[] = [];
    const arr: unknown[] = [];
    const out: StructuredNode = { value: arr, key, parent, line, column, items };
    for (const item of node.items) {
      const child = buildYamlNode(item, lineCounter, undefined, out);
      items.push(child);
      arr.push(child.value);
    }
    return out;
  }

  if (yaml.isScalar(node)) {
    return { value: node.value, key, parent, line, column };
  }

  return { value: null, key, parent, line, column };
}

function parseYamlWithPositions(content: string): StructuredNode | null {
  try {
    const lineCounter = new yaml.LineCounter();
    const doc = yaml.parseDocument(content, { lineCounter });
    if (doc.errors.length > 0 || !doc.contents) return null;
    return buildYamlNode(doc.contents, lineCounter);
  } catch {
    return null;
  }
}

export function parseStructuredDocument(
  content: string,
  filePath: string,
  format: StructuredMatcherSpec['format'] = 'auto'
): StructuredNode | null {
  const fmt = format === 'auto'
    ? (/\.(?:ya?ml)$/i.test(filePath) ? 'yaml' : 'jsonc')
    : format;
  if (fmt === 'yaml') return parseYamlWithPositions(content);
  return parseJsoncWithPositions(content);
}

type PathStep =
  | { type: 'prop'; keys: string[] }
  | { type: 'wildcard' }
  | { type: 'descendant'; keys?: string[] };

function parseJsonPath(expr: string): PathStep[] {
  const steps: PathStep[] = [];
  let i = 0;
  if (expr[i] === '$') i++;
  while (i < expr.length) {
    if (expr[i] === '.' && expr[i + 1] === '.') {
      i += 2;
      if (expr[i] === '[') {
        i++;
        const end = expr.indexOf(']', i);
        if (end === -1) break;
        const inner = expr.slice(i, end).trim();
        i = end + 1;
        const keys = inner.split(',').map(k => k.trim().replace(/^['"]|['"]$/g, ''));
        steps.push({ type: 'descendant', keys });
        continue;
      }
      const start = i;
      while (i < expr.length && expr[i] !== '.' && expr[i] !== '[') i++;
      const key = expr.slice(start, i);
      steps.push({ type: 'descendant', keys: key ? [key] : undefined });
    } else if (expr[i] === '.') {
      i++;
      if (expr[i] === '*') {
        i++;
        steps.push({ type: 'wildcard' });
      } else {
        const start = i;
        while (i < expr.length && expr[i] !== '.' && expr[i] !== '[') i++;
        const key = expr.slice(start, i);
        if (key) steps.push({ type: 'prop', keys: [key] });
      }
    } else if (expr[i] === '[') {
      i++;
      const end = expr.indexOf(']', i);
      if (end === -1) break;
      const inner = expr.slice(i, end).trim();
      i = end + 1;
      if (inner === '*') {
        steps.push({ type: 'wildcard' });
      } else {
        const keys = inner.split(',').map(k => k.trim().replace(/^['"]|['"]$/g, ''));
        steps.push({ type: 'prop', keys });
      }
    } else {
      i++;
    }
  }
  return steps;
}

export function selectJsonPath(root: StructuredNode, expr: string): StructuredNode[] {
  const steps = parseJsonPath(expr);
  let current: StructuredNode[] = [root];

  for (const step of steps) {
    const next: StructuredNode[] = [];
    for (const node of current) {
      if (step.type === 'prop') {
        if (node.children) {
          for (const k of step.keys) {
            const child = node.children.get(k);
            if (child) next.push(child);
          }
        }
      } else if (step.type === 'wildcard') {
        if (node.items) next.push(...node.items);
        else if (node.children) next.push(...node.children.values());
      } else if (step.type === 'descendant') {
        const visit = (n: StructuredNode, depth: number) => {
          if (depth > 32) return;
          if (n.children) {
            for (const [k, child] of n.children.entries()) {
              if (!step.keys || step.keys.includes(k)) next.push(child);
              visit(child, depth + 1);
            }
          } else if (n.items) {
            for (const item of n.items) visit(item, depth + 1);
          }
        };
        visit(node, 0);
      }
    }
    current = next;
  }
  return current;
}

function evalPredicate(
  node: StructuredNode,
  pred: StructuredPredicate,
  ruleLookup?: (ruleId: string) => Rule | undefined
): boolean {
  const targets = pred.path ? selectJsonPath(node, pred.path) : [node];

  if (pred.exists) return targets.length > 0;
  if (pred.not_exists) return targets.length === 0;

  if (pred.sibling_not_exists) {
    return !node.parent?.children?.has(pred.sibling_not_exists);
  }

  if (targets.length === 0) return false;

  return targets.some(t => {
    const valStr = typeof t.value === 'string'
      ? t.value
      : (t.value === null || t.value === undefined ? '' : JSON.stringify(t.value));

    if (pred.value_matches !== undefined) {
      const re = createRegex(pred.value_matches, pred.value_matches_flags ?? '');
      if (!re.test(valStr)) return false;
    }
    if (pred.value_not_matches !== undefined) {
      const re = createRegex(pred.value_not_matches, pred.value_matches_flags ?? '');
      if (re.test(valStr)) return false;
    }
    if (pred.key_matches !== undefined) {
      const re = createRegex(pred.key_matches, '');
      if (!t.key || !re.test(t.key)) return false;
    }
    if (pred.rule_ref !== undefined && ruleLookup) {
      const refRule = ruleLookup(pred.rule_ref);
      if (!refRule) return false;
      const conds = refRule.detection.conditions ?? [];
      const logic = refRule.detection.logic ?? 'OR';
      const evalCond = (c: { pattern: string; flags?: string; negate?: boolean }) => {
        const m = createRegex(c.pattern, c.flags ?? '').test(valStr);
        return c.negate ? !m : m;
      };
      const hit = logic === 'OR' ? conds.some(evalCond) : conds.every(evalCond);
      if (!hit) return false;
    }
    return true;
  });
}

export function matchStructuredRule(
  rule: Rule,
  content: string,
  filePath: string,
  precomputedLines?: string[],
  ruleLookup?: (ruleId: string) => Rule | undefined
): Array<MatchSpan & { severityOverride?: Rule['severity'] }> {
  const det = rule.detection as unknown as StructuredMatcherSpec & { report?: 'all' | 'first' };
  const root = parseStructuredDocument(content, filePath, det.format ?? 'auto');
  if (!root) return [];

  if (det.when) {
    const whenNodes = selectJsonPath(root, det.when.select);
    if (whenNodes.length === 0) return [];
    if (det.when.where && det.when.where.length > 0) {
      const ok = whenNodes.some(n => det.when!.where!.every(p => evalPredicate(n, p, ruleLookup)));
      if (!ok) return [];
    }
  }

  const lines = precomputedLines ?? content.split(/\r?\n/);
  const selected = selectJsonPath(root, det.select);
  const results: Array<MatchSpan & { severityOverride?: Rule['severity'] }> = [];

  for (const node of selected) {
    const where = det.where ?? [];
    const matchedWhere = where.length === 0 || where.every(p => evalPredicate(node, p, ruleLookup));
    if (matchedWhere) {
      results.push({
        line: node.line,
        column: node.column,
        lineText: lines[node.line - 1] ?? ''
      });
    } else if (det.severity_override_if_no_where) {
      results.push({
        line: node.line,
        column: node.column,
        lineText: lines[node.line - 1] ?? '',
        severityOverride: det.severity_override_if_no_where
      });
    }
    if (det.report === 'first' && results.length > 0) break;
  }

  return results;
}
