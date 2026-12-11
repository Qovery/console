---
name: qovery-console-standards
description: Qovery Console coding standards, architecture guidelines, naming conventions, testing practices, and development workflows. This skill should be used when writing, reviewing, or refactoring code in the Qovery Console monorepo to ensure consistency and quality.
license: MIT
metadata:
  author: qovery
  version: '1.0.0'
---

# Qovery Console Standards

Comprehensive coding standards for the Qovery Console React/TypeScript monorepo. Contains 8 rules covering architecture, React patterns, styling, testing, naming, development workflow, pre-commit quality gates, and implementation and review decisions.

## When to Apply

Reference these guidelines when:

- Writing new components, hooks, or utilities in the Console
- Reviewing or refactoring existing Console code
- Setting up tests for business logic
- Making styling decisions (Tailwind, Radix, accessibility)
- Running development commands or preparing commits
- Creating new Nx libraries or components

## Make implementation decisions

Ask these questions before writing code. The rules that follow from them are in [implementation-review.md](rules/implementation-review.md).

- **Where does this value come from?** Trace a value from its source through editing to the request. Reuse the authoritative contract or state and derive the other representations from it. Check that the summary, the action offered and the saved result agree.
- **What did the user intend to change?** Follow an edit beyond its first render. If someone goes back, switches modes or changes one field on an existing resource, preserve the choices that still apply. Make any consequential loss apparent before saving.
- **Who else needs this behavior?** Inspect callers before moving logic or changing a shared default. Keep a rule with the feature that owns it. Share it when multiple callers need the same semantics, and check how the change affects each one.
- **What would prove this works?** Pick the smallest interaction that would expose a wrong result. Choose inputs that make the difference observable and assert what the user sees or what gets saved. When an operation can partly succeed, check that the reported outcome matches what actually happened.

## Rule Categories

| Rule                    | File                            | Scope                                                           |
| ----------------------- | ------------------------------- | --------------------------------------------------------------- |
| Project Architecture    | `project-architecture.md`       | Nx monorepo structure, lib organization, layer boundaries       |
| React & TypeScript      | `react-typescript-standards.md` | Import rules, component patterns, state management              |
| Styling                 | `styling-standards.md`          | TailwindCSS, Radix UI, responsive design, accessibility         |
| Testing                 | `testing-standards.md`          | Test setup, structure, mocking, coverage                        |
| Naming Conventions      | `naming-conventions.md`         | File, variable, component, and constant naming                  |
| Development Commands    | `development-commands.md`       | Daily workflow, Nx commands, package management, git            |
| Pre-commit Workflow     | `pre-commit-workflow.md`        | Conventional commits, format/test/lint checks                   |
| Implementation & Review | `implementation-review.md`      | Code placement, shared changes, API boundaries, state ownership |

## Quick Reference

### Architecture

- Nx monorepo: `apps/` and `libs/` (domains, pages, shared)
- `data-access` = API logic, `feature` = business components, `ui` = reusable presentation
- No circular imports; use Nx generators for new libs
- Domain hooks in `src/lib/hooks/use-<name>/`, helpers in `src/lib/utils/`; nothing new in `shared/console-shared` (legacy)

### React & TypeScript

- Inline type imports: `import { type Foo, bar } from './module'`
- Functional components only, no `React.FC`, destructure props in signature
- Route-scoped components read URL identifiers with TanStack Router `useParams({ strict: false })`; do not forward route IDs through props solely for data access
- React Query for server state, `clsx` for conditional classes, `twMerge` for conflicting Tailwind classes
- API integrations: reuse data-access clients, shared auth/error handling, and React Query hooks, including for external services. Read [API Integrations](rules/react-typescript-standards.md#api-integrations) before adding requests or reviewing a new integration.

### Styling

- TailwindCSS only, mobile-first, Radix UI for accessibility
- No inline styles, consistent spacing via Tailwind scale

### Testing

- `renderWithProviders` from `@qovery/shared/util-tests`
- Await `userEvent` interactions; treat `fireEvent` as deprecated unless `userEvent` cannot represent the event and the exception is documented
- Arrange-Act-Assert pattern
- Cover success, error, and edge states. Exercise changed form decisions through their entry point and assert the observable outcome.

### Naming

- Snake-case files (`user-profile.tsx`), PascalCase components
- `Props` suffix for interfaces, `UPPER_SNAKE_CASE` for constants

### Implementation & Review

- Shared changes need a concrete caller; keep existing callers working
- Edit `libs/shared/ui` only with the requester's explicit approval
- Business transformations in domain hooks/helpers, not in rendering
- Preserve valid selections through navigation, edits and submission.
- Classify review findings: bug (trigger + consequence), convention, or optional suggestion

### Workflow

- Yarn Berry only (never npm), `nvm use`
- Conventional commits: `feat|fix|chore(scope): message`
- Pre-commit: format -> test -> snapshot review -> lint

## How to Use

Read individual rule files for detailed guidelines:

```
rules/project-architecture.md
rules/react-typescript-standards.md
rules/styling-standards.md
rules/testing-standards.md
rules/naming-conventions.md
rules/development-commands.md
rules/pre-commit-workflow.md
rules/implementation-review.md
```

## Full Compiled Document

For the complete guide with all rules expanded: `AGENTS.md`
