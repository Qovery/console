import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { SectionChangelog } from './section-changelog'

jest.mock('@qovery/shared/webflow/feature', () => ({
  useChangelogs: () => ({
    data: [
      {
        name: 'Network Isolation',
        summary: 'Release summary',
        url: 'https://www.qovery.com/changelog/2026-12-30',
        firstPublishedAt: '2026-12-30T00:00:00.000Z',
      },
    ],
  }),
}))

describe('SectionChangelog', () => {
  it('should display the calendar year for a changelog published in the last week of December', () => {
    renderWithProviders(<SectionChangelog />)

    expect(screen.getByText('30 Dec, 2026')).toBeInTheDocument()
  })
})
