# Console wording

Start with **no explanatory text**. Can someone tell what is happening, what they can change and what their action will do from the UI alone?

## Fix the UI first

Treat a long explanation as a sign to revisit the interaction. Try removing the need for it before rewriting it.

- Name the action and its target. Replace “Confirm” with “Delete service”.
- Group related controls. Reveal dependent fields when they become relevant. Remove unnecessary steps.
- If a badge and a switch appear to disagree, verify which state each represents. Distinguish the live value from a pending change.

For a wording-only request, flag structural changes separately. Use the Console’s English terms and sentence case. Preserve accessible names.

## Decide what stays

For every sentence, ask **what would someone misunderstand or do wrong without it?** If there is no concrete answer, delete it. A heading, switch or empty state needs no description by default.

- **Beside the choice**, state any surprising consequence that changes the decision, such as who gains access, what gets deleted or when a change takes effect. Keep it visible before the user commits.
- **When relevant**, show the prerequisite, limit or recovery step near the affected field. Prefer a count or specific validation if the UI can detect the condition. Keep advance warning if the user would otherwise discover a failure only after deploying.
- **In the documentation**, explain how the feature works, including detailed exceptions, examples and troubleshooting. Link to a verified section when useful. Avoid moving the paragraph into a tooltip, callout or accordion.

Read the whole screen again. Check for the same fact in a heading, badge, count, hint or empty state. Keep it once where it helps the user act.

## Example review of Network settings

These examples illustrate placement. Verify the behavior before reusing the copy.

- **Status.** “Current isolation” and “Off” already say “Qovery applies no isolation rules to this environment.” Delete the sentence.
- **Switch.** “Isolate this environment” needs no tutorial. Keep the scope and unexpected exceptions clear. “Blocks new connections from other environments on this cluster by default. Public ports stay reachable.” Show “Applies on the next deploy or restart” with the pending change. Document the full rules.
- **Empty state.** “Open ports (0/10)” and “Add port” suffice. Remove “No open ports” and the instructions to add one. Without a count, “No open ports” can supply the missing state.
- **Opening a port.** Show the warning where the user chooses the port. “Opening this port allows connections from every pod in the cluster and any IP address that can reach the service’s pods.” Put protocol details and use cases in the docs.
