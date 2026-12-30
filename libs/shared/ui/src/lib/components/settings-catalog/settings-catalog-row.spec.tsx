import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Row, type RowProps } from './settings-catalog-row'

const LONG_VALUE = Array.from({ length: 40 }, (_, index) => `10.${index}.0.0/16`).join(', ')

function renderRow(props: Partial<RowProps> = {}) {
  return renderWithProviders(
    <ul>
      <Row
        label="Allowed source ranges"
        settingKey="load_balancer.allowed_source_ranges"
        description="Address ranges allowed to reach the load balancer."
        value={LONG_VALUE}
        {...props}
      />
    </ul>
  )
}

describe('SettingsCatalog.Row', () => {
  it('shows the label, the key, the description and the whole value', () => {
    renderRow()

    expect(screen.getByText('Allowed source ranges')).toBeInTheDocument()
    expect(screen.getByText('load_balancer.allowed_source_ranges')).toBeInTheDocument()
    expect(screen.getByText('Address ranges allowed to reach the load balancer.')).toBeInTheDocument()
    expect(screen.getByText(LONG_VALUE)).toBeInTheDocument()
  })

  it('never truncates the value or the key', () => {
    renderRow()

    for (const element of [screen.getByText(LONG_VALUE), screen.getByText('load_balancer.allowed_source_ranges')]) {
      expect(element).not.toHaveClass('truncate')
      expect(element).not.toHaveClass('line-clamp-1')
      expect(element).toHaveClass('[overflow-wrap:anywhere]')
    }
  })

  it('shows the note when given', () => {
    renderRow({ note: 'Managed outside Qovery on this cluster' })

    expect(screen.getByText('Managed outside Qovery on this cluster')).toBeInTheDocument()
  })

  it('shows no note line when none is given', () => {
    renderRow()

    expect(screen.getAllByRole('paragraph')).toHaveLength(1)
  })

  it('shows no key badge when the key is absent', () => {
    renderRow({ label: 'registry.mirroring_mode', settingKey: undefined, description: undefined })

    expect(screen.getAllByText('registry.mirroring_mode')).toHaveLength(1)
    expect(screen.getByText('registry.mirroring_mode')).not.toHaveClass('font-code')
  })

  it('shows the badge it is given, after the key and before the docs link', () => {
    renderRow({ badge: <span>Not supported</span>, docsUrl: 'https://www.qovery.com/docs/advanced-settings' })

    const badge = screen.getByText('Not supported')
    const key = screen.getByText('load_balancer.allowed_source_ranges')
    expect(key.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(badge.compareDocumentPosition(screen.getByRole('link')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('links the docs in a new tab, named after the key', () => {
    renderRow({ docsUrl: 'https://www.qovery.com/docs/advanced-settings' })

    const link = screen.getByRole('link', { name: 'Documentation for load_balancer.allowed_source_ranges' })
    expect(link).toHaveAttribute('href', 'https://www.qovery.com/docs/advanced-settings')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveClass('size-6', '-m-1')
  })

  it('has no link without a docs URL', () => {
    renderRow()

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
