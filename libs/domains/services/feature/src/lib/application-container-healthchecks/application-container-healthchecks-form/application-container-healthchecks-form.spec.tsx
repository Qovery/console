import { FormProvider, useForm } from 'react-hook-form'
import { ProbeTypeEnum } from '@qovery/shared/enums'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ApplicationContainerHealthchecksForm } from './application-container-healthchecks-form'

function Wrapper({
  startupType = ProbeTypeEnum.NONE,
  onSubmit = jest.fn(),
}: {
  startupType?: ProbeTypeEnum
  onSubmit?: () => void
}) {
  const methods = useForm({
    mode: 'onChange',
    defaultValues: {
      startup_probe: {
        current_type: startupType,
      },
      liveness_probe: {
        current_type: ProbeTypeEnum.TCP,
      },
      readiness_probe: {
        current_type: ProbeTypeEnum.HTTP,
        type: {
          http: {
            path: '/',
          },
        },
      },
    },
  })

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <ApplicationContainerHealthchecksForm ports={[8080]} />
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  )
}

describe('ApplicationContainerHealthchecksForm', () => {
  it('renders probe fields', () => {
    renderWithProviders(<Wrapper />)

    expect(screen.getByText('Liveness')).toBeInTheDocument()
    expect(screen.getByTestId('input-liveness-probe-port')).toBeInTheDocument()
    expect(screen.getByTestId('input-readiness-probe-path')).toBeInTheDocument()
  })

  it('renders a startup column without startup fields when no startup probe is selected', () => {
    renderWithProviders(<Wrapper />)

    expect(screen.getByText('Startup')).toBeInTheDocument()
    expect(screen.getByTestId('input-startup-probe-current-type')).toBeInTheDocument()
    expect(screen.queryByTestId('input-startup-probe-port')).not.toBeInTheDocument()
    expect(screen.queryByTestId('input-startup-probe-delay')).not.toBeInTheDocument()
  })

  it('renders the startup probe fields of the selected type', () => {
    renderWithProviders(<Wrapper startupType={ProbeTypeEnum.EXEC} />)

    expect(screen.getByTestId('input-startup-probe-command')).toBeInTheDocument()
    expect(screen.getByTestId('input-startup-probe-fail-threshold')).toBeInTheDocument()
    expect(screen.queryByTestId('input-startup-probe-port')).not.toBeInTheDocument()
  })

  it.each(['', '   ', '[]', '[""]', '["  ", "arg"]'])('requires an executable for command "%s"', async (value) => {
    const onSubmit = jest.fn()
    const { userEvent } = renderWithProviders(<Wrapper startupType={ProbeTypeEnum.EXEC} onSubmit={onSubmit} />)
    const input = screen.getByTestId('input-startup-probe-command')
    const save = screen.getByRole('button', { name: 'Save' })

    if (value) {
      await userEvent.click(input)
      await userEvent.paste(value)
    }
    await userEvent.click(save)

    expect(await screen.findByText('Command is required.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.clear(input)
    await userEvent.type(input, 'true')
    await userEvent.click(save)

    expect(screen.queryByText('Command is required.')).not.toBeInTheDocument()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it.each(['liveness', 'readiness', 'startup'])(
    'blocks malformed JSON until the %s exec command is corrected',
    async (probe) => {
      const onSubmit = jest.fn()
      const { userEvent } = renderWithProviders(<Wrapper onSubmit={onSubmit} />)
      await userEvent.selectOptions(screen.getByTestId(`input-${probe}-probe-current-type`), ProbeTypeEnum.EXEC)
      const input = screen.getByTestId(`input-${probe}-probe-command`)
      const save = screen.getByRole('button', { name: 'Save' })

      await userEvent.click(input)
      await userEvent.paste('["cat", "/tmp/healthy"')
      await userEvent.click(save)

      expect(await screen.findByText('Enter a valid JSON array of strings.')).toBeInTheDocument()
      expect(onSubmit).not.toHaveBeenCalled()

      await userEvent.clear(input)
      await userEvent.type(input, 'cat "/tmp/health check"')
      await userEvent.click(save)

      expect(screen.queryByText('Enter a valid JSON array of strings.')).not.toBeInTheDocument()
      expect(onSubmit).toHaveBeenCalledTimes(1)
    }
  )
})
