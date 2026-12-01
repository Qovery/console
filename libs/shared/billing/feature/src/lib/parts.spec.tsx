import { Button } from '@qovery/shared/ui'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { DisabledActionTooltip } from './parts'

it('explains a disabled action on hover and keyboard focus without enabling it', async () => {
  const onClick = jest.fn()
  const reason = 'Invoice payments are not available for this billing account.'
  const { userEvent } = renderWithProviders(
    <DisabledActionTooltip reason={reason}>
      <Button disabled onClick={onClick}>
        Pay now
      </Button>
    </DisabledActionTooltip>
  )
  const trigger = screen.getByLabelText(reason)
  await userEvent.hover(trigger)
  expect(await screen.findByRole('tooltip')).toHaveTextContent(reason)
  await userEvent.unhover(trigger)
  await userEvent.tab()
  expect(trigger).toHaveFocus()
  expect(await screen.findByRole('tooltip')).toHaveTextContent(reason)
  expect(screen.getByRole('button', { name: 'Pay now' })).toBeDisabled()
  expect(onClick).not.toHaveBeenCalled()
})
