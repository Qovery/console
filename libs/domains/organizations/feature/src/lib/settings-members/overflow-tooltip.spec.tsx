import { Provider as TooltipProvider } from '@radix-ui/react-tooltip'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OverflowTooltip } from './overflow-tooltip'

function renderTooltip(hasHiddenRoles: boolean, text = 'Developer') {
  return (
    <OverflowTooltip labels={[text]} className="flex" hasHiddenRoles={hasHiddenRoles}>
      <span className="truncate">{text}</span>
    </OverflowTooltip>
  )
}

it('does not reopen after previously hidden content fits and overflows again', async () => {
  const { rerender, userEvent } = renderWithProviders(renderTooltip(true), { wrapper: TooltipProvider })
  await userEvent.tab()
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Developer')

  rerender(renderTooltip(false))
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  rerender(renderTooltip(true))
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it('only remeasures on a label change when the same cell rerenders', () => {
  const { rerender } = renderWithProviders(renderTooltip(false), { wrapper: TooltipProvider })
  const trigger = screen.getByText('Developer').parentElement
  const spy = jest.spyOn(ResizeObserver.prototype, 'observe')
  try {
    rerender(renderTooltip(false))
    expect(spy).not.toHaveBeenCalledWith(trigger)
    rerender(renderTooltip(false, 'Deployment administrator'))
    expect(spy).toHaveBeenCalledWith(trigger)
  } finally {
    spy.mockRestore()
  }
})
