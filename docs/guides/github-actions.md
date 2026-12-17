# Guide: GitHub Actions

[rootkeep-actions](https://github.com/Evergreen456/rootkeep-actions) runs the CLI on a schedule.

1. Commit an `rootkeep.yaml` to your repository (see [Configuration](../reference/configuration.md)).
2. Add `.github/workflows/rootkeep.yml`:

```yaml
name: Rootkeep
on:
  schedule: [{ cron: "0 6 * * *" }]
  workflow_dispatch: {}
permissions: { contents: read }
jobs:
  ttl:
    runs-on: ubuntu-latest
    env:
      STELLAR_RPC_URL: https://soroban-testnet.stellar.org
    steps:
      - uses: actions/checkout@v4
      - uses: Evergreen456/rootkeep-actions/check@main
        with: { config: rootkeep.yaml, fail-on: expired }
      - uses: Evergreen456/rootkeep-actions/extend@main
        if: ${{ vars.ROOTKEEP_AUTO_EXTEND == 'true' }}
        with: { config: rootkeep.yaml, max-fee: "50000000", dry-run: "true" }
        env:
          ROOTKEEP_SECRET: ${{ secrets.ROOTKEEP_SECRET }}
```

3. Replace `@main` with a commit SHA and set `cli-ref` to a CLI commit SHA, so the code that runs next to your key is fixed.
4. For extensions, add the secret `ROOTKEEP_SECRET` (a dedicated low-balance key) and the variable `ROOTKEEP_AUTO_EXTEND=true`.
5. Read the dry-run output, then set `dry-run: "false"`.

A failing `check` step fails the job, which triggers GitHub's usual failure notifications. With `fail-on: expired`, warnings stay green and only expired or missing entries fail the job.
