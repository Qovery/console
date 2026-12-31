import { type DeploymentHistoryEnvironmentV2 } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { HeaderEnvironmentStages, type HeaderEnvironmentStagesProps } from './header-environment-stages'

const deploymentHistory: DeploymentHistoryEnvironmentV2 = {
  identifier: { execution_id: 'exec-123', environment_id: 'env-123' },
  status: 'DEPLOYED',
  action_status: 'SUCCESS',
  trigger_action: 'DEPLOY',
  total_duration: 'PT60M',
  stages: [],
  auditing_data: {
    created_at: '2024-01-30T12:00:00Z',
    updated_at: '2024-01-30T12:01:00Z',
    origin: 'CONSOLE',
    triggered_by: 'User',
  },
}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <a {...props}>{children}</a>,
  useParams: () => ({
    organizationId: '0',
    projectId: '1',
    environmentId: '2',
    serviceId: '3',
    versionId: '4',
  }),
}))

describe('HeaderEnvironmentStages', () => {
  const defaultProps: HeaderEnvironmentStagesProps = {
    deploymentHistory,
    environmentStatus: {
      id: 'env-123',
      state: 'DEPLOYED',
      total_deployment_duration_in_seconds: 125,
      last_deployment_state: 'DEPLOYED',
    },
  }

  const deployingProps: HeaderEnvironmentStagesProps = {
    environmentStatus: { ...defaultProps.environmentStatus, state: 'DEPLOYING' },
    deploymentHistory: { ...deploymentHistory, status: 'DEPLOYING', action_status: 'ONGOING' },
  }

  it('renders the deployment duration when not deploying', () => {
    renderWithProviders(<HeaderEnvironmentStages {...defaultProps} />)
    expect(screen.getByText('2m : 5s')).toBeInTheDocument()
  })

  it('does not render the deployment duration when deploying', () => {
    renderWithProviders(<HeaderEnvironmentStages {...deployingProps} />)
    expect(screen.queryByText('2m : 5s')).not.toBeInTheDocument()
  })

  it('spins only the ring next to Deploy until the deployment finishes', () => {
    const { container, rerender } = renderWithProviders(<HeaderEnvironmentStages {...deployingProps} />)

    expect(screen.getByText('Deploy')).toBeInTheDocument()
    const progress = container.querySelector('svg.text-neutral')
    expect(progress?.firstElementChild).toHaveClass('motion-safe:animate-spin')
    expect(progress?.lastElementChild).not.toHaveClass('motion-safe:animate-spin')
    expect(progress).not.toHaveClass('motion-safe:animate-spin')

    rerender(<HeaderEnvironmentStages {...defaultProps} />)
    expect(container.querySelector('svg.text-positive')).toBeInTheDocument()
    expect(container.querySelector('[class*="animate-spin"]')).toBeNull()
  })

  it('renders children when provided', () => {
    renderWithProviders(
      <HeaderEnvironmentStages {...defaultProps}>
        <div data-testid="child-element">Child Content</div>
      </HeaderEnvironmentStages>
    )
    expect(screen.getByTestId('child-element')).toBeInTheDocument()
  })
})
