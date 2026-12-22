# Console wording

Read the screen without its explanatory text first. Can someone tell what is happening, what they can change and what their action will do? Keep the minimum context needed to make the right choice.

## Fix the UI first

Treat a long explanation as a sign to revisit the interaction. Try removing the need for it before rewriting it.

- Name the action and its target. Replace “Confirm” with “Delete service”.
- Group related controls. Reveal dependent fields when they become relevant. Remove unnecessary steps.
- If a badge and a switch appear to disagree, verify which state each represents. Distinguish the live value from a pending change.

For a wording-only request, flag structural changes separately. Use the Console’s English terms and sentence case. Preserve accessible names.

## Decide what stays

For every sentence, ask **what would someone misunderstand or do wrong without it?** If there is no concrete answer, delete it. A heading, switch or empty state needs no description by default.

- **Beside the choice**, keep a short distinction or example if it prevents a wrong selection. Make consequences such as changes in access, data loss or delayed effects visible before the user commits.
- **For a shared risk**, state the consequence once near the affected controls, followed by a concrete precaution. Preserve the full scope of the risk when shortening the warning.
- **When relevant**, show the prerequisite, limit or recovery step near the affected field. Prefer a count or specific validation if the UI can detect the condition. Keep advance warning if the user would otherwise discover a failure only after deploying.
- **In the documentation**, explain how the feature works, including detailed exceptions, walkthroughs and troubleshooting. Link to a verified section when useful. Avoid moving the paragraph into a tooltip, callout or accordion.

Review both empty and populated states. Check headings, badges, hints and actions together for repetition. Keep shared guidance where it still applies. Remove first-use hints once the content speaks for itself.

## Example review of Network settings

These examples illustrate placement. Verify the behavior before reusing the copy.

- **Isolation.** Keep the effect, key exceptions and timing together under “Isolate this environment”. “Takes effect at the next deploy or restart” changes what users expect after saving. Skip the second list of exceptions.
- **Open ports.** “Private container ports that stay reachable while the environment is isolated. Public ports are already open.” The second sentence prevents users from adding a port unnecessarily.
- **Shared warning.** Explain who can connect and how to protect the port in one notice above the editor. It applies before the first port is added and while editing existing ports. Verify all affected sources before summarizing exposure.
- **Empty list.** “No open ports” gives the state. “Add a port that other workloads must reach” explains when to use “Add port”. Once rows exist, the Service, Container port and Protocol headers replace the hint. Keep “Add port” available.
