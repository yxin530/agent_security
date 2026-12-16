import { Rule } from '../engine/loader';
import { compileConditions, CompiledRuleConditions, matchRule, MatchSpan } from './regex';
import { matchWindowRule } from './window';
import { matchStructuredRule } from './structured';
import { matchPresenceRule } from './presence';
import { matchUnicodeRule } from './unicode';
import { normalizePathPosix } from '../core/findings';

export interface UnifiedMatchSpan extends MatchSpan {
  severityOverride?: Rule['severity'];
  detailMessage?: string;
}

export function matchGlobPattern(relativePath: string, pattern: string): boolean {
  const normalized = normalizePathPosix(relativePath);
  const expanded = pattern.startsWith('{') && pattern.endsWith('}')
    ? pattern.slice(1, -1).split(',')
    : [pattern];
  return expanded.some(p => {
    const parts = p.trim().split('/');
    let expression = '';
    for (const part of parts) {
      if (part === '**') {
        expression += '(?:.*/)?';
      } else {
        if (expression && !expression.endsWith('/)?') && !expression.endsWith('/')) expression += '/';
        expression += part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*');
      }
    }
    return new RegExp(`^${expression}$`).test(normalized);
  });
}

export function ruleAppliesToFile(rule: Rule, relativePath: string): boolean {
  const det = rule.detection;
  if (det.exclude_patterns && det.exclude_patterns.some(p => matchGlobPattern(relativePath, p))) {
    return false;
  }
  if (det.file_patterns && det.file_patterns.length > 0) {
    return det.file_patterns.some(p => matchGlobPattern(relativePath, p));
  }
  return rule.scope === 'language-agnostic';
}

export function matchAnyRule(
  rule: Rule,
  content: string,
  fileInfo: { fullPath: string; relativePath: string },
  options: {
    compiled?: CompiledRuleConditions;
    lines?: string[];
    ruleLookup?: (ruleId: string) => Rule | undefined;
  } = {}
): UnifiedMatchSpan[] {
  const kind = rule.detection.kind ?? 'regex';
  switch (kind) {
    case 'window':
      return matchWindowRule(rule, content, options.lines);
    case 'structured':
      return matchStructuredRule(rule, content, fileInfo.relativePath, options.lines, options.ruleLookup);
    case 'presence':
      return matchPresenceRule(rule, content, fileInfo.fullPath, options.lines);
    case 'unicode':
      return matchUnicodeRule(rule, content, fileInfo.relativePath, options.lines);
    case 'regex':
    default: {
      const compiled = options.compiled ?? compileConditions(rule);
      return matchRule(rule, content, compiled, options.lines);
    }
  }
}

export { compileConditions };
