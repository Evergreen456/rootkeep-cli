# Security

Report vulnerabilities privately through GitHub Security Advisories ("Security" tab, "Report a vulnerability"). The full policy is in [SECURITY.md](https://github.com/Evergreen456/rootkeep-cli/blob/main/SECURITY.md).

- `extend` needs a funded key: use a dedicated, low-balance one.
- The key is read only from an environment variable and redacted from error output.
- Start with `--dry-run` and cap spend with `--max-fee`.
