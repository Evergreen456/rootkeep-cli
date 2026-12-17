# GitHub Action inputs

| Input | `check` | `extend` | Default |
|---|---|---|---|
| `config`, `contract`, `rpc-url` | yes | yes | |
| `warn-days` | yes | | config value, else 30 |
| `fail-on` (`warn`, `expired`, `never`) | yes | | `warn` |
| `to-days` | | yes | config value, else 180 |
| `max-fee` | | yes | `100000` |
| `dry-run` | | yes | `true` |
| `cli-ref` | yes | yes | `main` |
| `cli-version` (npm release, none published yet) | yes | yes | |

`check` outputs `exit-code` (0, 1 or 2) and `report-path` (the JSON report file). `extend` reads the signing key from the `ROOTKEEP_SECRET` environment variable.
