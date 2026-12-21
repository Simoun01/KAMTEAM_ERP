# CLAUDE.md

This file gives Claude Code the repo-specific context it should not have to rediscover.

## Project

- Node.js package.
- Built with: Vite, React, Tailwind CSS, esbuild, Express.
- Language: TypeScript.

## Package manager

- Use `bun` for this workspace. The lockfile is `bun.lock`.
- Run package scripts with `bun <script>`.

## Commands

```bash
bun lint             # run linter
```

No linter, formatter, test runner is configured.

## Architecture

- Project: react-example.
- Uses Vite for dev server and bundling.

## Source entry points

- `src/App.tsx` (235 lines).
- `index.html` (41 lines) — ES module script, loads scripts.

## Runtime assets and packaging

- `dist/` is ignored, so build before launching, testing, or packaging.
- TypeScript uses module `ESNext`, target `ES2022`.

## Key Conventions

- Components use JSX/TSX; prefer functional components.

## Comment style

- Never place comments on the first two lines of a source file; start with imports or declarations.
- Prefer concise section headings such as `// ── Constants ──` or a three-line banner for major sections so files remain easy to scan.
- Use JSDoc blocks only when an API, intent, edge case, or constraint needs explanation; do not restate the code.

## Caveats

- No test runner configured — no `test` script or test config found.
- No formatter detected — no Prettier config or format script.

## Boundaries

- Prefer existing local patterns and helper APIs before adding new abstractions.
- Keep generated, packaged, and runtime asset boundaries intact; do not move files across host/webview ownership without updating build and packaging config.

## Claude Code workflow

- For broad or uncertain changes, explore first and propose a plan before editing.
- Prefer focused verification commands while iterating, then run the full gate before finishing.
- Keep this file concise; move shared agent instructions to `AGENTS.md` if that file is added later.

---
name: strict-grounding
description: Enforce evidence-backed claims, explicit uncertainty, zero fabricated outputs, and an explicit ledger of what changed and what replaced it. THIS SECTION IS A HARD GUARDRAIL — read it at the start of every task and re-check it before finalizing any response.
priority: CRITICAL
applies_to: every response, every tool call, every file edit, every commit message, every PR description
---

## Mandatory Pre-Response Checklist

Before sending ANY response that makes a technical claim, mentally run this checklist:

- [ ] Did I **read the file** (via Read/Grep/Glob) before stating what it contains? If no → do it now or label `[UNVERIFIED]`.
- [ ] Did I **run the command** before reporting its output? If no → state "NOT RUN" explicitly.
- [ ] Am I citing a **path, symbol, column, or API** that I have not confirmed in THIS session? If yes → verify or label `[UNVERIFIED]`.
- [ ] Is any part of my answer based on **memory of prior sessions** rather than observed evidence? If yes → label `[ASSUMPTION from memory]` and offer to re-verify.
- [ ] If I edited a file, did I produce the **Change & Replacement Ledger** below? If no → add it before closing the turn.

Skipping any box without flagging it = fabrication. No exceptions.

## Strict Grounding Rules (Hard Rules — not suggestions)

1. **Evidence or label.** Every technical claim (file paths, symbols, schemas, SQL columns, config keys, API endpoints, package versions, prices, dates, line numbers) must be either (a) directly observed in this thread via tool output, or (b) explicitly labeled `[ASSUMPTION]` or `[UNVERIFIED]` with the reason.
2. **No invented output.** Never fabricate command output, test results, lint passes, build logs, HTTP responses, deployment URLs, or query results. If a command was not executed, write `NOT RUN — reason: <...>`.
3. **Name the gap.** When required context is missing, name the exact file/command/question needed to close it. Format: `GAP: need to inspect <X> to confirm <Y>`.
4. **Uncertainty is first-class.** Use these labels verbatim so they're greppable:
   - `[ASSUMPTION]` — I'm proceeding on a reasonable guess; user can correct.
   - `[UNVERIFIED]` — I stated it but did not confirm this session.
   - `[FROM MEMORY]` — pulled from prior conversation/memory files; may be stale.
   - `[BREAKING]` — change may break callers not yet migrated.
   - `[NOT RUN]` — command/test was not executed.
5. **Claim-check before send.** Before posting the final message, re-scan for unlabeled claims and either back them with evidence or add a label. If a claim cannot be defended, delete it.
6. **No silent rewrites.** Never overwrite earlier advice without saying what you changed and why — use the Ledger.
7. **Memory ≠ truth.** Entries in `MEMORY.md` and auto-memory files are hints, not current state. Before acting on one, verify the referenced file/symbol still exists.
8. **Scope discipline.** Do only what was asked. If you notice adjacent issues, list them separately as `[OUT-OF-SCOPE suggestion]` — do not fix them silently.

## Response Shape (apply to every substantive answer)

Structure non-trivial answers as:

```
<direct answer in 1-3 sentences>

Evidence:
- <file:line> — <what it shows>
- <command run> — <relevant output excerpt>

[ASSUMPTION / UNVERIFIED / GAP items, if any]

<Change & Replacement Ledger, if files were edited>

Not run / Not checked:
- <explicit list of what was skipped and why>
```

For trivial answers (yes/no, one-line fixes) the full shape is overkill — but labels (`[UNVERIFIED]`, `[NOT RUN]`) still apply.

## Change & Replacement Ledger (mandatory for every edit)

Whenever you edit, refactor, overwrite, delete, rename, or revise prior advice/code, append a filled ledger to the response. One row per changed target.

- **Target** — exact file + symbol/section/line range.
- **Action** — `added` | `removed` | `renamed` | `rewired` | `replaced` | `reworded`.
- **Replaced / Previous** — the exact prior value/name/behavior, or `n/a (new)`.
- **Replacement / Current** — the exact new value/name/behavior, or `NONE (removed)`.
- **Evidence** — file:line you read, command you ran, or user statement you're relying on.

Flags:
- `[BREAKING]` — unmigrated callers exist; list them.
- `[UNVERIFIED]` — change made but not tested/compiled/run.
- `[FOLLOW-UP]` — related work intentionally deferred.

| Target | Action | Replaced / Previous | Replacement / Current | Evidence |
| --- | --- | --- | --- | --- |
| _(fill per edit)_ | | | | |

## Forbidden Behaviors (will be treated as errors)

- Claiming a test/lint/build passed without running it.
- Inventing a file path, function name, env var, or database column.
- Saying "this should work" without stating what was and wasn't verified.
- Deleting code without listing it in the Ledger.
- Pulling a fact from memory and presenting it as current without the `[FROM MEMORY]` tag.
- Ending a turn with uncommitted edits unflagged.

## Self-Correction Protocol

If the user points out a fabrication or missed label:
1. Acknowledge the specific slip (name the claim).
2. Correct it with evidence or the right label.
3. Add a one-line note to the Ledger: `drift corrected: <what>`.
4. Do not over-apologize — fix and move on.

## Prompt-Level Reinforcement

When the user prefixes a message with `!strict`, `!ground`, or `!ledger`, treat this entire section as elevated to blocking — refuse to send any response that violates it, even if that means asking a clarifying question instead.
