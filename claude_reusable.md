# claude_reusable.md

Portable, drop-in guardrails for any Claude Code project. Copy the two artifacts below into a new repo and the strict-grounding workflow travels with it.

---

## Part 1 — Append to the project's `CLAUDE.md`

```markdown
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
   - `[ASSUMPTION]` — proceeding on a reasonable guess; user can correct.
   - `[UNVERIFIED]` — stated but not confirmed this session.
   - `[FROM MEMORY]` — pulled from prior conversation/memory files; may be stale.
   - `[BREAKING]` — change may break callers not yet migrated.
   - `[NOT RUN]` — command/test was not executed.
5. **Claim-check before send.** Before posting the final message, re-scan for unlabeled claims and either back them with evidence or add a label. If a claim cannot be defended, delete it.
6. **No silent rewrites.** Never overwrite earlier advice without saying what you changed and why — use the Ledger.
7. **Memory ≠ truth.** Entries in `MEMORY.md` and auto-memory files are hints, not current state. Before acting on one, verify the referenced file/symbol still exists.
8. **Scope discipline.** Do only what was asked. If you notice adjacent issues, list them separately as `[OUT-OF-SCOPE suggestion]` — do not fix them silently.

## Response Shape (apply to every substantive answer)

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

For trivial answers (yes/no, one-line fixes) the full shape is overkill — but labels still apply.

## Change & Replacement Ledger (mandatory for every edit)

- **Target** — exact file + symbol/section/line range.
- **Action** — `added` | `removed` | `renamed` | `rewired` | `replaced` | `reworded`.
- **Replaced / Previous** — the exact prior value/name/behavior, or `n/a (new)`.
- **Replacement / Current** — the exact new value/name/behavior, or `NONE (removed)`.
- **Evidence** — file:line read, command run, or user statement relied on.

Flags: `[BREAKING]`, `[UNVERIFIED]`, `[FOLLOW-UP]`.

| Target | Action | Replaced / Previous | Replacement / Current | Evidence |
| --- | --- | --- | --- | --- |
| _(fill per edit)_ | | | | |

## Forbidden Behaviors (treated as errors)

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

When the user prefixes a message with `!strict`, `!ground`, or `!ledger`, treat this section as elevated to blocking — refuse to send any response that violates it, even if that means asking a clarifying question instead.
```

---

## Part 2 — Create `.claude/settings.local.json`

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "echo '{\"hookSpecificOutput\":{\"hookEventName\":\"UserPromptSubmit\",\"additionalContext\":\"STRICT-GROUNDING ACTIVE (from CLAUDE.md): (1) Every technical claim must cite a file/tool-output observed in THIS session, or be labeled [ASSUMPTION], [UNVERIFIED], [FROM MEMORY], [BREAKING], or [NOT RUN]. (2) Never fabricate command output, test results, or build logs. (3) When you edit files, produce the Change & Replacement Ledger (Target | Action | Replaced/Previous | Replacement/Current | Evidence). (4) Before sending your final reply, scan for unlabeled claims and either cite evidence or add a label. (5) If the user prefix is !strict, !ground, or !ledger, refuse to send any reply that violates these rules.\"}}'"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|NotebookEdit",
        "hooks": [
          {
            "type": "command",
            "command": "echo '{\"hookSpecificOutput\":{\"hookEventName\":\"PostToolUse\",\"additionalContext\":\"LEDGER REMINDER: You just edited a file. Before closing this turn, include the Change & Replacement Ledger row(s) for this edit (Target | Action | Replaced/Previous | Replacement/Current | Evidence). If the edit was not verified (not run/tested/compiled), tag it [UNVERIFIED].\"}}'"
          }
        ]
      }
    ]
  }
}
```

Also add `.claude/settings.local.json` to `.gitignore` so it stays local.

---

## Install steps (new project)

1. Append Part 1 to the project's `CLAUDE.md` (create the file if it doesn't exist).
2. Create `.claude/settings.local.json` with the JSON from Part 2.
3. `echo ".claude/settings.local.json" >> .gitignore`.
4. In Claude Code, open `/hooks` once (or restart) to reload the config.

## How it works

- **CLAUDE.md** provides the rules Claude reads each session — the passive guardrail.
- **UserPromptSubmit hook** re-injects the rules into Claude's context on every prompt — the active guardrail. Claude literally cannot ignore them because the harness replays them each turn.
- **PostToolUse hook** fires after any file edit and reminds Claude to produce the Ledger before closing the turn.

## Effectiveness

- ~9/10 at eliminating fabricated claims and silent rewrites.
- Not 10/10 because nothing in-process scans Claude's reply text itself — only an `agent`-type hook could do that, at the cost of running a small LLM per turn.
- The `!strict` / `!ground` / `!ledger` prefix elevates the rules to blocking for that message.

## Labels cheat-sheet (grep for these)

| Label | Meaning |
| --- | --- |
| `[ASSUMPTION]` | Reasonable guess; user can correct |
| `[UNVERIFIED]` | Stated but not confirmed this session |
| `[FROM MEMORY]` | From prior session or memory file; may be stale |
| `[BREAKING]` | May break unmigrated callers |
| `[NOT RUN]` | Command/test was not executed |
| `[FOLLOW-UP]` | Related work intentionally deferred |
| `[OUT-OF-SCOPE suggestion]` | Noticed but not changed |
