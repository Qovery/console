---
title: Implementation and Review Decisions
impact: HIGH
tags: [architecture, review, api, state]
---

# Implementation and Review Decisions

Code placement and library ownership are covered in [project-architecture.md](project-architecture.md#code-placement).

## Keep Shared Changes Necessary

- Every new prop, abstraction, or shared-component change needs a concrete caller or behavior today. No props or tokens for hypothetical future needs.
- Prefer the existing API when it covers the need. When extending, keep existing callers working and check the behavior in their flows, not only in the new screen.

## Separate Business Rules from Rendering

- Keep payload construction, API parsing, and business transformations in domain hooks or helpers that can be tested on their own, not in rendering components.
- Prefer typed API fields over parsing opaque payloads. If the contract cannot change, parse and validate once at the domain boundary.
- An action's label, icon, and description must describe the same operation. A neutral icon shared by several operations is fine.
- Name helpers after the resource or capability they identify, not after a version, rollout, or feature flag.

## Choose State Ownership Explicitly

- Derive values from props or state instead of copying them into state.
- Use controlled inputs when the caller owns the value; use default values only for initialization.
- Reserve effects for synchronization with external systems. See the `react-useeffect` skill for alternatives.

### Forms with modes and editable rows

- Use one typed value for mutually exclusive modes, such as Cron, Lifecycle and KEDA. Derive fields, progress steps, summary and tracking from it. Map it to the API schedule at submission.
- Keep shared inputs and each mode’s selections when going Back or switching scope. Build the outgoing request from the active scope. For notification forms, mount the selected channel’s queries and validation, and preserve existing message templates, variables and filters when editing.
- Give field-array rows stable identities across removal. Preserve existing metadata such as scaler role and enabled state. Apply defaults to new rows. Report an incomplete row inline before saving so it cannot silently disappear from the payload.
- Base a destructive-change warning on the last successful save. Refresh the baseline after saving so a second edit on the same screen compares against persisted state. Honor masked-secret update rules. Retaining the existing webhook secret may depend on the destination and channel remaining unchanged.

### API contracts and action outcomes

- Treat prices, promotion terms, credits and permissions as server-owned. Use published generated SDK types when available. Change an incomplete upstream contract and publish the SDK before migrating callers. Support older optional fields where the API allows them.
- Model permission to read and permission to mutate separately. A read-only admin can see an active promotion. An owner with no billing account may still be eligible for a first redemption. Handle the documented unlinked-account response on that path.
- If a create flow saves a setting before an irreversible deploy, verify the value the backend persisted before continuing. Older backends can acknowledge a write while ignoring a field.
- For version selection, preserve typed tags exactly, including case. Keep the deployed version when a partial registry listing offers no safe upgrade.
- Share mutation logic between row and bulk actions. Report outcomes per item, including skipped or failed requests. Match the action label to the API’s scope. Removing a service association that owns several paths should show the service and all affected paths.
- When consolidating routes, preserve existing deep links and organization context. Distinguish a flag that is loading from a disabled or unavailable flag and give each a terminal state. For shareable tables, round-trip search, filters and pagination through the URL and debounce free-text searches before expensive queries.
- Scope derived checks to the data or row that changed, and guard against older results overwriting newer ones.
- Capture signup attribution at the entry point, before an authentication redirect can replace the original referrer. Share email validation between submission and any organization name inferred from the address.

## Validate and Review Proportionally

- Test the behavior and boundaries the change affects, including invalid or legacy API data when relevant. Extract complex pure logic for direct tests; small expressions do not need extraction.
- Classify each finding as a **bug** (give the concrete trigger and consequence), a **convention** departure (cite the rule or comparable code), or an optional **suggestion**. Only bugs are blocking by default.
- Check current callers and comparable implementations before recommending a new abstraction or shared change.
- Treat automated review findings and "resolved" labels as leads, not proof: check the fix against the current diff before closing a finding.

## Write Actionable Review Rules

When adding a rule, state its scope, the behavior to flag, why it matters, and legitimate exceptions. Prefer checks lint does not already enforce, and avoid generalizing a rule from a single PR.
