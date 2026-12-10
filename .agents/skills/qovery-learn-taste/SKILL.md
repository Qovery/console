---
name: qovery-learn-taste
description: Turn the design and implementation corrections a person made during a session into Console rules, each with its reason, in the qovery-ui references, the qovery-console-standards rules, or a lint check.
disable-model-invocation: true
---

# Learn from corrections

Adapted from Emil Kowalski's [learn-taste](https://github.com/emilkowalski/skills/tree/main/skills/learn-taste) (MIT, see [LICENSE](LICENSE)).

Every correction is a decision the agent did not know. If nobody writes it down, the next session repeats the mistake. This skill finds the corrections, turns those that generalize into rules with their reason, and writes them where the next agent reads them. It writes rules only and never changes product code.

## Hard rules

1. **Only what the person expressed.** Every rule traces back to something they said, edited, reverted or confirmed. Never add a rule because it seems like good practice.
2. **Never invent the reason.** If they gave none, propose one marked _inferred_ and get it confirmed before writing. A wrong reason gets extended to cases it does not fit.
3. **One screen is not a pattern.** A correction seen on a single screen stays a question for the person, not a rule. Write a rule when it applies to a class of components or decisions. See "Write Actionable Review Rules" in [implementation-review.md](../qovery-console-standards/rules/implementation-review.md).
4. **Rules, not anecdotes.** State the rule for the class of component or decision. Do not cite the screen, pull request or ticket it came from in the rule.
5. **A check beats a sentence.** When a violation can be found by matching code, propose an ESLint rule in `eslint.config.mjs` (such as `no-restricted-imports` or `no-restricted-syntax`) or a test, and keep a one-line rule for the reason.
6. **Write for an agent that was not here.** Name the component, prop, token or file. No "as discussed".
7. **Propose, then stop.** Present every candidate and write only what the person approves.

## 1. Collect corrections

Read the current conversation from the first turn. When the person names earlier sessions, read their transcripts too: Claude Code stores them under `~/.claude/projects/<project>/`, Codex under `~/.codex/sessions/<yyyy>/<mm>/<dd>/`. When they name a pull request, its review comments count as corrections.

Look for five signals:

| Signal                                    | What it tells you                                                  |
| ----------------------------------------- | ------------------------------------------------------------------ |
| Explicit correction                       | The rule, often with its reason                                    |
| Silent edit of a file you wrote           | Their value is the rule. Diff the file against what you last wrote |
| Repeated nudge until the person approves  | Record where they landed, not the steps                            |
| Revert, or an option the person rejected  | What not to do. The reason is usually missing                      |
| Confirmed choice a fresh agent might undo | Record it only if a fresh agent would plausibly choose otherwise   |

For each one, keep the person's words or the diff, what you had done, what they wanted instead, and any reason they gave. Skip functional bugs, copy specific to one screen, and corrections to your understanding of the task.

## 2. Filter

- Would a fresh agent working on a different screen make the same mistake? If not, skip it.
- Search `.claude/design.md`, `AGENTS.md`, `.agents/skills/qovery-ui/` and `.agents/skills/qovery-console-standards/` for an existing rule.
  - It says the same thing: the rule failed. Propose stricter wording instead of a duplicate.
  - It contradicts the correction: show both and let the person choose.
- Can a violation be found in code? Make it a check candidate.

## 3. Generalize and find the reason

Choose the narrowest level that would have prevented the mistake on a different screen: a class of components or decisions, not one instance and not the whole Console. The same correction on two different components supports the class level. If two levels seem right, ask.

Write the rule strictly, with Console components, tokens and values, and "always" or "never". Use softer wording only when the person framed it as a preference. Give their reason in their words; otherwise mark yours _inferred_.

Before proposing, read only the rule and its reason and picture the original task. If an agent could still produce the wrong version, add the value, token or exception.

## 4. Choose where it goes

| The correction is about                        | Write it in                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| Components, interactions and states            | `.agents/skills/qovery-ui/references/components.md`                            |
| Layout, spacing and density                    | `.agents/skills/qovery-ui/references/spacing-layout.md`                        |
| Colors, surfaces and status                    | `.agents/skills/qovery-ui/references/colors.md`                                |
| Text, hierarchy and copy                       | `.agents/skills/qovery-ui/references/typography.md`                            |
| What the user needs at a step of a flow        | "Decide what the user needs here" in `.agents/skills/qovery-ui/SKILL.md`       |
| Code placement, state, API contracts and tests | The matching file in `.agents/skills/qovery-console-standards/rules/`          |
| Feature scope and when to stop                 | `.agents/skills/qovery-feature-scope/SKILL.md`                                 |
| A violation that code matching can find        | `eslint.config.mjs` or a test, plus a one-line rule in the matching file above |

Add the rule under the matching section, in the style of that file. When a standards rule changes, update the compiled `qovery-console-standards/AGENTS.md`, and its `SKILL.md` Quick Reference if it summarizes that section. Record the source in a comment so a later conflict shows which rule is newer:

```md
- <Rule for the class of component or decision, naming the Console component or token>, because <reason>.
  <!-- <yyyy-mm-dd>: "<the person's words>" -->
```

## 5. Report and stop

Present this report, then stop.

### Rules to add

| #   | Source (quote or diff) | Rule | Reason (theirs or _inferred_) | Where |
| --- | ---------------------- | ---- | ----------------------------- | ----- |

### Needs your answer

Each _inferred_ reason and each ambiguous level, one line each, with your recommendation.

### Conflicts

The existing rule, the new correction, and which one you would keep.

### Checks

Each check with its exact configuration or test, and how many current violations it would flag.

### Skipped

One line per skipped correction and why, so the person can override.

Close with: "Say `write all` or `write 1, 3`, and answer the questions above." If the session had no corrections to generalize, say so in one line.

## 6. Write on approval

Write only the approved items, format the changed files with Prettier, and show the diff. For a check, add it and run `npx nx run-many --all --target=lint --parallel`. If it flags existing code, report the count and ask whether to fix the violations or start with a warning. Never fix product code without asking.

## Invocation

| Invocation                             | Behavior                                                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `/qovery-learn-taste`                  | Current session, stop at the report                                                                                        |
| `/qovery-learn-taste <sessions or PR>` | Also read the named sessions or the pull request's review comments                                                         |
| `write all` / `write 1, 3`             | Write the approved items from the last report                                                                              |
| `/qovery-learn-taste prune`            | Read the qovery-ui references and the standards rules. Propose merges, fixes for contradictions and stricter wording. Stop |
