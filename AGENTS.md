# Kairos development rules

## Permanent privacy rule

Treat every Kairos contribution as public, including every intermediate commit. Apply this rule regardless of repository visibility.

- Use only invented, independent examples and synthetic fixtures. Never reuse, paraphrase, anonymize or adapt anyone's personal examples, conversations, screenshots, task data, schedules or device configurations. Use requirements and public API contracts to design the implementation.
- Keep personal information, private repositories, machine-specific paths, local network details, credentials, raw logs, model files and user data out of source, tests, documentation, screenshots, packages, commit messages, issue reports and release notes. Use generic placeholders and standard loopback addresses for local API examples.
- Keep local configuration and real test data outside Git. Check generated assets and dependency lockfiles for private references. Use the project's public identity and a privacy-preserving commit email.
- Review every outgoing commit, its metadata and any release artifacts before pushing or publishing. If a detail might identify a person or reveal a private example, replace it with an independent synthetic case before sharing. Stop publication if a privacy issue remains.

## Development

Use the smallest relevant checks and record actual results. Keep the scheduler deterministic and the advisor optional. Require explicit user confirmation before changing tasks. Pause for review at each milestone.
