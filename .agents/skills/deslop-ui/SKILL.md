---
name: deslop-ui
description: Remove AI slop from UI and keep it out. Use when building, designing, restyling, reviewing, or cleaning up any user interface, including pages, components, forms, tables, charts, and UI copy, or when asked to "deslop" a screen.
---

# Deslop UI

Apply these rules to every UI you build or change. To clean up an existing screen, check it against each section, fix each violation, then delete more.

If the project's own design rules conflict with these, follow the project.

## Text

- Delete any text the user doesn't need in order to act. Don't over-explain, especially with sublabels.
- Use words customers understand, with one term per concept on every surface. Don't leak codebase details or tech jargon into the UI unless the tech jargon is important to the product.
- Put helpful but secondary explanations in tooltips, not directly on the page as sublabels or walls of text.
- Show each fact once per page.
- HTML inputs only need 1 label. Don't add a sublabel except when displaying an error.
- Write plain, literal copy. No slogans, cute headings, or "X, not Y" phrasing.
- Buttons name the exact action ("Create X", not "Submit").
- No eyebrow labels, zero-padded numbering ("01", "02"), or all caps.
- Never join words with separator characters (`word · word`, `a | b`). Use a layout that fits the content.
- Don't use decorative or unusual characters such as `¶` or `§` in headings or lists.
- Don't invent placeholder metrics or stats such as "6,545+ happy customers" or "7x faster". Show real data or the actual product UI.

## Less UI

- Be as minimal as reasonably possible. A page shouldn't feel busy or overwhelm the user.
- Delete low-value data: unnecessary counts or timestamps, KPI tiles, and share bars, unless the user can act on them.
- Use the fewest borders possible, and never nest them.
- Never use a colored left border as an accent.
- Use a badge only for an exception the user must notice, never for the default case or plain metadata.
- Use color only for meaning. Build hierarchy with type size and weight first.
- No glows, gradients, pulsing dots, or decorative icons.
- Never use sparkle icons (such as `IconSparkles`). Pick an icon that matches the meaning.
- Don't use emojis (such as 💸, 🔥, or ⚙️) as UI or navigation icons. Use a consistent icon set.
- Hide a section that doesn't apply. Show an empty state with a CTA only when the user can add the missing data. If the empty state is valuable to nudge users to use a feature or upsell, it's fine to leave it.
- An empty state says what the user will get from the feature.
- Upsell, cross-sell, and promotional UI is an exception: it can use color, repeat a CTA, and show before the user can act on it. Don't hide locked features.

## Layout

- Use the proximity principle in all designs: related items sit close together, and larger gaps between groups give the page visual breaks.
- Put each control next to the thing it changes.
- Keep the main content above the fold on a 14-inch laptop, and check narrow widths.
- Give each view one dominant element.
- Use the project's shared page container if it has one. Inside it, use the available width before wrapping or truncating, and don't add extra max widths to text. Short forms and standalone cards may cap their width.
- Put padding on the parent instead of on each child.
- Pick one alignment per section.
- Align items exactly, and give sibling controls the same size.
- Hide or style default OS scrollbars on inner lists and containers.
- No layout shift: reserve space for loading, hover, and selected states, and never change font weight on selection.

## Behavior

- Make the full row clickable, with a cue that is visible before hover.
- Show a summary first, and cap long lists with "Show more".
- Use one skeleton that matches the final layout. Never chain skeletons or flash an empty state while loading.
- Use one filled primary button per view.
- Never nest modals. Find or propose a different mechanism.
- Keep tabs and filters in the URL so views are shareable and survive a refresh.

## Consistency

- Reuse the existing component, and apply each change to all sibling pages.
- Keep pages simple but not bland, with one strong visual anchor.
- Show logos instead of words whenever possible for brands, dependencies, and integrations.
- Use monospace only for literal machine text (code, commands, IDs). Dropdown and menu options use the body font.
- Draw charts with straight lines and square marks. Always show isolated points.

## Process

- For a large redesign, draw about 3 structurally different options in a design tool (Paper, Figma, Subframe) if one is available, then wait for a choice before coding.
- If there are any helpful design MCPs installed, then use those to do product research.
- Critique your own screen, then delete more, before showing it.
- When removing UI, clean up any obsolete plumbing and zombie code.
