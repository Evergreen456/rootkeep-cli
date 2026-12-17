# Security policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub Security Advisories on this repository
("Security" tab, "Report a vulnerability"). Do not open public issues for security problems. We aim to
acknowledge reports within 5 business days.

## Handling keys

- `rootkeep extend` needs a funded signing key. Use a dedicated, low-balance key that is used for nothing else.
- The key is read only from an environment variable you name with `--source-secret-env`. It is never accepted as a
  command-line value, never written to disk and redacted from error output.
- Always cap spend with `--max-fee` and start with `--dry-run`.
- Never commit `.env` files or secrets. Use testnet while evaluating.
