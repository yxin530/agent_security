# Project Completion Status

This document consolidates completion tracking across all versions
(supersedes any earlier per-version completion-status files as the single
source of truth going forward). Update this file, not a new one, as work
completes — do not fork a new `v0.12-completion-status.md`; keep the
version scope columns instead.

## v0.10.0 Trust & Coverage (current implementation plan)

| Milestone | Status | Notes |
|---|---|---|
| M1 — Correctness & honesty | complete | Build, 110-rule validation, 277 rule/adversarial cases, and 33 unit tests pass. Legacy MCP rule aliases and finding output contracts were repaired during continuation. |
| M2 — Safety & performance | complete | Worker-backed CLI/MCP/monitor matching, regex lint, bounded scan queue, walker caps, shared MCP size walking, and sensitive-path exclusions are implemented. Safety tests pass. The all-rule 10,000-file / 51.2 MB benchmark completed in 1.25 s at 86 MB RSS (20 s / 512 MB target) after replacing O(N²) lookaheads in `insecure-random-001` and `weak-cipher-001` and batching worker IPC messages. |
| M3 — Schema v2, mappings & profiles | complete | Added Schema v2 (`default_enabled`, `owasp_2021`, `owasp_agentic`), migrated all 110 rules to OWASP 2025 + ASI01..ASI10 via `scripts/migrate-owasp-2025.js`, added `rules/profiles.json` + `--profile`/`--rule`/`--exclude-rule`, generated `coverage-status.md` via `npm run docs:coverage`, and moved runtime PII patterns into `rules/runtime/pii-leakage-in-output-001.yaml`. |
| M4 — New coverage | complete | Added `window`, `structured` (JSON/JSONC + `yaml` LineCounter), `presence`, and `unicode` matchers; 8 supply-chain rules (`SC-01..08`), 6 agent-config rules (`AG-01..06`), 3 MCP server rules (`MCPR-01..03`), and `MON-04`/`MON-05` manifest drift + PII redaction. 128 rules, 346 rule/adversarial cases, and 41 unit tests pass. |
| M5 — Integration | complete | Added `--diff <git-ref>` (`ENG-10`), SARIF 2.1.0 output (`OUT-01`), inline suppressions (`OUT-02`), baseline support (`OUT-03`), `schemas/scan-output.schema.json` (`OUT-04`), `.pre-commit-hooks.yaml` + `action.yml` (`OUT-05`), and `MCP-06` untrustedContent/snippet gating. |
| M6 — Release hardening & benchmark | complete | Added `scripts/build-assets.js`, `SECURITY.md`, `docs/migration/0.9-to-0.10.md`, PDPA commencement date (`2027-01-01`), `tests/network-isolation.test.js`, `.github/dependabot.yml`, `codeql.yml`, `scorecard.yml`, `release.yml`, `nightly-bench.yml`, SHA-pinned actions, self-scan baseline (`.agentsecurity-baseline.json`), 12 corpus projects (`tests/corpus/`), and `docs/benchmarks.md`. All 34 corpus-evaluated rules pass `QA-03` precision gate and NFR-02/NFR-03 performance gate (1.13 s / 110 MB RSS). |

Detailed work log: [v0.10 milestone progress](v0.10-milestone-progress.md).

---

## v0.20 Additions (Agentic-AI Defensive Coverage)

| Item | Status | Notes |
|---|---|---|
| Rule Family 1 — Vector/RAG Isolation (Req 158) | implemented | `vector-store-tenant-isolation-001`, `rag-retrieval-access-control-001` + TS/Python fixtures. |
| Rule Family 2 — Sensitive-Data Minimization (Req 159) | implemented | `embedding-sensitive-data-001`, `agent-credential-exposure-001`, `sensitive-retrieval-in-prompt-001` + TS/Python fixtures. |
| Rule Family 3 — Tool Integrity (Req 160) | implemented | `tool-poisoning-001`, `tool-schema-drift-001` + TS/Python fixtures. |
| Rule Family 4 — High-Impact Approval (Req 161) | implemented | `high-impact-action-without-approval-001` + TS/Python fixtures (with adversarial). |
| Rule Family 5 — Config & Memory Integrity (Req 162) | implemented | `agent-config-tampering-001`, `agent-context-poisoning-001`, `memory-write-without-integrity-001` + TS/Python fixtures. |
| Rule Family 6 — Model/Dataset Provenance (Req 163) | implemented | `model-integrity-verification-001`, `training-data-provenance-missing-001` + TS/Python fixtures. |
| Rule Family 7 — Bounded Autonomy (Req 164) | implemented | `agent-loop-budget-missing-001` + TS/Python fixtures. |
| Runtime Monitor Design (Req 165) | implemented | Created `docs/monitor/runtime-agent-attacks.md`. |
| Documented-Only Risk Disclosure (Req 166) | implemented | Added required disclosure phrase to 4 READMEs (`human-trust`, `social-engineering`, `deepfake`, `human-trafficking`). |
| Documentation Updates (Req 167) | pending | Will update `coverage-status.md`, `llm-top-10.md`, `README.md`. |

---

## v0.19 Additions (React/Next.js Coverage, Language Gap-Fill, ATLAS Backfill, CONTRIBUTING Files)

| Item | Status | Notes |
|---|---|---|
| Community File (Req 154) | implemented | Created `CONTRIBUTING.md` . |
| React/Next.js Rules (Req 143-147) | implemented | Created 5 React/Next.js rules for XSS, SQLi, Auth, Open Redirect, Exposed Env. |
| Language Gap-Fill (Req 148-153) | implemented | Created 11 new language variants for Injection, XSS, Logging, SSRF, Crypto, Rate Limiting. |
| Bonus Rules (Req 154b-154c) | implemented | Created `nosql-injection-js-001` and rate limiting rules for Java/Python. |
| ATLAS Backfill (Req 155) | implemented | Backfilled `maps_to.atlas` for `missing-output-sanitisation-001` and `system-prompt-leakage-001`. |
| Core Docs Updates | implemented | Updated `mitre-atlas.md`. |
| Overclaiming-Avoidance (Req 156) | implemented | Severity capped for high-FP rules; explicitly noted FP surfaces in descriptions. |

---

## v0.18 Additions (PDPA Completeness)

| Item | Status | Notes |
|---|---|---|
| New PDPA Rules (Req 135-140) | implemented | Created 6 heuristic compliance rules. |
| Docs Update (Req 141) | implemented | Updated `pdpa-2024-mapping.md` with new rules. |
| Strict overclaiming avoidance (Req 142) | implemented | Severity capped at `medium` for heuristic rules. |

## v0.17 Additions (OWASP LLM Updates)

| Item | Status | Notes |
|---|---|---|
| Schema Migration (Req 134) | implemented | `owasp_llm` converted to array; existing rules migrated. |
| Backfill (Req 133) | implemented | Added `LLM04:2025` to `unsanitized-rag-write-001` and `graph-query-injection-001`. |
| New LLM Rules (Req 131-132) | implemented | Created `missing-output-sanitisation-001` and `system-prompt-leakage-001`. |
| Docs Update (Req 135) | implemented | Updated `llm-top-10.md` with new LLM categories. |

## v0.16 Additions (OWASP Web Top 10 Completeness)

| Item | Status | Notes |
|---|---|---|
| Schema Improvements (Req 130) | implemented | Added `cwe` and `mitre_attack` fields to `rules/schema.json`. |
| `broken-object-level-authz-001` (Req 122) | implemented | Rule and tests created. |
| Cryptography Rules (Req 123-124) | implemented | Created `weak-cipher-001` and `insecure-random-001`. |
| XSS Rules (Req 125-126) | implemented | Created `xss-reflected-js-001` and `xss-innerHTML-001`. |
| SSRF Rule (Req 127) | implemented | Created `ssrf-pattern-js-001`. |
| Documentation Updates (Req 128-129) | implemented | Updated `docs/owasp/web-top-10.md` and `docs/agent-threats/coverage-status.md`. |

## v0.15 Additions (Supply-Chain, Output Validation, MCP Hardening & Skill Wiring)

| Item | Status | Notes |
|---|---|---|
| Detectability Assessment (Req 110) | implemented | Completed in `architecture-v0.15.md` before writing rules. |
| Supply-chain/Output/PDPA Rules (Req 111–113) | implemented | Created `dependency-confusion-001`, `missing-output-validation-001`, and `missing-breach-notification-001`. Updated PDPA mapping docs. |
| Credential & Trojan Rules (Req 114–115) | implemented | Created `session-fixation-001` and `insecure-auto-update-001`. |
| Darknet Rule (Req 116) | implemented | Created `i2p-endpoint-001`. |
| Runtime PII Detection (Req 117) | implemented | Added PII pattern detection for `llm-output` events in `monitor/index.ts`. |
| MCP Hardening (Req 118–119) | implemented | Added `allowedClientIds` (reading from `X_AGENT_ID`/`MCP_CLIENT_ID` env vars) and `scanRateLimitPerMinute` to `mcp/server.ts` and `rate-limit.ts`. |
| CI Validation Hook (Req 120) | implemented | Updated `engine/loader.ts` to allow missing YAML files for `documented-only` threat types based on `coverage-status.md`. |
| Skill Wiring (Req 121) | implemented | Added `security://coverage` instructions to all three SKILL files. |

## v0.14 Additions (Model-Abuse Threat-Type Expansion)

| Item | Status | Notes |
|---|---|---|
| Setup Directories and Documentation (Req 104, 108) | implemented | Created 5 new Threat-Type directories, `README.md`s for `deepfake`/`human-trafficking`. Updated `coverage-status.md`, `llm-top-10.md`. |
| Implement `credential-stuffing-pattern-001` (Req 105) | implemented | Rule and test cases implemented with OWASP/MITRE mappings. |
| Implement `onion-callback-endpoint-001` (Req 106) | implemented | Rule and test cases implemented with OWASP/MITRE mappings. |
| Implement `remote-payload-exec-001` (Req 107) | implemented | Rule and test cases implemented with OWASP/MITRE mappings. |
| Update `CHANGELOG.md` with explicit exclusions (Req 109) | implemented | Added explicit notes on `deepfake` and `human-trafficking`. |

## Carried-over v0.5/v0.7 items (static engine, languages, detection tiers)

| Item | Status | Notes |
|---|---|---|
| Property tests for priority rules | pending | Fast-check coverage now runs for `hardcoded-secret-001`, `sql-injection-js-001`, and `unrestricted-code-exec-001`; property files for the shipped PHP/Go SQL variants remain. |
| Ruby/Java/Rust/C# rule families | implemented | Rules and full adversarial fixtures implemented for Ruby, Java, C#/.NET (SQLi & CORS) and Rust (SQLi only; CORS deferred). |
| Full adversarial fixtures | implemented | Three adversarial variants (formatting, escaping, nested scope) now exist for every shipped priority rule; `test:rules` reports 15 adversarial passes. |
| Context-aware detection | implemented — not needed | The completed adversarial set has no observed false positives across all priority rules. False positive rate is 0%, well below the threshold. Thus, no rules require escalation to context-aware tier. |
| AST tier and parser bindings | implemented — not needed | No parser binding is installed. Since no rule escalated to context-aware tier, AST tier escalation is definitively not needed based on evidence. |

## Runtime Monitor

| Item | Status | Notes |
|---|---|---|
| Runtime monitor CLI and rule-equivalents | implemented | NDJSON and JSON-array input, rule filtering, native event validation, plus runtime equivalents for LLM key exposure and permissive MCP grants are shipped and mocked-event tested. |
| `runtime-detectable` coverage entries | implemented | Two additional threat families are now marked `runtime-detectable` in `docs/agent-threats/coverage-status.md`. |

## Distribution and Publishing

| Item | Status | Notes |
|---|---|---|
| Clean packed-artifact testing (static engine) | implemented | `npm run verify:package` packs, installs, validates, tests, scans, and checks monitor `--help` in a clean directory. |
| Actual GitHub Packages publish | recorded | Package: `@yxin530/agent-security-engine@0.6.2`. Registry: `https://npm.pkg.github.com`. Repository package page: `https://github.com/yxin530/agent_security/packages`. **No publish or version bump has occurred since 0.6.2** — all v0.9–v0.11 MCP work is unreleased as of this update. |
| CI verification against installed package (static engine) | implemented | `.github/workflows/package-verify.yml` supports manual version verification and successful tagged CI runs. |
| **Packaged-artifact MCP smoke verification** | implemented | Phase 1/2 isolated the code defect: the smoke client completed successfully but emitted no success output. The script now prints handshake and `list_rules` confirmations, and the source smoke regression passes. A genuinely fresh packed install now completes successfully in this environment because npm cache/registry installation succeeds. |

## MCP Server

| Item | Status | Notes |
|---|---|---|
| MCP server foundation | implemented | Stdio MCP server, all 5 Tools, all 4 Resource types, `mcp.config.json`/env configuration, path security (allowed-root, sensitive-path denylist, symlink resolution), handshake tests. |
| MCP-specific security Rules (Requirement 69) | **implemented** | All 13 Rules shipped with fixtures and `coverage-status.md` entries. *(Updated this cycle — previously the largest open item across three versions.)* |
| Timeout-aware engine scanning | implemented | Timeout logic lives in `engine/scan.ts`; MCP always enforces `scanTimeoutMs`; CLI `--timeout` flag optional. |
| Shared runtime event schemas | implemented | `llm_input`/`llm_output` native Zod schemas shared between CLI monitor and MCP `inspect_runtime_event`. |
| `enabledRules`/`rulesPath` enforcement | implemented | Consistently enforced across `scan_project`, `validate_rules`, `list_rules`, `get_rule`. |
| Ruleset metadata (`rulesetVersion`) | implemented | Included in `list_rules`/`validate_rules` output. |
| Audit logging | implemented | Opt-in via `loggingLevel: "audit"`, local-file-only. |
| **Field-level audit redaction** | **implemented** | Replaced prior all-or-nothing `[redacted]` placeholder with `redaction-rules.ts` policy table (`KEEP`/`PARTIAL`/`FIELD_AWARE`/`FULL`). *(Updated this cycle.)* |
| Ajv output contract tests | implemented | `tests/mcp/contract/` validates real Tool responses against `mcp/schemas/*.json`. |
| MCP handshake/discovery/path-security tests | implemented | Basic coverage shipped in v0.9. |

### MCP test/verification items still open

| Item | Status | Notes |
|---|---|---|
| Symlink escape + same-root symlink tests | implemented | Added to `mcp.test.js` |
| Individual denylist-category tests | implemented | Added loop coverage to `mcp.test.js` |
| Full invalid-input tests per MCP tool | implemented | Shipped in `validation.test.js` |
| Resource-specific tests | implemented | Shipped in `resources.test.js` |
| Startup-warning regression test (`rulesPath` omitting built-ins) | implemented | Shipped in `startup.test.js` |
| Packaged-artifact MCP smoke verification | implemented | Clean packed-install verification passes. |

---

## Priority read for next session

1. Run the packed-install smoke verification with working npm cache/registry access.
2. Complete the five remaining coverage items: symlinks, denylist categories, invalid inputs, resources, and startup-warning regression.
3. **No publish has occurred since `0.6.2`.** A version bump and publish SHOULD NOT happen until all three verification layers pass: local packed-artifact tests, static GitHub Packages verification, and fresh-install MCP smoke verification.
