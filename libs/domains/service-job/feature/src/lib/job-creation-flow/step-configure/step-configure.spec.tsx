import { useEffect } from 'react'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { JobCreationFlow, useJobCreateContext } from '../job-creation-flow'
import { StepConfigure } from './step-configure'

// The user picked KEDA on the general step of the Job card
function KedaStepConfigure() {
  const { jobType, setJobType } = useJobCreateContext()
  useEffect(() => setJobType('KEDA'), [setJobType])
  return jobType === 'KEDA' ? <StepConfigure /> : null
}

let mockPathname = '/'

// The Monaco code editor doesn't run in jsdom: a textarea stands in for the scaler configuration
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  CodeEditor: ({ value, onChange }: { value?: string; onChange?: (value?: string) => void }) => (
    <textarea data-testid="code-editor" value={value} onChange={(event) => onChange?.(event.target.value)} />
  ),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({
    organizationId: 'org-1',
    projectId: 'proj-1',
    environmentId: 'env-1',
  }),
  useNavigate: () => jest.fn(),
  useSearch: () => jest.fn(),
  useLocation: () => ({ pathname: mockPathname, search: '' }),
}))

describe('Configure', () => {
  beforeEach(() => {
    mockPathname = '/'
  })

  it('should render successfully', async () => {
    const { baseElement } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={mockPathname}>
        <StepConfigure />
      </JobCreationFlow>
    )
    expect(baseElement).toBeTruthy()
    expect(await screen.findByRole('button', { name: /Continue/i })).toBeInTheDocument()
  })

  it('for a cron job, with these defaultValues submit button should be enabled', async () => {
    mockPathname = '/cron'

    const { userEvent } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={mockPathname}>
        <StepConfigure />
      </JobCreationFlow>
    )

    const submitButton = await screen.findByRole('button', { name: /Continue/i })
    expect(submitButton).toBeInTheDocument()

    const scheduleInput = await screen.findByLabelText('Schedule - Cron expression')
    await userEvent.type(scheduleInput, '0 0 * * *')

    const nbRestartsInput = screen.getByLabelText('Number of restarts')
    await userEvent.clear(nbRestartsInput)
    await userEvent.type(nbRestartsInput, '0')

    const maxDurationInput = screen.getByLabelText('Max duration in seconds')
    await userEvent.clear(maxDurationInput)
    await userEvent.type(maxDurationInput, '300')

    await waitFor(() => {
      expect(submitButton).toBeEnabled()
    })
  })

  it('for a KEDA job, should show the KEDA settings and need a scaler with a type and a configuration to continue', async () => {
    mockPathname = '/job/configure'

    const { userEvent } = renderWithProviders(
      <JobCreationFlow creationFlowUrl="/job" isKedaEnabled>
        <KedaStepConfigure />
      </JobCreationFlow>
    )

    expect(await screen.findByLabelText('Max parallel jobs')).toBeInTheDocument()
    expect(screen.queryByLabelText('Schedule - Cron expression')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Run this job')).not.toBeInTheDocument()

    const nbRestartsInput = screen.getByLabelText('Number of restarts')
    await userEvent.clear(nbRestartsInput)
    await userEvent.type(nbRestartsInput, '0')
    const maxDurationInput = screen.getByLabelText('Max duration in seconds')
    await userEvent.clear(maxDurationInput)
    await userEvent.type(maxDurationInput, '300')

    const submitButton = screen.getByRole('button', { name: /Continue/i })
    expect(submitButton).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Add scaler' }))
    await userEvent.type(screen.getByLabelText('Scaler Type'), 'aws-sqs-queue')
    // A type without a configuration is not enough
    expect(submitButton).toBeDisabled()

    await userEvent.type(screen.getAllByTestId('code-editor')[0], 'metadata: {{}}')
    await waitFor(() => {
      expect(submitButton).toBeEnabled()
    })
  })

  it('for a lifecycle job, should have at least one of three event check to be valid', async () => {
    const { userEvent } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={mockPathname} defaultJobType="LIFECYCLE">
        <StepConfigure />
      </JobCreationFlow>
    )

    const submitButton = await screen.findByRole('button', { name: /Continue/i })
    expect(submitButton).toBeInTheDocument()

    const checkbox = screen.getByLabelText('Deploy')
    await userEvent.click(checkbox)

    await waitFor(() => {
      expect(submitButton).toBeEnabled()
    })
  })
})
