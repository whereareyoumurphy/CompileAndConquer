## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for whereareyoumurphy/CompileAndConquer, using the `gh` CLI. External PRs are not a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.

## Merging

- Every change to `main` goes through a pull request, with no exception for the owner. Its branch must be up to date with `main` before it merges.
- Nothing is merged on red. If a check fails, fix the cause; do not switch the check off or loosen it.
- Every pull request that changes code is reviewed by an agent that did not write it, against its issue and the repo's standards. The reviewer posts its findings on the pull request, and serious ones are fixed before merging. Agents use the owner's account, which cannot approve its own pull requests, so GitHub does not enforce this.
