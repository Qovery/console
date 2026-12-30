import { type BlueprintStackListDeployment, type BlueprintStackListItem } from 'qovery-typescript-axios'
import { type ReactNode, useState } from 'react'
import { gitContainerFactoryMock, terraformFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { ServiceList, type ServiceListProps } from './service-list'

let mockDeploymentStagesData: unknown = undefined
let mockServicesData: unknown = undefined
let mockStaticFrontendFlag: boolean | undefined = undefined
let mockStacksData: BlueprintStackListItem[] = []
let mockStacksFailed = false
const mockDeployStack = jest.fn()
const mockDeployAllServices = jest.fn()
const mockDeleteStack = jest.fn()
const mockUseBlueprintCatalog = jest.fn()
const mockBlueprintReads: boolean[] = []
let mockBlueprintReadFails = false
const mockBlueprintRefetch = jest.fn()
const mockCopyToClipboard = jest.fn()

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useCopyToClipboard: () => [undefined, mockCopyToClipboard],
}))

jest.mock('posthog-js/react', () => ({
  ...jest.requireActual('posthog-js/react'),
  useFeatureFlagEnabled: (flag: string) => (flag === 'static-frontend' ? mockStaticFrontendFlag : undefined),
}))

jest.mock('../hooks/use-stacks/use-stacks', () => ({
  ...jest.requireActual('../hooks/use-stacks/use-stacks'),
  useStacks: ({ enabled }: { enabled: boolean }) => ({
    data: enabled ? mockStacksData : [],
    isError: enabled && mockStacksFailed,
  }),
}))

jest.mock('../hooks/use-deploy-stack/use-deploy-stack', () => ({
  useDeployStack: () => ({ mutate: mockDeployStack, mutateAsync: mockDeployStack }),
}))

jest.mock('../hooks/use-deploy-all-services/use-deploy-all-services', () => ({
  useDeployAllServices: () => ({ mutateAsync: mockDeployAllServices }),
}))

jest.mock('../hooks/use-delete-stack/use-delete-stack', () => ({
  useDeleteStack: () => ({ mutateAsync: mockDeleteStack }),
}))

jest.mock('../hooks/use-blueprint-catalog/use-blueprint-catalog', () => ({
  useBlueprintCatalog: (props: unknown) => mockUseBlueprintCatalog(props),
}))

jest.mock('../hooks/use-blueprint/use-blueprint', () => ({
  useBlueprint: ({ enabled }: { enabled: boolean }) => {
    mockBlueprintReads.push(enabled)
    return {
      data:
        enabled && !mockBlueprintReadFails
          ? { latest_deployment: { error_message: 'AccessDenied: s3:PutObject on the site bucket' } }
          : undefined,
      isFetching: false,
      isError: enabled && mockBlueprintReadFails,
      refetch: mockBlueprintRefetch,
    }
  },
}))
jest.mock('../hooks/use-list-deployment-stages/use-list-deployment-stages', () => ({
  useListDeploymentStages: () => ({ data: mockDeploymentStagesData }),
}))

jest.mock('../hooks/use-services/use-services', () => ({
  useServices: () => ({
    data: mockServicesData ?? [
      {
        id: '037c9e87-e098-4970-8b1f-9a5ffe9e4b89',
        created_at: '2023-10-25T09:00:13.39717Z',
        updated_at: '2023-11-07T14:59:35.236987Z',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        auto_preview: true,
        maximum_cpu: 3560,
        maximum_memory: 15411,
        name: 'FRONT-END',
        description: '',
        build_mode: 'DOCKER',
        dockerfile_path: 'Dockerfile',
        arguments: [],
        entrypoint: '',
        cpu: 60,
        memory: 51,
        min_running_instances: 2,
        max_running_instances: 5,
        storage: [],
        ports: [
          {
            internal_port: 80,
            external_port: 443,
            publicly_accessible: true,
            is_default: true,
            protocol: 'HTTP',
            name: 'p80',
            id: '58ed34d3-96f4-4ae0-b7c9-42a39e309b42',
          },
        ],
        healthchecks: {
          readiness_probe: {
            type: {
              tcp: {
                host: null,
                port: 80,
              },
              http: null,
              exec: null,
              grpc: null,
            },
            initial_delay_seconds: 30,
            period_seconds: 10,
            timeout_seconds: 1,
            success_threshold: 1,
            failure_threshold: 3,
          },
          liveness_probe: {
            type: {
              tcp: {
                host: null,
                port: 80,
              },
              http: null,
              exec: null,
              grpc: null,
            },
            initial_delay_seconds: 30,
            period_seconds: 10,
            timeout_seconds: 5,
            success_threshold: 1,
            failure_threshold: 3,
          },
        },
        git_repository: {
          has_access: true,
          deployed_commit_id: '2f7444836bb506dc0a4eaade5e4d41906ff7a125',
          deployed_commit_date: '2023-10-25T09:27:38.683105Z',
          deployed_commit_contributor: 'TAGS_NOT_IMPLEMENTED',
          deployed_commit_tag: 'TAGS_NOT_IMPLEMENTED',
          provider: 'GITHUB',
          owner: 'acarranoqovery',
          url: 'https://github.com/acarranoqovery/javascript-tetris.git',
          name: 'acarranoqovery/javascript-tetris',
          branch: 'master',
          root_path: '/',
          git_token_id: null,
          git_token_name: null,
        },
        auto_deploy: false,
        service_type: 'APPLICATION',
        serviceType: 'APPLICATION',
        runningStatus: {
          stateLabel: 'Stopped',
        },
        deploymentStatus: {
          id: '037c9e87-e098-4970-8b1f-9a5ffe9e4b89',
          state: 'STOPPED',
          service_deployment_status: 'UP_TO_DATE',
          last_deployment_date: '2023-10-25T10:13:49.067185Z',
          is_part_last_deployment: false,
          steps: null,
          stateLabel: 'Stopped',
          execution_id: 'exec-1',
        },
      },
      {
        id: '04308de2-af27-405f-9e95-570fa94ed577',
        created_at: '2023-10-25T09:13:34.703734Z',
        updated_at: '2023-10-25T10:02:11.563876Z',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        registry: {
          id: 'dce719f0-f75c-4eba-a857-0a55ecfd0f36',
          name: 'DockerHub Public',
          url: 'https://docker.io',
          kind: 'DOCKER_HUB',
        },
        image_name: 'stefanprodan/podinfo',
        tag: '6.5.2',
        arguments: [],
        entrypoint: '',
        auto_preview: true,
        maximum_cpu: 16000,
        maximum_memory: 16384,
        name: 'back-end-A',
        description: '',
        cpu: 49,
        memory: 512,
        min_running_instances: 1,
        max_running_instances: 2,
        storage: [],
        ports: [
          {
            internal_port: 9898,
            external_port: null,
            publicly_accessible: false,
            is_default: true,
            protocol: 'HTTP',
            name: 'p9898',
            id: '2d70a00b-68ad-4046-991c-eda7955d1ca0',
          },
        ],
        healthchecks: {
          readiness_probe: {
            type: {
              tcp: {
                host: null,
                port: 9898,
              },
              http: null,
              exec: null,
              grpc: null,
            },
            initial_delay_seconds: 30,
            period_seconds: 10,
            timeout_seconds: 1,
            success_threshold: 1,
            failure_threshold: 3,
          },
          liveness_probe: {
            type: {
              tcp: {
                host: null,
                port: 9898,
              },
              http: null,
              exec: null,
              grpc: null,
            },
            initial_delay_seconds: 30,
            period_seconds: 10,
            timeout_seconds: 5,
            success_threshold: 1,
            failure_threshold: 3,
          },
        },
        auto_deploy: true,
        service_type: 'CONTAINER',
        serviceType: 'CONTAINER',
        runningStatus: {
          stateLabel: 'Stopped',
        },
        deploymentStatus: {
          id: '04308de2-af27-405f-9e95-570fa94ed577',
          state: 'STOPPED',
          service_deployment_status: 'UP_TO_DATE',
          last_deployment_date: '2023-10-25T10:14:08.195400Z',
          is_part_last_deployment: false,
          steps: null,
          stateLabel: 'Stopped',
        },
      },
      {
        id: 'ebd8be35-d7a2-4d4f-ad82-de4378a83ef4',
        created_at: '2023-10-25T09:41:45.64201Z',
        updated_at: '2023-10-25T10:02:11.46764Z',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        name: 'CRONJOB',
        description: '',
        auto_preview: true,
        cpu: 50,
        memory: 51,
        max_nb_restart: 0,
        max_duration_seconds: 300,
        port: null,
        source: {
          docker: {
            git_repository: {
              has_access: true,
              deployed_commit_id: '10ad354df8d25a2c818a927eabbf6290079eb1a8',
              deployed_commit_date: '2023-10-25T09:41:45.645279Z',
              deployed_commit_contributor: 'TAGS_NOT_IMPLEMENTED',
              deployed_commit_tag: 'TAGS_NOT_IMPLEMENTED',
              provider: 'GITHUB',
              owner: 'acarranoqovery',
              url: 'https://github.com/acarranoqovery/test_script.git',
              name: 'acarranoqovery/test_script',
              branch: 'main',
              root_path: '/',
              git_token_id: null,
              git_token_name: null,
            },
            dockerfile_path: 'Dockerfile',
          },
        },
        job_type: 'CRON',
        schedule: {
          cronjob: {
            arguments: ['python', 'cronjob.py'],
            scheduled_at: '* * * * *',
            timezone: 'Etc/UTC',
          },
        },
        maximum_cpu: 16000,
        maximum_memory: 16384,
        auto_deploy: true,
        healthchecks: {
          readiness_probe: null,
          liveness_probe: null,
        },
        service_type: 'JOB',
        serviceType: 'JOB',
        runningStatus: {
          stateLabel: 'Stopped',
        },
        deploymentStatus: {
          id: 'ebd8be35-d7a2-4d4f-ad82-de4378a83ef4',
          state: 'STOPPED',
          service_deployment_status: 'UP_TO_DATE',
          last_deployment_date: '2023-10-25T10:14:02.510717Z',
          is_part_last_deployment: false,
          steps: null,
          stateLabel: 'Stopped',
        },
      },
      {
        id: '33962e52-7883-42fd-8613-85e04229a9b6',
        created_at: '2023-10-25T09:54:12.919499Z',
        updated_at: '2023-10-25T10:02:11.546463Z',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        name: 'seed_script',
        description: '',
        auto_preview: true,
        cpu: 500,
        memory: 512,
        max_nb_restart: 0,
        max_duration_seconds: 300,
        port: null,
        source: {
          docker: {
            git_repository: {
              has_access: true,
              deployed_commit_id: '10ad354df8d25a2c818a927eabbf6290079eb1a8',
              deployed_commit_date: '2023-10-25T09:54:12.924016Z',
              deployed_commit_contributor: 'TAGS_NOT_IMPLEMENTED',
              deployed_commit_tag: 'TAGS_NOT_IMPLEMENTED',
              provider: 'GITHUB',
              owner: 'acarranoqovery',
              url: 'https://github.com/acarranoqovery/test_script.git',
              name: 'acarranoqovery/test_script',
              branch: 'main',
              root_path: '/',
              git_token_id: null,
              git_token_name: null,
            },
            dockerfile_path: 'Dockerfile',
          },
        },
        job_type: 'LIFECYCLE',
        schedule: {
          on_start: {
            arguments: ['job.py'],
            entrypoint: 'python',
          },
        },
        maximum_cpu: 16000,
        maximum_memory: 16384,
        auto_deploy: true,
        healthchecks: {
          readiness_probe: null,
          liveness_probe: null,
        },
        service_type: 'JOB',
        serviceType: 'JOB',
        runningStatus: {
          stateLabel: 'Stopped',
        },
        deploymentStatus: {
          id: '33962e52-7883-42fd-8613-85e04229a9b6',
          state: 'READY',
          service_deployment_status: 'UP_TO_DATE',
          last_deployment_date: '2023-10-25T10:14:16.632050Z',
          is_part_last_deployment: false,
          steps: null,
          stateLabel: 'Never deployed',
        },
      },
      {
        id: 'argocd-service-id',
        name: 'ARGOCD APP',
        description: '',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        service_type: 'ARGOCD_APP',
        serviceType: 'ARGOCD_APP',
        icon_uri: 'app://qovery-console/argocd',
      },
    ],
  }),
}))

jest.mock('../hooks/use-commits/use-commits', () => ({
  useCommits: () => ({
    data: [
      {
        created_at: '2023-09-28T06:42:32Z',
        git_commit_id: 'ddd1cee35762e9b4bb95633c22193393ca3bb384',
        message: 'refactor(ui): rename legacy button props (#863)',
        tag: 'staging',
        author_name: 'GitHub',
        author_avatar_url: 'https://avatars.githubusercontent.com/u/19864447?v=4',
        commit_page_url: 'https://github.com/Qovery/console/commit/ddd1cee35762e9b4bb95633c22193393ca3bb384',
      },
      {
        created_at: '2023-09-27T14:58:59Z',
        git_commit_id: '136b77f8a57026d1f4760edc84dc8999a5334f97',
        message: 'refactor(ui): rename legacy button types (#862)',
        tag: 'staging',
        author_name: 'GitHub',
        author_avatar_url: 'https://avatars.githubusercontent.com/u/19864447?v=4',
        commit_page_url: 'https://github.com/Qovery/console/commit/136b77f8a57026d1f4760edc84dc8999a5334f97',
      },
    ],
    isLoading: false,
    error: null,
  }),
}))

jest.mock('../hooks/use-service-type/use-service-type', () => ({
  useServiceType: () => ({
    data: 'APPLICATION',
  }),
}))

jest.mock('../hooks/use-environment-links/use-environment-links', () => ({
  useEnvironmentLinks: () => ({
    data: [
      {
        url: 'https://qovery.com',
        internal_port: 8080,
        service_id: '037c9e87-e098-4970-8b1f-9a5ffe9e4b89',
        is_default: true,
        is_qovery_domain: true,
      },
    ],
  }),
}))

jest.mock('../service-actions/service-actions', () => ({
  ServiceActions: ({ serviceId }: { serviceId: string }) => <div>Actions for {serviceId}</div>,
}))

const mockNavigate = jest.fn()
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({ buildLocation: () => ({ href: '/' }) }),
  useParams: () => ({}),
  Link: ({
    children,
    to,
    params,
    ...props
  }: {
    children?: ReactNode
    to: string
    params: Record<string, string>
    [key: string]: unknown
  }) => (
    <a href={to.replace(/\$(\w+)/g, (_, name: string) => params[name])} {...props}>
      {children}
    </a>
  ),
}))

const serviceListProps: ServiceListProps = {
  environment: {
    id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
    created_at: '2023-10-25T08:52:25.777048Z',
    updated_at: '2023-10-25T08:52:25.77705Z',
    name: 'production',
    organization: {
      id: '1',
    },
    project: {
      id: 'cf021d82-2c5e-41de-96eb-eb69c022eddc',
    },
    cloud_provider: {
      provider: 'AWS',
      cluster: 'eu-west-3',
    },
    mode: 'PRODUCTION',
    cluster_id: 'c531a994-603f-4edf-86cd-bdaea66a46a9',
    cluster_name: 'Undeletable_cluster',
  },
}

const stackDeployment = (overrides: Partial<BlueprintStackListDeployment> = {}): BlueprintStackListDeployment => ({
  id: 'stack-deployment',
  execution_id: `${serviceListProps.environment.id}-42`,
  status: 'RUNNING',
  phase: 'DEPLOYING_STAGES',
  failed_member: null,
  started_at: '2023-11-13T11:20:00Z',
  terminated_at: '2023-11-13T11:22:00Z',
  ...overrides,
})

const [bucket, cdn, invoicesQueue] = terraformFactoryMock(3).map((service, index) => ({
  ...service,
  id: ['bucket-id', 'cdn-id', 'queue-id'][index],
  name: ['qovery-website-bucket', 'qovery-website-cdn', 'invoices-queue'][index],
  runningStatus: { state: 'ERROR' },
}))
const api = { ...gitContainerFactoryMock(1)[0], name: 'api', runningStatus: { state: 'RUNNING' } }

const websiteStack = (overrides: Partial<BlueprintStackListItem> = {}): BlueprintStackListItem => ({
  id: 'website-id',
  name: 'Qovery Website',
  icon_uri: 'app://qovery-console/cloudfront',
  tag: 'AWS/static-frontend/default/1.0.0',
  members: [
    {
      stage: 'storage',
      service_type: 'TERRAFORM',
      service_id: bucket.id,
      blueprint_id: 'bucket-blueprint',
      tag: 'AWS/s3/default/1.5.0',
      status: 'DEPLOYED',
    },
    {
      stage: 'cdn',
      service_type: 'TERRAFORM',
      service_id: cdn.id,
      blueprint_id: 'cdn-blueprint',
      tag: 'AWS/cloudfront/default/1.0.0',
      status: 'DEPLOYED',
    },
    {
      stage: 'site',
      service_type: 'PUBLISHER',
      service_id: 'publisher-id',
      blueprint_id: null,
      tag: null,
      status: null,
    },
  ],
  latest_deployment: stackDeployment(),
  site: {
    url: 'https://d111111abcdef8.cloudfront.net',
    source: {
      provider: 'GITHUB',
      name: 'qovery/website',
      url: 'https://github.com/qovery/website',
      branch: 'main',
      commit_id: 'a41f9c2d0e8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f',
      commit_message: 'Update the home page headline\n\nLonger body',
      commit_author_name: 'Maya Chen',
      commit_author_avatar_url: null,
      commit_page_url: 'https://github.com/qovery/website/commit/a41f9c2',
    },
  },
  ...overrides,
})

const invoicesStack: BlueprintStackListItem = {
  id: 'invoices-id',
  name: 'invoices',
  icon_uri: 'app://qovery-console/unknown',
  tag: 'AWS/invoices/default/1.6.0',
  members: [
    {
      stage: 'queue',
      service_type: 'TERRAFORM',
      service_id: invoicesQueue.id,
      blueprint_id: 'queue-blueprint',
      tag: 'AWS/sqs/default/2.1.0',
      status: 'DEPLOYED',
    },
    {
      stage: 'worker',
      service_type: 'HELM',
      service_id: null,
      blueprint_id: 'worker-blueprint',
      tag: null,
      status: null,
    },
    {
      stage: 'db',
      service_type: 'TERRAFORM',
      service_id: 'unlisted-id',
      blueprint_id: 'db-blueprint',
      tag: null,
      status: null,
    },
  ],
  latest_deployment: stackDeployment(),
  site: null,
}

describe('ServiceList', () => {
  beforeEach(() => {
    mockNavigate.mockClear()
    mockDeploymentStagesData = undefined
    mockServicesData = undefined
    mockStaticFrontendFlag = undefined
    mockStacksData = []
    mockStacksFailed = false
    mockDeployStack.mockReset()
    mockDeployAllServices.mockReset()
    mockDeleteStack.mockClear()
    mockUseBlueprintCatalog.mockReset().mockReturnValue({ data: undefined })
    mockBlueprintReads.length = 0
    mockBlueprintReadFails = false
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<ServiceList {...serviceListProps} />)
    expect(baseElement).toBeTruthy()
  })
  it('should match snapshot', () => {
    const now = new Date('2023-11-13T12:00:00Z')
    jest.useFakeTimers()
    jest.setSystemTime(now)
    const { container } = renderWithProviders(<ServiceList {...serviceListProps} />)
    expect(container).toMatchSnapshot()
    jest.useRealTimers()
  })

  it('should display all services', () => {
    renderWithProviders(<ServiceList {...serviceListProps} />)
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(5)
  })

  it('sorts services by last operation and clears the sort on the third click', async () => {
    const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
    const lastOperationHeader = screen.getByRole('columnheader', { name: 'Last operation' })
    const getServiceNames = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent?.match(/FRONT-END|back-end-A|CRONJOB|seed_script/)?.[0])

    expect(lastOperationHeader.querySelector('.fa-arrow-down, .fa-arrow-up')).not.toBeInTheDocument()
    expect(lastOperationHeader).toHaveAttribute('aria-sort', 'none')
    expect(getServiceNames()).toEqual(['FRONT-END', 'back-end-A', 'CRONJOB', 'seed_script'])

    await userEvent.click(screen.getByRole('button', { name: 'Last operation' }))
    expect(getServiceNames()).toEqual(['FRONT-END', 'CRONJOB', 'back-end-A', 'seed_script'])
    expect(lastOperationHeader.querySelector('.fa-arrow-down')).toBeInTheDocument()
    expect(lastOperationHeader).toHaveAttribute('aria-sort', 'ascending')

    await userEvent.click(screen.getByRole('button', { name: 'Last operation' }))
    expect(getServiceNames()).toEqual(['seed_script', 'back-end-A', 'CRONJOB', 'FRONT-END'])
    expect(lastOperationHeader.querySelector('.fa-arrow-up')).toBeInTheDocument()
    expect(lastOperationHeader).toHaveAttribute('aria-sort', 'descending')

    await userEvent.click(screen.getByRole('button', { name: 'Last operation' }))
    expect(getServiceNames()).toEqual(['FRONT-END', 'back-end-A', 'CRONJOB', 'seed_script'])
    expect(lastOperationHeader.querySelector('.fa-arrow-down, .fa-arrow-up')).not.toBeInTheDocument()
    expect(lastOperationHeader).toHaveAttribute('aria-sort', 'none')
  })

  it('should not display ArgoCD services', () => {
    renderWithProviders(<ServiceList {...serviceListProps} />)
    expect(screen.queryByText('ARGOCD APP')).not.toBeInTheDocument()
  })

  it('should display empty state when only ArgoCD services exist', () => {
    mockServicesData = [
      {
        id: 'argocd-service-id',
        name: 'ARGOCD APP',
        description: '',
        environment: {
          id: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        },
        service_type: 'ARGOCD_APP',
        serviceType: 'ARGOCD_APP',
        icon_uri: 'app://qovery-console/argocd',
      },
    ]

    renderWithProviders(<ServiceList {...serviceListProps} />)

    expect(screen.getByText('No service found')).toBeInTheDocument()
    expect(screen.queryByText('ARGOCD APP')).not.toBeInTheDocument()
  })

  it('should not pass agentic workflows to the standard service table', () => {
    mockServicesData = [
      {
        id: 'agentic-workflow-id',
        name: 'Review pull requests',
        service_type: 'AGENTIC_WORKFLOW',
        serviceType: 'AGENTIC_WORKFLOW',
        enabled: true,
        model: { type: 'CLAUDE' },
      },
    ]

    renderWithProviders(<ServiceList {...serviceListProps} />)

    expect(screen.getByText('No service found')).toBeInTheDocument()
    expect(screen.queryByText('Review pull requests')).not.toBeInTheDocument()
  })

  it('should render a Git container with its Git source', () => {
    mockServicesData = [{ ...gitContainerFactoryMock(1)[0], name: 'git-container' }]

    renderWithProviders(<ServiceList {...serviceListProps} />)

    expect(screen.getByText('git-container')).toBeInTheDocument()
    expect(screen.getByText('qovery/console')).toBeInTheDocument()
    expect(screen.getByText('4f3a1c2')).toBeInTheDocument()
  })

  it('should navigate to service on row click', async () => {
    const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
    const rows = screen.getAllByRole('row')
    await userEvent.click(rows[1])

    expect(mockNavigate).toHaveBeenCalledWith({
      params: {
        environmentId: '55867c71-56f9-4b4f-ab22-5904c9dbafda',
        organizationId: '1',
        projectId: 'cf021d82-2c5e-41de-96eb-eb69c022eddc',
        serviceId: '037c9e87-e098-4970-8b1f-9a5ffe9e4b89',
      },
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/overview',
    })
  })

  it('should toggle service selection when clicking the checkbox hit area', async () => {
    const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

    const checkboxes = screen.getAllByRole('checkbox')
    const serviceCheckbox = checkboxes[1]
    const checkboxHitArea = serviceCheckbox.closest('label')

    expect(serviceCheckbox).not.toBeChecked()
    expect(checkboxHitArea).toBeTruthy()

    if (!checkboxHitArea) {
      throw new Error('Expected checkbox hit area to exist.')
    }

    await userEvent.click(checkboxHitArea)

    expect(screen.getAllByRole('checkbox')[1]).toBeChecked()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('should disable checkbox for skipped services', () => {
    mockDeploymentStagesData = [
      {
        id: 'stage-1',
        name: 'Stage 1',
        deployment_order: 0,
        created_at: '',
        environment: { id: '55867c71-56f9-4b4f-ab22-5904c9dbafda' },
        services: [
          {
            id: 'ds-1',
            created_at: '',
            service_id: '037c9e87-e098-4970-8b1f-9a5ffe9e4b89',
            service_type: 'APPLICATION',
            is_skipped: true,
          },
          {
            id: 'ds-2',
            created_at: '',
            service_id: '04308de2-af27-405f-9e95-570fa94ed577',
            service_type: 'CONTAINER',
            is_skipped: false,
          },
        ],
      },
    ]

    renderWithProviders(<ServiceList {...serviceListProps} />)

    const checkboxes = screen.getAllByRole('checkbox')
    // First checkbox is the header "select all", then one per service row
    // FRONT-END (skipped) should be disabled, back-end-A should be enabled
    const skippedCheckbox = checkboxes.find((cb) => cb.hasAttribute('disabled'))
    expect(skippedCheckbox).toBeTruthy()
    expect(skippedCheckbox).toBeDisabled()

    mockDeploymentStagesData = undefined
  })

  describe('with stacks', () => {
    const originalFetch = globalThis.fetch
    beforeEach(() => {
      globalThis.fetch = jest.fn().mockResolvedValue({ ok: false })
      mockStaticFrontendFlag = true
      mockServicesData = [api, bucket, cdn, invoicesQueue]
    })

    afterEach(() => {
      globalThis.fetch = originalFetch
    })

    it('shows a frontend once, with its address, and counts it once', () => {
      mockStacksData = [websiteStack()]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.getByText('Qovery Website')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /d111111abcdef8\.cloudfront\.net/ })).toHaveAttribute(
        'href',
        'https://d111111abcdef8.cloudfront.net'
      )
      expect(screen.queryByText('qovery-website-bucket')).not.toBeInTheDocument()
      expect(screen.queryByText('qovery-website-cdn')).not.toBeInTheDocument()
      expect(screen.getByText('invoices-queue')).toBeInTheDocument()
      // api and the stack run; the members' own errors are not counted
      expect(screen.getByText('2 running')).toBeInTheDocument()
      expect(screen.getByText('1 in error')).toBeInTheDocument()
    })

    it('shows the site source and commit as its target version', () => {
      mockStacksData = [websiteStack()]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      const stackRow = screen.getAllByRole('row').find((row) => within(row).queryByText('Qovery Website'))
      if (!stackRow) throw new Error('Expected the stack row')
      expect(within(stackRow).getByRole('link', { name: 'qovery/website' })).toHaveAttribute(
        'href',
        'https://github.com/qovery/website'
      )
      expect(within(stackRow).getByRole('link', { name: 'main' })).toHaveAttribute(
        'href',
        'https://github.com/qovery/website/tree/main/'
      )
      expect(within(stackRow).getByRole('button', { name: 'a41f9c2' })).toBeInTheDocument()
    })

    it.each([
      '',
      'app://qovery-console/unknown',
      'app://qovery-console/cloudfront',
      'app://qovery-console/application',
    ])('uses the stack icon without a repository lookup for a frontend with icon_uri "%s"', async (icon_uri) => {
      mockStacksData = [websiteStack({ icon_uri }), invoicesStack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.getByRole('img', { name: 'Static frontend' }).querySelector('.fa-layer-group')).toBeVisible()
      expect(screen.getByRole('img', { name: 'Stack' }).querySelector('.fa-layer-group')).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))
      expect(globalThis.fetch).not.toHaveBeenCalled()
    })

    it('explains why there is no target version when the site has no Git source', () => {
      mockStacksData = [
        websiteStack({
          site: { source: null },
          latest_deployment: stackDeployment({ phase: 'DELETING', status: 'FAILED' }),
        }),
      ]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.getByRole('cell', { name: 'No Git source available' })).toBeVisible()
      expect(screen.queryByText('qovery/website')).not.toBeInTheDocument()
    })

    it('keeps the repository and branch visible before the first commit is built', () => {
      const stack = websiteStack()
      if (!stack.site?.source) throw new Error('Expected a site source')
      stack.site.source.commit_id = null
      mockStacksData = [stack]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      const row = within(screen.getByRole('row', { name: /Qovery Website/ }))
      expect(row.getByRole('link', { name: 'qovery/website' })).toBeVisible()
      expect(row.getByRole('link', { name: 'main' })).toBeVisible()
      expect(row.queryByRole('button', { name: 'a41f9c2' })).not.toBeInTheDocument()
      expect(screen.queryByText('No Git source available')).not.toBeInTheDocument()
    })

    it('copies the full commit from either chip without toggling the stack', async () => {
      const stack = websiteStack()
      mockStacksData = [stack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      const expand = screen.getByRole('button', { name: 'Expand Qovery Website' })
      await userEvent.click(screen.getByRole('button', { name: 'a41f9c2' }))
      expect(mockCopyToClipboard).toHaveBeenNthCalledWith(1, stack.site?.source?.commit_id)
      expect(expand).toHaveAttribute('aria-expanded', 'false')
      await userEvent.click(expand)
      const details = screen.getByRole('row', { name: /Last commit/ })
      await userEvent.click(within(details).getByRole('button', { name: 'a41f9c2' }))
      expect(mockCopyToClipboard).toHaveBeenNthCalledWith(2, stack.site?.source?.commit_id)
      expect(within(details).getByRole('button', { name: 'Copied' })).toBeVisible()
    })

    it('shows the framework icon on the frontend and the hosting icons on its parts', async () => {
      mockStacksData = [websiteStack({ icon_uri: 'app://qovery-console/nextjs' })]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.getByRole('img', { name: 'NextJS' })).toBeVisible()
      expect(globalThis.fetch).not.toHaveBeenCalled()
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))
      expect(screen.getByText('qovery-website-bucket').closest('li')?.querySelector('img')).toHaveAttribute(
        'src',
        '/assets/devicon/s3.svg'
      )
      expect(screen.getByText('qovery-website-cdn').closest('li')?.querySelector('img')).toHaveAttribute(
        'src',
        '/assets/devicon/cloudfront.svg'
      )
    })

    it('expands a running frontend to its last commit, domain and parts', async () => {
      mockStacksData = [websiteStack()]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      const expandButton = screen.getByRole('button', { name: 'Expand Qovery Website' })
      expect(screen.getByRole('img', { name: 'Static frontend' })).toBeVisible()
      expect(expandButton).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByText('Runs on')).not.toBeInTheDocument()

      await userEvent.click(expandButton)

      expect(screen.getByRole('button', { name: 'Collapse Qovery Website' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('Last commit')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Update the home page headline' })).toHaveAttribute(
        'href',
        'https://github.com/qovery/website/commit/a41f9c2'
      )
      expect(screen.getByText('Maya Chen')).toBeInTheDocument()
      expect(screen.getByText('Domains')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /^Visit/ })).toHaveAttribute(
        'href',
        'https://d111111abcdef8.cloudfront.net'
      )
      expect(screen.getByText('qovery-website-bucket')).toBeInTheDocument()
      expect(screen.getByText('qovery-website-cdn')).toBeInTheDocument()
      expect(mockUseBlueprintCatalog).not.toHaveBeenCalled()
      expect(screen.queryByText(/publication/)).not.toBeInTheDocument()
      expect(mockNavigate).not.toHaveBeenCalled()
    })

    it('keeps a frontend expanded when its stacks are read again', async () => {
      mockStacksData = [websiteStack()]
      function RefetchedList() {
        const [, setReads] = useState(0)
        const readAgain = () => {
          mockStacksData = [
            websiteStack({ latest_deployment: stackDeployment({ status: 'DEPLOYING', terminated_at: null }) }),
          ]
          setReads((reads) => reads + 1)
        }
        return (
          <>
            <button type="button" onClick={readAgain}>
              Read again
            </button>
            <ServiceList {...serviceListProps} />
          </>
        )
      }
      const { userEvent } = renderWithProviders(<RefetchedList />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))

      await userEvent.click(screen.getByRole('button', { name: 'Read again' }))

      expect(screen.getByText('1 deploying')).toBeInTheDocument()
      expect(screen.getByText('Runs on')).toBeInTheDocument()
    })

    it('hides the address and the visit button before the first deploy of the site', async () => {
      mockStacksData = [websiteStack({ site: { url: null, source: null } })]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))

      expect(screen.queryByText('Domains')).not.toBeInTheDocument()
      expect(screen.queryByText('Last commit')).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /^Visit/ })).not.toBeInTheDocument()
      expect(screen.getByText('Runs on')).toBeInTheDocument()
    })

    it('names a failed publication and reads why only when asked', async () => {
      mockStacksData = [
        websiteStack({ latest_deployment: stackDeployment({ status: 'FAILED', failed_member: 'site' }) }),
      ]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.queryByText('Site publication failed')).not.toBeInTheDocument()
      expect(screen.getByText('2 in error')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))
      expect(screen.getByText('Site publication failed')).toBeInTheDocument()
      expect(mockBlueprintReads).not.toContain(true)

      await userEvent.click(screen.getByRole('button', { name: 'See why' }))

      const reason = screen.getByText('AccessDenied: s3:PutObject on the site bucket')
      expect(reason).toHaveFocus()
      expect(reason.closest('[aria-live="polite"]')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'See why' })).not.toBeInTheDocument()
    })

    it('offers to read the reason again when it cannot be loaded', async () => {
      mockBlueprintReadFails = true
      mockStacksData = [
        websiteStack({ latest_deployment: stackDeployment({ status: 'FAILED', failed_member: 'site' }) }),
      ]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))
      await userEvent.click(screen.getByRole('button', { name: 'See why' }))

      expect(screen.getByText("The reason couldn't be loaded.")).toHaveFocus()
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(mockBlueprintRefetch).toHaveBeenCalledTimes(1)
      expect(screen.getByText("The reason couldn't be loaded.")).toHaveFocus()
    })

    it('shows a failed part with its own error and no publication failure', async () => {
      const failed = websiteStack({ latest_deployment: stackDeployment({ status: 'FAILED', failed_member: 'cdn' }) })
      failed.members[1] = { ...failed.members[1], status: 'DEPLOYMENT_ERROR' }
      mockStacksData = [failed]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.queryByText('qovery-website-cdn failed')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))

      expect(
        screen.getByText('qovery-website-cdn').closest('li')?.querySelector('svg.text-negative')
      ).toBeInTheDocument()
      expect(screen.queryByText('Site publication failed')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'See why' })).not.toBeInTheDocument()
    })

    it('expands another stack to one row per part, in manifest order', async () => {
      mockStacksData = [invoicesStack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      const rowsBefore = screen.getAllByRole('row').length

      expect(screen.queryByText('invoices-queue')).not.toBeInTheDocument()
      expect(screen.getByText('1.6.0')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))

      const rows = screen.getAllByRole('row')
      expect(rows).toHaveLength(rowsBefore + 3)
      const invoicesRow = rows.findIndex((row) => within(row).queryByText('invoices'))
      const [queueRow, workerRow, dbRow] = rows.slice(invoicesRow + 1, invoicesRow + 4)
      expect(within(queueRow).getByText('invoices-queue')).toBeInTheDocument()
      expect(within(queueRow).getByText('2.1.0')).toBeInTheDocument()
      expect(within(workerRow).getByText('Not created yet')).toBeInTheDocument()
      expect(within(dbRow).getByText('Not available')).toBeInTheDocument()
    })

    it('shows a read-only badge only for existing members pinned to the latest full catalog tag', async () => {
      const worker = { ...invoicesQueue, id: 'worker-id', name: 'invoices-worker' }
      mockServicesData = [invoicesQueue, worker]
      const [queueMember, workerMember, dbMember] = invoicesStack.members
      mockStacksData = [
        {
          ...invoicesStack,
          members: [
            queueMember,
            { ...workerMember, service_id: worker.id, tag: 'HELM/worker/default/2.1.0' },
            { ...dbMember, tag: 'AWS/postgres/17/1.3.0' },
          ],
        },
      ]
      mockUseBlueprintCatalog.mockReturnValue({
        data: {
          blueprints: [invoicesStack.tag, queueMember.tag, 'HELM/worker/default/2.2.0', 'AWS/postgres/17/1.3.0'].map(
            (latestTag) => ({ majorVersions: [{ latestTag }] })
          ),
        },
      })
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(mockUseBlueprintCatalog).not.toHaveBeenCalled()
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))
      expect(mockUseBlueprintCatalog).toHaveBeenCalledWith({
        organizationId: serviceListProps.environment.organization.id,
        enabled: true,
      })
      expect(screen.getByText('1.6.0')).toBeVisible()
      const queue = within(screen.getByRole('row', { name: /invoices-queue/ }))
      expect(queue.getByText('Blueprint is up to date')).toBeVisible()
      expect(queue.queryByText('2.1.0')).not.toBeInTheDocument()
      expect(screen.getAllByText('Blueprint is up to date')).toHaveLength(1)
      expect(screen.queryByRole('button', { name: /blueprint/i })).not.toBeInTheDocument()
      expect(within(screen.getByRole('row', { name: /invoices-worker/ })).getByText('2.1.0')).toBeVisible()
      expect(screen.getByText('1.3.0')).toBeVisible()
    })

    it('keeps the pinned version when refreshing the catalog fails even with a cached match', async () => {
      mockStacksData = [invoicesStack]
      mockUseBlueprintCatalog.mockReturnValue({
        data: { blueprints: [{ majorVersions: [{ latestTag: invoicesStack.members[0].tag }] }] },
        isError: true,
      })
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))

      expect(screen.getByText('2.1.0')).toBeVisible()
      expect(screen.queryByText('Blueprint is up to date')).not.toBeInTheDocument()
    })

    it('links the member name to its overview without making the whole row interactive', async () => {
      mockStacksData = [invoicesStack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))

      const queueRow = screen.getByRole('row', { name: /invoices-queue/ })
      expect(queueRow).not.toHaveAttribute('tabindex')
      const { organization, project, id: environmentId } = serviceListProps.environment
      expect(within(queueRow).getByRole('link', { name: 'invoices-queue' })).toHaveAttribute(
        'href',
        `/organization/${organization.id}/project/${project.id}/environment/${environmentId}/service/${invoicesQueue.id}/overview`
      )
      await userEvent.click(queueRow)
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Collapse invoices' })).toBeVisible()
    })

    it('marks a part that failed before its service existed', async () => {
      const failed = websiteStack({
        latest_deployment: stackDeployment({ status: 'FAILED', phase: 'CREATING_MEMBERS', failed_member: 'storage' }),
      })
      failed.members[0] = { ...failed.members[0], service_id: null, status: null }
      mockStacksData = [
        failed,
        { ...invoicesStack, latest_deployment: stackDeployment({ status: 'FAILED', failed_member: 'worker' }) },
      ]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand Qovery Website' }))
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))

      const runsOnStorage = screen
        .getAllByText('storage')
        .find((element) => element.closest('li'))
        ?.closest('li')
      expect(runsOnStorage).toHaveTextContent('Not created yet')
      expect(runsOnStorage?.querySelector('svg.text-negative')).toBeInTheDocument()

      const workerRow = screen.getAllByRole('row').find((row) => within(row).queryByText('worker'))
      expect(workerRow).toHaveTextContent('Not created yet')
      expect(workerRow?.querySelector('svg.text-negative')).toBeInTheDocument()

      const dbRow = screen.getAllByRole('row').find((row) => within(row).queryByText('db'))
      expect(dbRow?.querySelectorAll('td')[2]).toBeEmptyDOMElement()
    })

    it('keeps a selected service selected when stacks change the rows around it', async () => {
      mockStacksData = []
      function RefetchedList() {
        const [, setReads] = useState(0)
        const readAgain = () => {
          mockStacksData = [websiteStack()]
          setReads((reads) => reads + 1)
        }
        return (
          <>
            <button type="button" onClick={readAgain}>
              Read again
            </button>
            <ServiceList {...serviceListProps} />
          </>
        )
      }
      const { userEvent } = renderWithProviders(<RefetchedList />)
      expect(screen.getByRole('checkbox', { name: 'Select all services' })).toBeVisible()
      const queueRow = () => screen.getAllByRole('row').find((row) => within(row).queryByText('invoices-queue'))
      const queueRowBefore = queueRow()
      if (!queueRowBefore) throw new Error('Expected the invoices-queue row')
      await userEvent.click(within(queueRowBefore).getByRole('checkbox'))

      await userEvent.click(screen.getByRole('button', { name: 'Read again' }))
      expect(screen.getByRole('checkbox', { name: 'Select all services and stacks' })).toBePartiallyChecked()

      const queueRowAfter = queueRow()
      if (!queueRowAfter) throw new Error('Expected the invoices-queue row')
      expect(within(queueRowAfter).getByRole('checkbox')).toBeChecked()
      expect(
        screen.getAllByRole('checkbox').filter((checkbox) => checkbox.getAttribute('aria-checked') === 'true')
      ).toHaveLength(1)
    })

    it('gives the empty state only with no service and no stack', () => {
      mockServicesData = []
      mockStacksData = [invoicesStack]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.queryByText('No service found')).not.toBeInTheDocument()
      expect(screen.getByText('invoices')).toBeInTheDocument()
    })

    it('selects all stacks in a stack-only environment without selecting or collapsing children', async () => {
      mockServicesData = [bucket, cdn, invoicesQueue]
      mockStacksData = [websiteStack(), invoicesStack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      const all = screen.getByRole('checkbox', { name: 'Select all stacks' })
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))
      await userEvent.click(all)
      expect(screen.getByText('2 selected')).toBeVisible()
      expect(screen.getByText('invoices-queue')).toBeVisible()
      expect(screen.getAllByRole('checkbox')).toHaveLength(3)
      expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(3)
      expect(screen.getByRole('button', { name: 'Expand Qovery Website' })).toBeVisible()
      await userEvent.click(screen.getByRole('checkbox', { name: 'Select invoices' }))
      expect(all).toBePartiallyChecked()
      expect(screen.getByText('invoices-queue')).toBeVisible()
      await userEvent.click(all)
      expect(all).toBeChecked()
      await userEvent.click(all)
      expect(screen.getAllByRole('checkbox', { checked: false })).toHaveLength(3)
    })

    it('keeps selection separate from expansion, keyboard navigation and sorting', async () => {
      mockStacksData = [websiteStack()]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      const website = screen.getByRole('checkbox', { name: 'Select Qovery Website' })
      await userEvent.click(website)
      expect(screen.getByRole('checkbox', { name: 'Select all services and stacks' })).toBePartiallyChecked()
      const expand = screen.getByRole('button', { name: 'Expand Qovery Website' })
      expect(expand.closest('td')).toContainElement(screen.getByText('Qovery Website'))
      expand.focus()
      await userEvent.keyboard('{Enter}')
      expect(expand).toHaveFocus()
      await userEvent.click(screen.getByRole('button', { name: 'Service' }))
      expect(screen.getByRole('button', { name: 'Collapse Qovery Website' })).toBeVisible()
      expect(website).toBeChecked()
      const apiCheckbox = screen.getByRole('checkbox', { name: 'Select api' })
      apiCheckbox.focus()
      await userEvent.keyboard('{Enter} ')
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(apiCheckbox).toBeChecked()
      expect(screen.getByText('2 selected')).toBeVisible()
    })

    it('explains why a busy stack cannot be deployed from the selection bar', async () => {
      mockStacksData = [
        websiteStack({ latest_deployment: stackDeployment({ status: 'DEPLOYING', phase: 'DELETING' }) }),
      ]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)

      await userEvent.click(screen.getByRole('checkbox', { name: 'Select Qovery Website' }))
      expect(screen.getByRole('button', { name: 'Deploy selected' })).toBeDisabled()
      const trigger = screen.getByRole('group', { name: 'Deploy selected' })
      await userEvent.hover(trigger)
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Wait for the current stack operation to finish')
    })

    it('deploys each selected stack once and never submits its members or an empty service batch', async () => {
      mockServicesData = [bucket, cdn, invoicesQueue]
      mockStacksData = [websiteStack(), invoicesStack]
      mockDeployStack.mockResolvedValue({
        deployment_id: 'started',
        execution_id: `${serviceListProps.environment.id}-42`,
      })
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('checkbox', { name: 'Select all stacks' }))
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Deploy selected' }))
      const dialog = within(await screen.findByRole('dialog'))
      expect(dialog.getByText(/deploy 2 stacks/)).toBeVisible()
      await userEvent.click(dialog.getByRole('button', { name: 'Deploy' }))
      await waitFor(() => expect(mockDeployStack).toHaveBeenCalledTimes(2))
      expect(mockDeployStack).toHaveBeenCalledWith({ blueprintId: 'invoices-id' })
      expect(mockDeployStack).toHaveBeenCalledWith({ blueprintId: 'website-id' })
      expect(mockDeployAllServices).not.toHaveBeenCalled()
      expect(screen.getByRole('checkbox', { name: 'Select all stacks' })).not.toBeChecked()
    })

    it('keeps only the unsubmitted selection after a partial failure', async () => {
      mockServicesData = [bucket, cdn, invoicesQueue]
      mockStacksData = [websiteStack(), invoicesStack]
      mockDeployStack
        .mockResolvedValueOnce({ deployment_id: 'started', execution_id: `${serviceListProps.environment.id}-42` })
        .mockRejectedValueOnce(new Error('Deployment conflict'))
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('checkbox', { name: 'Select all stacks' }))
      await userEvent.click(screen.getByRole('button', { name: 'Deploy selected' }))
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.click(dialog.getByRole('button', { name: 'Deploy' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByRole('checkbox', { name: 'Select invoices' })).not.toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'Select Qovery Website' })).toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'Select all stacks' })).toBePartiallyChecked()
    })

    it('separates mixed deploy requests and lists busy stacks as excluded', async () => {
      mockServicesData = [{ ...api, deploymentStatus: { state: 'DEPLOYED' } }, bucket, cdn, invoicesQueue]
      mockStacksData = [
        websiteStack(),
        { ...invoicesStack, latest_deployment: stackDeployment({ status: 'DEPLOYING', phase: 'DELETING' }) },
      ]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('checkbox', { name: 'Select all services and stacks' }))
      expect(screen.getByText('3 selected')).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Deploy selected' }))
      const dialog = within(await screen.findByRole('dialog'))
      expect(dialog.getByText(/deploy 1 service and 1 stack/)).toBeVisible()
      expect(dialog.getByText('invoices')).toBeVisible()
      await userEvent.click(dialog.getByRole('button', { name: 'Deploy' }))
      await waitFor(() => expect(mockDeployAllServices).toHaveBeenCalledTimes(1))
      expect(mockDeployStack.mock.calls).toEqual([[{ blueprintId: 'website-id' }]])
      expect(mockDeployAllServices.mock.calls[0][0].payload).toEqual({
        applications: [],
        containers: [{ id: api.id }],
        databases: [],
        jobs: [],
        helms: [],
        terraforms: [],
      })
    })

    it("gives a stack row the stack's own actions and keeps them from toggling the row", async () => {
      mockStacksData = [websiteStack()]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      const stackRow = screen.getAllByRole('row').find((row) => within(row).queryByText('Qovery Website'))
      if (!stackRow) throw new Error('Expected the stack row')

      expect(within(stackRow).getByLabelText('Logs')).toBeInTheDocument()
      expect(within(stackRow).queryByText(/^Actions for/)).not.toBeInTheDocument()
      await userEvent.click(within(stackRow).getByRole('button', { name: 'Manage deployment' }))
      await userEvent.click(screen.getByRole('menuitem', { name: 'Redeploy' }))

      expect(mockDeployStack).toHaveBeenCalledWith({ blueprintId: 'website-id' })
      expect(screen.getByRole('button', { name: 'Expand Qovery Website' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByText(`Actions for ${api.id}`)).toBeInTheDocument()
    })

    it('gives the parts of a stack only their logs, IDs and settings', async () => {
      mockStacksData = [invoicesStack]
      const { userEvent } = renderWithProviders(<ServiceList {...serviceListProps} />)
      await userEvent.click(screen.getByRole('button', { name: 'Expand invoices' }))
      const rows = screen.getAllByRole('row')
      const queueRow = rows.find((row) => within(row).queryByText('invoices-queue'))
      const workerRow = rows.find((row) => within(row).queryByText('worker'))
      if (!queueRow || !workerRow) throw new Error('Expected the part rows')

      const { organization, project, id: environmentId } = serviceListProps.environment
      expect(within(queueRow).getByLabelText('Logs')).toHaveAttribute(
        'href',
        `/organization/${organization.id}/project/${project.id}/environment/${environmentId}/service/${invoicesQueue.id}/service-logs`
      )
      expect(within(queueRow).queryByRole('button', { name: /manage deployment/i })).not.toBeInTheDocument()
      expect(within(queueRow).queryByText(/^Actions for/)).not.toBeInTheDocument()
      await userEvent.click(within(queueRow).getByRole('button', { name: 'Other actions' }))
      expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Service metadata', 'Settings'])
      expect(mockNavigate).not.toHaveBeenCalled()

      expect(within(workerRow).queryByRole('button')).not.toBeInTheDocument()
    })

    it('takes deploy and delete away from blueprint services while the stacks are unknown', () => {
      mockStacksFailed = true
      mockServicesData = [api, { ...bucket, blueprint_id: 'bucket-blueprint' }, invoicesQueue]
      renderWithProviders(<ServiceList {...serviceListProps} />)
      const bucketRow = screen.getAllByRole('row').find((row) => within(row).queryByText('qovery-website-bucket'))
      if (!bucketRow) throw new Error('Expected the bucket row')

      expect(screen.getByText(/Deploy and delete are off for some services/)).toBeInTheDocument()
      expect(within(bucketRow).getByLabelText('Logs')).toBeInTheDocument()
      expect(within(bucketRow).queryByText(/^Actions for/)).not.toBeInTheDocument()
      expect(within(bucketRow).getByRole('checkbox')).toBeDisabled()
      expect(screen.getByText(`Actions for ${invoicesQueue.id}`)).toBeInTheDocument()
      expect(screen.getByText(`Actions for ${api.id}`)).toBeInTheDocument()
    })

    it('keeps every action of blueprint services once the stacks are known', () => {
      mockServicesData = [api, { ...bucket, blueprint_id: 'bucket-blueprint' }, invoicesQueue]
      renderWithProviders(<ServiceList {...serviceListProps} />)
      const bucketRow = screen.getAllByRole('row').find((row) => within(row).queryByText('qovery-website-bucket'))
      if (!bucketRow) throw new Error('Expected the bucket row')

      expect(screen.queryByText(/Deploy and delete are off for some services/)).not.toBeInTheDocument()
      expect(within(bucketRow).getByText('Actions for bucket-id')).toBeInTheDocument()
      expect(within(bucketRow).getByRole('checkbox')).toBeEnabled()
    })

    it('shows the list as today while the flag is off', () => {
      mockStaticFrontendFlag = false
      mockStacksData = [websiteStack()]
      renderWithProviders(<ServiceList {...serviceListProps} />)

      expect(screen.queryByText('Qovery Website')).not.toBeInTheDocument()
      expect(screen.getByText('qovery-website-bucket')).toBeInTheDocument()
      expect(screen.getByText('qovery-website-cdn')).toBeInTheDocument()
    })
  })
})
