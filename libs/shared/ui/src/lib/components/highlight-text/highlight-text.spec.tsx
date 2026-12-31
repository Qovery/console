import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import HighlightText from './highlight-text'

describe('HighlightText', () => {
  it('renders plain text without a highlight', () => {
    const { container } = renderWithProviders(<HighlightText text="CPU target" />)

    expect(container).toHaveTextContent('CPU target')
    expect(container.querySelector('mark')).toBeNull()
  })

  it('highlights every case-insensitive match', () => {
    renderWithProviders(<HighlightText text="CPU and cpu budget" highlight="cpu" />)

    expect(screen.getAllByText(/cpu/i, { selector: 'mark' }).map((mark) => mark.textContent)).toEqual(['CPU', 'cpu'])
  })

  it('renders the string form as plain text around each mark', () => {
    const { container } = renderWithProviders(<HighlightText text="CPU and cpu budget" highlight=" cpu " />)

    expect(container.innerHTML).toBe(
      '<mark class="rounded-sm bg-surface-warning-highlight text-neutral">CPU</mark> and ' +
        '<mark class="rounded-sm bg-surface-warning-highlight text-neutral">cpu</mark> budget'
    )
  })

  it('treats regular expression characters literally', () => {
    renderWithProviders(<HighlightText text="Timeout (seconds)" highlight="(sec" />)

    expect(screen.getByText('(sec', { selector: 'mark' })).toBeInTheDocument()
  })
})

describe('HighlightText ranges', () => {
  it('marks the given offsets of the original text', () => {
    const { container } = renderWithProviders(
      <HighlightText
        text="Délai de requête (request timeout)"
        ranges={[
          [0, 5],
          [18, 25],
        ]}
      />
    )

    expect(Array.from(container.querySelectorAll('mark'), (mark) => mark.textContent)).toEqual(['Délai', 'request'])
    expect(container).toHaveTextContent('Délai de requête (request timeout)')
  })

  it('takes the ranges over the string highlight', () => {
    const { container } = renderWithProviders(<HighlightText text="idle timeout" highlight="idle" ranges={[[5, 12]]} />)

    expect(Array.from(container.querySelectorAll('mark'), (mark) => mark.textContent)).toEqual(['timeout'])
  })

  it('sorts the ranges, never marks a character twice and clamps to the text', () => {
    const { container } = renderWithProviders(
      <HighlightText
        text="node pool size"
        ranges={[
          [10, 40],
          [0, 4],
          [2, 6],
        ]}
      />
    )

    expect(Array.from(container.querySelectorAll('mark'), (mark) => mark.textContent)).toEqual(['node', ' p', 'size'])
    expect(container).toHaveTextContent('node pool size')
  })

  it('marks nothing with no range', () => {
    const { container } = renderWithProviders(<HighlightText text="CPU target" highlight="cpu" ranges={[]} />)

    expect(container).toHaveTextContent('CPU target')
    expect(container.querySelector('mark')).toBeNull()
  })

  it('keeps the mark colour of the string form', () => {
    const { container } = renderWithProviders(<HighlightText text="CPU target" ranges={[[0, 3]]} />)

    expect(container.querySelector('mark')).toHaveClass('rounded-sm', 'bg-surface-warning-highlight', 'text-neutral')
  })
})
