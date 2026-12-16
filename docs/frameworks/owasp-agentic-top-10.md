# OWASP Top 10 for Agentic Applications (2026)

These entries are reference mappings for `maps_to.owasp_agentic` (`ASI01`–`ASI10`). They are review signals, not compliance certifications.

| ID | Risk | Static/Runtime Coverage |
|---|---|---|
| `ASI01` | Agent Goal Hijack | `unescaped-prompt-concat-001`, `indirect-prompt-injection-001`, `indirect-tool-injection-001`, `system-prompt-injection-001`, `tool-description-prompt-injection-001`, `tool-output-injection-001`, `unsafe-server-instructions-001`, `system-prompt-leakage-001` |
| `ASI02` | Tool Misuse and Exploitation | `unvalidated-tool-args-001`, `excessive-tool-permissions-001`, `missing-destructive-action-confirmation-001`, `missing-tool-arg-validation-001`, `missing-tool-rate-limiting-001`, `tool-ssrf-001`, `unbounded-tool-output-001`, `unrestricted-filesystem-access-001`, `unrestricted-shell-exec-001`, `permissive-mcp-grant-001`, `missing-output-validation-001`, `missing-output-sanitisation-001` |
| `ASI03` | Identity and Privilege Abuse | `hardcoded-llm-key-001`, `agent-credential-exposure-001`, `missing-tool-auth-001`, `missing-audit-logging-001`, `sensitive-data-in-resources-001`, `sensitive-retrieval-in-prompt-001`, `rag-retrieval-access-control-001`, `vector-store-tenant-isolation-001`, `credential-stuffing-pattern-001`, `session-fixation-001` |
| `ASI04` | Agentic Supply Chain Vulnerabilities | `dependency-confusion-001`, `tool-poisoning-001`, `tool-schema-drift-001`, `unverified-fine-tune-source-001`, `model-integrity-verification-001`, `training-data-provenance-missing-001`, `insecure-auto-update-001`, `agent-config-tampering-001` |
| `ASI05` | Unexpected Code Execution (RCE) | `unrestricted-code-exec-001`, `unvalidated-agent-write-001`, `remote-payload-exec-001`, `onion-callback-endpoint-001`, `i2p-endpoint-001` |
| `ASI06` | Memory & Context Poisoning | `agent-context-poisoning-001`, `memory-write-without-integrity-001`, `unsanitized-rag-write-001`, `graph-query-injection-001`, `embedding-sensitive-data-001` |
| `ASI07` | Insecure Inter-Agent Communication | `documented-only` (inter-agent cryptographic authentication/encryption requires architecture review) |
| `ASI08` | Cascading Failures | `missing-llm-error-handling-001`, `no-llm-rate-limit-001`, `unthrottled-model-output-001` |
| `ASI09` | Human-Agent Trust Exploitation | `high-impact-action-without-approval-001` |
| `ASI10` | Rogue Agents | `agent-loop-budget-missing-001` |
