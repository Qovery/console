import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import selectEvent from 'react-select-event'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ServiceSourceSetting } from './service-source-setting'

describe('ServiceSourceSetting', () => {
  it('should show the selected source', () => {
    renderWithProviders(
      wrapWithReactHookForm(<ServiceSourceSetting />, { defaultValues: { serviceType: 'APPLICATION' } })
    )

    expect(screen.getByLabelText('Application source')).toBeEnabled()
    expect(screen.getByText('Git provider')).toBeInTheDocument()
    expect(screen.queryByText('Container Registry')).not.toBeInTheDocument()
  })

  it('should let the user pick the other source', async () => {
    renderWithProviders(
      wrapWithReactHookForm(<ServiceSourceSetting />, { defaultValues: { serviceType: 'APPLICATION' } })
    )

    await selectEvent.select(screen.getByLabelText('Application source'), 'Container Registry', {
      container: document.body,
    })

    expect(screen.getByText('Container Registry')).toBeInTheDocument()
    expect(screen.queryByText('Git provider')).not.toBeInTheDocument()
  })

  it('should tell its parent when the source changes', async () => {
    const onChange = jest.fn()
    renderWithProviders(
      wrapWithReactHookForm(<ServiceSourceSetting onChange={onChange} />, {
        defaultValues: { serviceType: 'APPLICATION' },
      })
    )
    expect(onChange).not.toHaveBeenCalled()

    await selectEvent.select(screen.getByLabelText('Application source'), 'Container Registry', {
      container: document.body,
    })

    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('should not report a change when the selected source is picked again', async () => {
    const onChange = jest.fn()
    const { userEvent } = renderWithProviders(
      wrapWithReactHookForm(<ServiceSourceSetting onChange={onChange} />, {
        defaultValues: { serviceType: 'APPLICATION' },
      })
    )

    await userEvent.click(screen.getByLabelText('Application source'))
    await userEvent.click(screen.getByRole('option', { name: 'Git provider' }))

    expect(screen.getByText('Git provider')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('should lock the source when disabled', () => {
    renderWithProviders(
      wrapWithReactHookForm(<ServiceSourceSetting disabled />, { defaultValues: { serviceType: 'APPLICATION' } })
    )

    expect(screen.getByLabelText('Application source')).toBeDisabled()
  })
})
