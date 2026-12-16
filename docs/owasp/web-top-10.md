# OWASP Web Top 10 mappings

These are plain-language category notes for mappings used by appsec rules (`OWASP Top 10:2025`). Transitional `owasp_2021` mappings are retained for one release and will be removed in v0.11.

- `A01:2025` Broken Access Control: missing or flawed enforcement of user permissions, now including Server-Side Request Forgery (SSRF, formerly `A10:2021`).
- `A02:2025` Security Misconfiguration: insecure or overly permissive configuration, including CORS and missing security controls (moved from `A05:2021`).
- `A03:2025` Software Supply Chain Failures: compromised or unverified dependencies, build steps, or third-party components (expanded from `A06:2021`).
- `A04:2025` Cryptographic Failures: weak cryptography or missing encryption (moved from `A02:2021`).
- `A05:2025` Injection: untrusted input changes an interpreter operation, including SQL, NoSQL, command, and XSS injection (moved from `A03:2021`).
- `A06:2025` Insecure Design: missing security controls in application design, such as rate-limiting or abuse protections (moved from `A04:2021`).
- `A07:2025` Authentication Failures: exposed or mishandled authentication material (`A07:2021`).
- `A08:2025` Software or Data Integrity Failures: untrusted updates, data, or build inputs undermine integrity (`A08:2021`).
- `A09:2025` Security Logging and Alerting Failures: insufficiently safe or useful security logging and breach alerting (`A09:2021`).
- `A10:2025` Mishandling of Exceptional Conditions: failing open or omitting error handling on critical paths (new in 2025).

Source: [OWASP Top 10:2025](https://owasp.org/Top10/).
