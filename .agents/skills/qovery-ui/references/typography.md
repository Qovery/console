# Typography — Qovery Console

Use this reference when choosing text sizes, weights, font families, or establishing content hierarchy.

## Base typography

**`text-sm` (14px) is the standard Console text size.** Use it for ordinary labels, descriptions, names, and page content. Set it explicitly on the text or a containing block; it is a design convention, not a guaranteed inherited CSS default. Weight and color classes do not establish a text size.

Use the existing Roboto font. Do not introduce another font family to differentiate a feature or section.

## Sizes and hierarchy

| Level            | Usage                                            | Typography                                           |
| ---------------- | ------------------------------------------------ | ---------------------------------------------------- |
| Page             | One page title                                   | `Heading` level 1: `text-2xl` / 24px, `font-medium`  |
| Section          | One heading per section                          | `Heading` level 2: `text-base` / 16px, `font-medium` |
| Within a section | Card titles, table content, labels, descriptions | `text-sm` / 14px                                     |

Within a section, titles and descriptions generally share the same size: **`font-medium` for titles, `font-normal` for descriptions and ordinary content**. Use the description's secondary text color to support this hierarchy.

Do not automatically shrink a description because it is secondary. Secondary information still needs to be readable.

Avoid introducing three or four sizes inside one card or component. Use the fewest sizes needed to express its structure.

### Small text

Use `text-sm` for ordinary labels, descriptions, timestamps, and metadata. Reserve `text-xs` for table headers and compact shared components such as pills.

Table column headers use `text-xs` (12px); row content uses `text-sm` (14px). See the table integration guidance in [Components](components.md).

Small badge and pill labels use `text-xs font-medium`. This specific treatment does not apply to all `text-xs` text, such as table headers. Do not reproduce badge typography in ordinary page content.

### Compact list metadata

A compact icon-and-text group within a list item may use `text-ssm` when it supports the primary content, such as actor or time metadata. Use this selectively; ordinary content and card titles remain `text-sm`. Keep the icon and text vertically centered. Do not reduce metadata to `text-xs` or make every list use smaller text.

### Heading semantics

Prefer `Section` and `Heading` for heading hierarchy instead of manually styling raw headings. Each nested `Section` increments the heading level; `Heading` uses that context unless an explicit `level` is supplied. Levels 1, 2, and 3 supply 24px, 16px, and 14px typography respectively. `Section` supplies a flex-column layout and heading context, not automatic gaps or padding. Ordinary text still needs an explicit size on the text or a containing block.

Without an explicit `level`, `Heading` must be inside a `Section`; otherwise its context level is 0 and it throws at render. Outside a `Section`, supply an explicit level, such as `<Heading level={2}>`.

Raw headings have global styles; a parent’s `text-sm` does not override a heading’s own font size. Do not rely on inherited typography for headings.

`Heading` uses its resolved level for both the semantic tag and default text size. Match the section hierarchy to the roles above. When a semantic heading requires a different visual size, apply an explicit text-size override rather than changing its level solely for appearance. Titles within ordinary cards and components use `text-sm`.

## Weights

Use weight sparingly and consistently:

- **`font-normal` (400):** ordinary content and descriptions.
- **`font-medium` (500):** titles and the established shared button labels.

Do not substitute `font-medium`, `font-semibold`, and `font-bold` based on a general instruction to make something stronger.

Titles and the small badge/pill labels specified above are the usual places for stronger weight.

Do not add weight variations throughout descriptions, metadata, or labels simply to create visual hierarchy. Avoid changing font weight between light and dark themes.

## Text density

Before adding visible content, identify what the user needs to understand or do here. Prioritize that information and challenge content that does not help with either.

Keep visible descriptions concise and direct. Remove captions that repeat a title, label, selected filter, or obvious behavior. Do not compensate for excessive explanation by making the text smaller.

Keep supplementary context secondary. Consider a detail view for longer explanations rather than displaying every piece of context in a row or card.

Consider an information-icon tooltip for supplementary explanations when displaying them permanently would overcrowd the interface.

Avoid adding explanatory text underneath every title by default.

### Forms and billing copy

Name the decision or outcome in the heading. When the page already says Resources, start the form with its fields unless a subsection title adds meaning. Keep hints short enough to scan at the intended width, allow wrapping on small screens, and describe optionality once. Use the same readable size for an inline Documentation link as the surrounding description.

Use the invoice currency consistently in the table and detail view. In Console invoices, show USD as `$` and keep other currencies distinguishable. Use the minus sign on the credited total. In the detail callout, list multiple notes with a semantic bulleted list and one amount, outcome and date per item, e.g. “$15.00 refunded · 8 Dec 2026”. Preserve distinctions between a refund, account credit and an adjustment. A list marker should never change the sign of a line amount.

Where usage figures show value before a plan allowance, label that basis beside the figure. Reserve billed amounts for the amounts actually charged. Use the API’s terms for what follows a promotion, including conditional outcomes.

## Component boundaries

Inspect the shared component's existing typography before applying an override. Do not independently restyle each instance.

Component-specific conventions belong in `references/components.md`. Table-row emphasis belongs under table usage, not in a global rule for names or copy.

## Source references

- **`Heading`** — heading sizes and exact weight variants: `libs/shared/ui/src/lib/components/heading/heading.tsx`
- **`Section`** — heading context and layout: `libs/shared/ui/src/lib/components/section/section.tsx`
- **Button variants** — typography by button size: `libs/shared/ui/src/lib/components/button-primitive/button-primitive.tsx`
- **`Badge`** — compact component typography: `libs/shared/ui/src/lib/components/badge/badge.tsx`
- **`TablePrimitives`** — component-owned column-heading typography: `libs/shared/ui/src/lib/components/table-primitives/table-primitives.tsx`

## Don't

- Don't use `font-code` for ordinary UI text. Reserve it for table headings styled by the table component, commands intended to be copied, and established code or log viewers.
- Don't use standalone `text-xs` to reduce the visual importance of page content.
- Don't automatically make descriptions smaller than their titles.
- Don't introduce three or four text sizes inside a simple card or component.
- Don't make every name or label heavier.
- Don't treat medium, semibold, and bold as equivalent.
- Don't introduce arbitrary sizes such as `text-[15px]`.
- Don't increase font weight specifically for dark mode.
- Don't shrink lengthy explanations to make them fit; shorten them or reconsider where they belong.
