---
title: Testing Standards
impact: HIGH
tags: [testing, jest, unit-tests, mocking, coverage]
---

# Testing Standards

## Test Setup

- Use `renderWithProviders` from `@qovery/shared/util-tests`
- In React tests, do not use `fireEvent`; treat it as deprecated in this repository. Use awaited `userEvent` interactions instead.
- Allow exceptions only when `userEvent` cannot represent the browser event, and document why.
- Unit tests are mandatory for business logic
- Snapshots for complex UI components

## Test Structure

- Arrange-Act-Assert pattern
- Descriptive test names
- Group related tests with `describe` blocks
- Use `beforeEach` for common setup

## Mocking

- Mock external dependencies appropriately
- Avoid over-mocking -- test real behavior when possible

## Cover the flow that owns the behavior

Pair a small test for a transformation with a test through the actual form when both can fail independently. Submit through the sheet used in production and assert the emitted request. A test of a retired modal cannot cover its replacement. Pick cases relevant to the change:

- Give two editable rows different values, remove the first, and assert the surviving inputs and payload. Include existing metadata that a settings edit must preserve.
- Go back from Summary to General, edit an unrelated field and return to Summary. Verify the selected value survives and deployment stops if the backend ignores it.
- Switch notification scope and back, then submit. Verify only the active fields are sent and previous scope selections survive the round trip. For bulk updates, exercise one success and one failure and assert the reported result.
- With a status filter active, resolve the list request before the status check. Assert the visible pending state, then resolve the check and assert matching rows or the filtered empty state.
- For validation, use an input that actually fails. Assert the field’s accessible description and the absence of a submission. Wait for a meaningful transition rather than an already-enabled button.

## Coverage

- Focus on critical paths and edge cases
- Test user interactions, not implementation details
- Ensure error states are covered
- Cover success, error, and edge states for every business rule you add or change
