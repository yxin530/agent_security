# Agent Security Engine

Deterministic, offline security scanner (static rules, runtime monitor, and stdio MCP server) for Malaysian developers building SaaS, web apps, and AI-agent integrations.

- **YAML rules** are the detection source of truth (`rules/`).
- **Zero network or LLM calls** in any detection path.
- **Skills** (`skills/`) help AI coding agents run the engine and explain emitted findings.

## Limitations

- **No inter-procedural data-flow analysis:** Detection uses regex, context-window, structured JSON/YAML, file-presence, and Unicode code-point matchers. Variables reassigned across functions or files are not tracked.
- **Heuristic rules are opt-in:** Compliance and "missing X" heuristics (including PDPA checks) are disabled in the `default` profile and require `--profile pdpa`, `--profile agent`, or `--profile strict`.
- **No MCP authentication on stdio:** The stdio trust boundary is the process launcher. `expectedClientIds` is a configuration sanity check only, not authentication.
- **Not legal advice:** PDPA and OWASP mappings are engineering review signals, not legal conclusions.

## Install and run

```bash
# Public npm (once published to npmjs.com)
npx @yxin530/agent-security-engine --target <path>
```

If installing from **GitHub Packages** (`npm.pkg.github.com`), configure `@yxin530:registry=https://npm.pkg.github.com` in `.npmrc` with a `read:packages` token.

For CI, SARIF code scanning (`--format sarif`), diff-only PR scans (`--diff origin/main`), suppressions, baselines, or pre-commit hooks:
- **GitHub Action:** use `uses: yxin530/agent_security@v0.21.1` (see [action.yml](action.yml)) and upload SARIF with `github/codeql-action/upload-sarif`.
- **Pre-commit:** add `repo: https://github.com/yxin530/agent_security` with hook `agent-security-scan` (see [.pre-commit-hooks.yaml](.pre-commit-hooks.yaml)).
- **Local development:** `npm ci --ignore-scripts && npm run build && npm run validate:rules && npm run test:rules && npm test`.

Exit codes: `0` = no findings at or above `--fail-on` (default `high`), `1` = findings present, `2` = usage, configuration, or scan error. Use `--format text|json|sarif`, `--profile default|strict|pdpa|agent|supply-chain`, `--baseline <file>`, and `--write-baseline <file>`.

## Runtime monitor & MCP server

- **Runtime monitor:** `agent-security-monitor --input <events.ndjson|-> --format json [--manifest pinned.json] [--show-redacted]` inspects `tool_call`, `llm_input`, `llm_output`, and `tools/list` events (including Malaysian IC/phone/email PII via `rules/runtime/pii-leakage-in-output-001.yaml` and MCP tool manifest drift); see [the monitor CLI guide](docs/monitor/cli.md).
- **MCP server:** `agent-security-mcp` exposes `scan_project`, `list_rules`, `get_rule`, `validate_rules`, and `inspect_runtime_event` over stdio, with worker-isolated scans, a bounded concurrency queue (`maxConcurrentScans`, `maxQueuedScans`), explicit `allowedScanRoots`, and default snippet omission (`includeSnippets: false`). See [MCP architecture](docs/mcp/architecture.md), [tools](docs/mcp/tools.md), [security model](docs/mcp/security-model.md), and [client configuration](docs/mcp/client-configuration.md).

## Rules (OWASP Top 10:2025, OWASP LLM 2025, OWASP Agentic ASI01–ASI10)

| Domain | Rules | Severity | OWASP 2025 | PDPA |
|---|---|---|---|---|
| Secrets | `secret-assignment-001`, `secret-provider-prefix-001`, `dotenv-committed-001`, `nextjs-exposed-env-001` | critical/high | A07:2025 | Section 25 |
| Injection | `sql-injection-*` (js/py/php/go/rb/java/cs/rs/nextjs), `nosql-injection-js-001`, `command-injection-*` (js/py) | high | A05:2025 | — |
| XSS | `xss-reflected-js-001`, `xss-innerHTML-001`, `xss-react-dangerouslySetInnerHTML-001`, `xss-php-001`, `xss-reflected-py-001` | high | A05:2025 | — |
| Access control & SSRF | `broken-object-level-authz-001`, `missing-nextjs-auth-001`, `nextjs-open-redirect-001`, `ssrf-pattern-*` (js/py/go) | high/medium | A01:2025 | — |
| Misconfiguration & Design | `wildcard-cors-*` (js/php/go/rb/java/cs), `missing-rate-limit-*` (js/php/go/java/py) | high/medium | A02:2025 / A06:2025 | — |
| Cryptography | `weak-cipher-001`, `weak-cipher-py-001`, `insecure-random-001`, `insecure-random-java-001` | high | A04:2025 | — |
| Logging & Data Lifecycle | `pii-pattern-001`, `pii-in-logs-*` (js/py/php/go/java/cs), `missing-breach-log-js-001`, `missing-breach-notification-001` | high/medium | A09:2025 | Section 9 / 12B |
| PDPA Heuristics (`--profile pdpa`) | `missing-consent-collection-001`, `missing-privacy-notice-001`, `unrestricted-pii-api-001`, `missing-data-ttl-001`, `missing-dsar-endpoint-001`, `pii-sent-to-third-party-001` | medium | A01/A02/A08:2025 | Sections 6–8, 11, 12A, 21 |
| Supply Chain (`--profile supply-chain`) | `npm-install-script-001`, `unpinned-dependency-001`, `missing-lockfile-001`, `gha-unpinned-action-001`, `gha-pull-request-target-001`, `gha-excessive-permissions-001`, `npm-publish-without-provenance-001`, `gha-script-injection-001` | critical/high/medium | A03:2025 | — |
| Agent Config (`--profile agent`) | `agent-hook-command-001`, `mcp-config-unpinned-server-001`, `mcp-config-inline-secret-001`, `instruction-file-hidden-unicode-001`, `instruction-file-override-phrase-001`, `mcp-config-auto-approve-001` | critical/high/medium | A01/A03/A05/A07:2025 | — |

Agent-threat rules map to OWASP Top 10:2025, OWASP LLM 2025, OWASP Agentic (`ASI01`–`ASI10`), and MITRE ATLAS:

| Category | Rules |
|---|---|
| Agent manipulation | `unvalidated-tool-args-001` |
| Agent autonomy & config | `high-impact-action-without-approval-001`, `agent-config-tampering-001` |
| Data poisoning | `unsanitized-rag-write-001`, `graph-query-injection-001`, `tool-output-injection-001`, `agent-context-poisoning-001`, `memory-write-without-integrity-001`, `rag-retrieval-access-control-001`, `vector-store-tenant-isolation-001` |
| Model abuse | `credential-stuffing-pattern-001`, `i2p-endpoint-001`, `insecure-auto-update-001`, `no-llm-rate-limit-001`, `onion-callback-endpoint-001`, `remote-payload-exec-001`, `session-fixation-001`, `unrestricted-code-exec-001`, `unthrottled-model-output-001`, `unvalidated-agent-write-001`, `pii-leakage-in-output-001` (runtime) |
| Model & MCP security | `excessive-tool-permissions-001`, `hardcoded-llm-key-001`, `missing-audit-logging-001`, `missing-destructive-action-confirmation-001`, `missing-llm-error-handling-001`, `missing-output-sanitisation-001`, `missing-output-validation-001`, `missing-tool-arg-validation-001`, `missing-tool-auth-001`, `missing-tool-rate-limiting-001`, `permissive-mcp-grant-001`, `sensitive-data-in-resources-001`, `system-prompt-leakage-001`, `tool-description-prompt-injection-001`, `tool-ssrf-001`, `unbounded-tool-output-001`, `unrestricted-filesystem-access-001`, `unrestricted-shell-exec-001`, `unsafe-server-instructions-001`, `unverified-fine-tune-source-001`, `agent-loop-budget-missing-001`, `model-integrity-verification-001`, `training-data-provenance-missing-001`, `mcp-tool-path-traversal-001`, `mcp-http-transport-without-auth-001`, `mcp-tool-command-injection-001` |
| Prompt injection | `indirect-prompt-injection-001`, `indirect-tool-injection-001`, `system-prompt-injection-001`, `unescaped-prompt-concat-001` |
| Sensitive data | `agent-credential-exposure-001`, `embedding-sensitive-data-001`, `sensitive-retrieval-in-prompt-001` |
| Supply chain | `dependency-confusion-001`, `tool-poisoning-001`, `tool-schema-drift-001` |

## Documentation & Benchmarks

- **Benchmarks:** [docs/benchmarks.md](docs/benchmarks.md) (corpus precision/recall + 10,000-file performance gate)
- **Migration guide:** [docs/migration/0.9-to-0.10.md](docs/migration/0.9-to-0.10.md)
- **Frameworks & legal:** [OWASP Web 2025](docs/owasp/web-top-10.md), [OWASP LLM 2025](docs/owasp/llm-top-10.md), [OWASP Agentic ASI01–ASI10](docs/frameworks/owasp-agentic-top-10.md), [MITRE ATLAS](docs/frameworks/mitre-atlas.md), [PDPA 2024 mapping](docs/legal/pdpa-2024-mapping.md), [Agent-threat coverage](docs/agent-threats/coverage-status.md)
- **Security policy:** [SECURITY.md](SECURITY.md)
- **Skills:** [general security audit](skills/security-audit/SKILL.md), [PDPA security audit](skills/pdpa-security-audit/SKILL.md), [security implementation](skills/security-implementation/SKILL.md)

<!-- CI Anchors: sql-injection-php-001 sql-injection-go-001 wildcard-cors-php-001 wildcard-cors-go-001 missing-rate-limit-php-001 missing-rate-limit-go-001 pii-in-logs-php-001 pii-in-logs-go-001 pii-in-logs-py-001 -->
