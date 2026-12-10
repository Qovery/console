---
name: qovery-console-review
description: Review or re-review a Qovery Console pull request for product behavior, architecture, UX and merge readiness. Use when testing a PR flow, preparing inline feedback, or checking whether a fix addressed an earlier finding.
---

# Review a Qovery Console pull request

## Establish what shipped in the diff

Identify the PR base and current head. If the user supplies a Slack thread, read the replies and follow linked fixes back to the main PR. Check whether each requested change is present at the current head, still reproducible, or explicitly deferred. On a re-review, start with the original reproduction steps.

Enter through the route a customer uses. Check which states are reachable in creation and in settings, including existing resources, permissions and installed add-ons. If several modes share a flow, check how the user selects one, what defaults change and which choices persist when switching modes.

## Trace state and ownership

Follow a representative value from the API or form through rendering and submission. A promotion amount belongs to its API contract. Check the generated SDK before adding a local type. If the job type already determines which fields apply, look for a second boolean that could disagree with it.

For a complex form hook, identify the specific rule that is difficult to test, such as building a notification payload. A focused test of that transformation and one submit interaction often cover the risk. Check actual callers before proposing a shared helper or changing a design-system component. See the [implementation and review rules](../qovery-console-standards/rules/implementation-review.md).

## Exercise the interaction that could break

For visual changes, read the [design guide](../../../.claude/design.md) and [UI skill](../qovery-ui/SKILL.md). Compare with a screen that solves the same problem. For example, Members provides a reference for organization table filter density and full-height column dividers.

Choose a test that can distinguish the regression. Examples from Console flows include:

- Select **Failing** in Domains, then search. While DNS checks run, verify that the table explains the wait. Once they finish, verify the matching rows or the filtered empty state.
- Give two scalers different types and configurations. Remove the first, then inspect the remaining inputs and submitted payload. A row-count assertion alone misses values moving to the wrong scaler.
- Open a dropdown inside a side panel and scroll the panel. Check that the menu stays anchored. For a disabled choice, verify that the explanation is available on hover and by keyboard.

For a requested preview, use the reviewed commit and the repository's Node version. Open the requested step and verify its data and controls in the browser. A successful response for the page HTML can still lead to an API error. If only the preview fails, check its SDK version, dependency resolution and session before reporting a product bug. Identify any fixture used and say which behavior was confirmed in the browser, in tests or by reading the diff.

## Give feedback the author can act on

Lead with the finding that affects approval. State the smallest reproduction, the observed effect and the change you want. Cite a comparable caller for a convention and label optional cleanup. When asked for inline feedback, use natural English and attach each point to the line responsible. For example:

> Could you show “Checking DNS records…” while the status filter is waiting? If I select Failing and then search, the rows disappear and I can’t tell what’s loading.

Keep a requested draft pending. For screenshot feedback, verify that each image renders in its intended comment before handoff. A local file path alone will not render for the author. A request to review or draft comments authorizes a recommendation. Publish, approve or merge when the user asks for that action.

## Recheck before recommending a merge

Verify CI and Cubic on the current head, unresolved conversations, required approvals and GitHub's merge status. Check branch rules such as verified signatures when GitHub reports a block. Inspect the code behind a resolved finding to confirm the reported behavior changed. If asked to monitor, follow new commits through their checks and report what still blocks the merge or why it is ready.
