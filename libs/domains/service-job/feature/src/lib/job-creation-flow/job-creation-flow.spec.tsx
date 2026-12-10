import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { JobCreationFlow, getJobCreationSteps, useJobCreateContext } from './job-creation-flow'

const mockNavigate = jest.fn()
let mockSearch: Record<string, string> = {}

jest.mock('@qovery/shared/assistant/feature', () => ({
  AssistantTrigger: () => null,
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({
    organizationId: 'org-1',
    projectId: 'proj-1',
    environmentId: 'env-1',
  }),
  useNavigate: () => mockNavigate,
  useSearch: () => mockSearch,
}))

const FLOW_URL = '/organization/org-1/project/proj-1/environment/env-1/service/create/job'

function ContextConsumer() {
  const {
    currentStep,
    setCurrentStep,
    jobURL,
    resourcesData,
    dockerfileForm,
    variableData,
    jobType,
    setJobType,
    isJobTypeSelectable,
    setSourceType,
    configureData,
    setConfigureData,
  } = useJobCreateContext()

  return (
    <>
      <div data-testid="context-consumer">
        step={currentStep} url={jobURL} memory={resourcesData?.memory} cpu={resourcesData?.cpu} dockerfileSource=
        {dockerfileForm.getValues('dockerfile_source')} variablesCount={variableData?.variables.length} jobType=
        {jobType} selectable={String(isJobTypeSelectable)} configured={String(configureData !== undefined)}
      </div>
      <button type="button" onClick={() => setConfigureData({ nb_restarts: 0, max_duration: 300 })}>
        configure
      </button>
      <button type="button" onClick={() => setJobType('KEDA')}>
        KEDA
      </button>
      <button type="button" onClick={() => setJobType('LIFECYCLE')}>
        LIFECYCLE
      </button>
      <button type="button" onClick={() => setSourceType('CONTAINER')}>
        container
      </button>
      <button type="button" onClick={() => setCurrentStep('resources')}>
        resources
      </button>
    </>
  )
}

describe('JobCreationFlow', () => {
  beforeEach(() => {
    mockSearch = {}
  })

  it('renders and provides job creation context with default values', () => {
    renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL}>
        <ContextConsumer />
      </JobCreationFlow>
    )

    const context = screen.getByTestId('context-consumer')
    expect(screen.getByText('Create new job')).toBeInTheDocument()
    expect(context).toHaveTextContent('step=general')
    expect(context).toHaveTextContent(`url=${FLOW_URL}`)
    expect(context).toHaveTextContent('memory=512')
    expect(context).toHaveTextContent('cpu=500')
    expect(context).toHaveTextContent('dockerfileSource=GIT_REPOSITORY')
    expect(context).toHaveTextContent('variablesCount=0')
    // The Job card starts with a schedule
    expect(context).toHaveTextContent('jobType=CRON')
    expect(context).toHaveTextContent('selectable=true')
  })

  it('opens with the job type of a link to the former flows, but never KEDA on a cluster without it', () => {
    const { unmount } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL} defaultJobType="LIFECYCLE">
        <ContextConsumer />
      </JobCreationFlow>
    )
    expect(screen.getByTestId('context-consumer')).toHaveTextContent('jobType=LIFECYCLE')
    unmount()

    renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL} defaultJobType="KEDA">
        <ContextConsumer />
      </JobCreationFlow>
    )
    expect(screen.getByTestId('context-consumer')).toHaveTextContent('jobType=CRON')
  })

  it('sets up a lifecycle job from a template, without asking for its type', () => {
    mockSearch = { template: 'unknown-template' }
    renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL}>
        <ContextConsumer />
      </JobCreationFlow>
    )

    const context = screen.getByTestId('context-consumer')
    expect(context).toHaveTextContent('jobType=LIFECYCLE')
    expect(context).toHaveTextContent('selectable=false')
  })

  it('switches the job type and starts the configuration step again', async () => {
    const { userEvent } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL} isKedaEnabled>
        <ContextConsumer />
      </JobCreationFlow>
    )
    const context = screen.getByTestId('context-consumer')

    await userEvent.click(screen.getByRole('button', { name: 'configure' }))
    expect(context).toHaveTextContent('configured=true')

    await userEvent.click(screen.getByRole('button', { name: 'KEDA' }))
    expect(context).toHaveTextContent('jobType=KEDA')
    expect(context).toHaveTextContent('configured=false')
  })

  it('counts only the steps the job goes through', async () => {
    const { userEvent } = renderWithProviders(
      <JobCreationFlow creationFlowUrl={FLOW_URL} isKedaEnabled>
        <ContextConsumer />
      </JobCreationFlow>
    )
    await userEvent.click(screen.getByRole('button', { name: 'resources' }))
    // A scheduled job has no Dockerfile step
    expect(screen.getByText('3/5')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'LIFECYCLE' }))
    expect(screen.getByText('4/6')).toBeInTheDocument()

    // Nor does a lifecycle job run from a container image
    await userEvent.click(screen.getByRole('button', { name: 'container' }))
    expect(screen.getByText('3/5')).toBeInTheDocument()
  })
})

describe('getJobCreationSteps', () => {
  it('has a Dockerfile step only for a lifecycle job built from Git', () => {
    const keys = (...args: Parameters<typeof getJobCreationSteps>) => getJobCreationSteps(...args).map(({ key }) => key)

    expect(keys('CRON', 'APPLICATION')).toEqual(['general', 'configure', 'resources', 'variables', 'summary'])
    expect(keys('KEDA', 'APPLICATION')).toEqual(['general', 'configure', 'resources', 'variables', 'summary'])
    expect(keys('LIFECYCLE', 'APPLICATION')).toEqual([
      'general',
      'dockerfile',
      'configure',
      'resources',
      'variables',
      'summary',
    ])
    expect(keys('LIFECYCLE', 'CONTAINER')).toEqual(['general', 'configure', 'resources', 'variables', 'summary'])
  })
})
