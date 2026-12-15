import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { RoleBadges } from './role-badges'

it.each([
  { width: 90, visible: ['Developer'], count: '+3' },
  { width: 154, visible: ['Developer', 'Admin'], count: '+2' },
  { width: 220, visible: ['Developer', 'Admin', 'AI Copilot'], count: '+1' },
])('reserves the count badge before fitting whole roles into $width pixels', ({ width, visible, count }) => {
  const roleNames = ['Developer', 'Admin', 'AI Copilot', 'Billing']
  const style = document.createElement('style')
  style.textContent = '.gap-1 { column-gap: 4px }'
  document.head.append(style)
  const bounds = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    const label = this.dataset.label
    const measuredWidth = label ? (label.startsWith('+') ? 24 : 60) : width
    return { width: measuredWidth } as DOMRect
  })
  try {
    renderWithProviders(<RoleBadges roles={roleNames.map((name) => ({ id: name, name }))} />)
    expect(screen.getByText(count)).toBeInTheDocument()
    for (const name of roleNames) {
      expect(screen.queryByText(name) !== null).toBe(visible.includes(name))
    }
  } finally {
    bounds.mockRestore()
    style.remove()
  }
})
