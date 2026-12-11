---
name: qovery-feature-scope
description: Use before planning a new Qovery Console feature or a change to a user flow, to define done and choose the smallest change that delivers the requested outcome. Not for code conventions (qovery-console-standards) or visual details (qovery-ui).
---

# Scope a feature

- Define done in one sentence: what can the user accomplish, and how will you know it works?
- Start from the closest working flow. Include a new step, option or abstraction only when the outcome depends on it.
- Read the UI without the proposed copy. Keep a sentence when removing it would hide a choice, a consequence or the next action.
- Verify the outcome through the user’s entry point, then stop. Ask when a decision changes the scope or who is affected.
- Follow the `qovery-ui` references and standards rules over your own defaults: they record the product team’s decisions. When they do not settle a product decision, follow the closest existing Console pattern and list the decision in the pull request description so a reviewer can confirm it.
