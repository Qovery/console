import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { JobTypeSetting } from './step-general'

describe('JobTypeSetting', () => {
  it('asks when the job runs, and switches the job type', async () => {
    const onChange = jest.fn()
    const { userEvent } = renderWithProviders(<JobTypeSetting jobType="CRON" onChange={onChange} isKedaEnabled />)

    expect(screen.getByRole('radiogroup', { name: 'When should this job run?' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /On a schedule \(Cron\)/ })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: /On queue or metric activity \(KEDA\)/ }))
    expect(onChange).toHaveBeenCalledWith('KEDA')

    await userEvent.click(screen.getByRole('radio', { name: /On environment changes \(Lifecycle\)/ }))
    expect(onChange).toHaveBeenCalledWith('LIFECYCLE')
    expect(screen.queryByText('Enable KEDA on this cluster to use this option.')).not.toBeInTheDocument()
  })

  it('keeps KEDA visible but disabled, with a hint, on a cluster without KEDA', async () => {
    const onChange = jest.fn()
    const { userEvent } = renderWithProviders(
      <JobTypeSetting jobType="CRON" onChange={onChange} isKedaEnabled={false} />
    )

    const keda = screen.getByRole('radio', { name: /On queue or metric activity \(KEDA\)/ })
    expect(keda).toBeDisabled()
    expect(keda).toHaveAccessibleDescription('Enable KEDA on this cluster to use this option.')

    await userEvent.click(keda)
    expect(onChange).not.toHaveBeenCalled()
  })
})
