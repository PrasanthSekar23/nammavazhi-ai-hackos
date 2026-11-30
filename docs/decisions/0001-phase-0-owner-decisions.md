# 0001 — Phase 0 owner decisions

- **Status:** Accepted
- **Date:** 2026-11-21
- **Decided by:** Product owner, at the Phase 0 review

## Context

Phase 0 produced a read-only technical assessment. The owner conditionally approved Phase 1a (scaffold only) and set the conditions below. They apply to every later phase unless the owner changes them.

## Decisions

1. **Isolation.** All work stays inside this repository. No access to other projects, global configuration, or other projects' secrets.
2. **Configuration names.** Only `NAMMAVAZHI_*` variables are used. The app never falls back to provider keys inherited from the machine's global environment. Mock mode needs no credentials; only real-provider operations may reject missing credentials.
3. **No spending without approval.** No API keys, provider activation, paid calls or cloud resources until the owner approves a budget. Sarvam and Anthropic budgets are not yet approved.
4. **Model-independent reasoning.** The teach-back engine depends on a `ReasoningModel` interface, not a specific model. No default model is selected. Haiku and Sonnet will be benchmarked in a separately approved phase.
5. **Contradictory answers.**
   - Ambiguous or unresolved statements → `UNCLEAR`.
   - Clearly asserted incorrect facts → `MISUNDERSTOOD`.
   - A self-correction is **not** automatically a misunderstanding. If the user corrects themselves to a clear, correct final position, judge that final position.
6. **Structured output is a format safeguard.** A schema-valid response proves only its shape, never its factual correctness. Evidence validation (every cited evidence id must exist in the supplied reviewed facts) and conservative classification remain mandatory.
7. **Session deletion has limits.** Clearing local session state does not remove data already sent to external providers (speech or model APIs). This is documented for a future privacy review (see `docs/privacy-review.md`) and must never be claimed otherwise.
8. **Git stays local.** Git is initialised locally. The author identity is reviewed with the owner before any commit. No GitHub repository, remote, push, deployment or publishing without permission.
9. **Phase 1a uses mocks only.** Only mock services and deterministic fixtures. The design keeps real providers pluggable later.
10. **Hygiene.** Pinned dependency versions, `.gitignore`, `.gitattributes`, `.env.example` and `CLAUDE.md`.

## Consequences

- The teach-back engine (Phase 2) must implement decisions 5 and 6, with tests for self-correction, unresolved contradiction and confident wrong assertions.
- Any session-deletion UI must state that provider-side data is outside its reach.
- Real provider adapters must accept credentials explicitly from `NAMMAVAZHI_*` configuration. They must never rely on an SDK reading a global environment variable on its own.
