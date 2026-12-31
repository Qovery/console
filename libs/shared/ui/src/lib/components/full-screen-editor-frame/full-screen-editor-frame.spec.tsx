import { act, renderWithProviders, screen } from '@qovery/shared/util-tests'
import { FullScreenEditorFrame } from './full-screen-editor-frame'

// Radix attaches its outside-pointer listener, and dismisses after a click, on the next tick
const nextTick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

describe('FullScreenEditorFrame', () => {
  const renderFrame = (onOpenChange = jest.fn()) =>
    renderWithProviders(
      <FullScreenEditorFrame
        open={true}
        onOpenChange={onOpenChange}
        title="Value editor"
        description="Edit the value in a larger editor."
      >
        <button type="button">Body action</button>
      </FullScreenEditorFrame>
    )

  it('should render its children in a dialog named by the title and description', async () => {
    renderFrame()

    const dialog = await screen.findByRole('dialog', { name: 'Value editor' })

    expect(dialog).toHaveAccessibleDescription('Edit the value in a larger editor.')
    expect(dialog).toHaveAttribute('data-testid', 'value-full-screen-editor')
    expect(screen.getByRole('button', { name: 'Body action' })).toBeInTheDocument()
  })

  it('should never close on a click outside', async () => {
    const onOpenChange = jest.fn()
    const { baseElement, userEvent } = renderFrame(onOpenChange)
    await screen.findByRole('dialog')
    await nextTick()

    const overlay = baseElement.querySelector('.bg-background-overlay')
    expect(overlay).not.toBeNull()
    await userEvent.click(overlay as Element)
    await nextTick()

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('should call onOpenChange(false) when clicking the close cross', async () => {
    const onOpenChange = jest.fn()
    const { userEvent } = renderFrame(onOpenChange)

    await userEvent.click(await screen.findByRole('button', { name: 'Close fullscreen editor' }))

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should call onOpenChange(false) when pressing Escape', async () => {
    const onOpenChange = jest.fn()
    const { userEvent } = renderFrame(onOpenChange)
    await screen.findByRole('dialog')

    await userEvent.keyboard('{Escape}')

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
