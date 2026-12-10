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

### Styling

- TailwindCSS only, mobile-first, Radix UI for accessibility
- No inline styles, consistent spacing via Tailwind scale

### Testing

- `renderWithProviders` from `@qovery/shared/util-tests`
- Await `userEvent` interactions; treat `fireEvent` as deprecated unless `userEvent` cannot represent the event and the exception is documented
- Arrange-Act-Assert pattern
- Cover success, error, and edge states
- For forms and async lists, choose a [regression test](rules/testing-standards.md#cover-the-flow-that-owns-the-behavior) that exercises the active screen and checks its request or visible outcome.

### Naming

- Snake-case files (`user-profile.tsx`), PascalCase components
- `Props` suffix for interfaces, `UPPER_SNAKE_CASE` for constants

### Implementation & Review

- Shared changes need a concrete caller; keep existing callers working
- For creation modes, editable rows, permissions and multi-step writes, follow the [state and API contract rules](rules/implementation-review.md#forms-with-modes-and-editable-rows). Keep payload construction in domain hooks or helpers.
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
