import selectEvent from 'react-select-event'
import { containerFactoryMock, imageApplicationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import LastVersion from './last-version'

const mockContainer = containerFactoryMock(1)[0]
const mockDeployService = jest.fn()

jest.mock('../hooks/use-deploy-service/use-deploy-service', () => ({
  useDeployService: () => ({
    mutate: mockDeployService,
  }),
}))

jest.mock('@qovery/domains/organizations/feature', () => ({
  ...jest.requireActual('@qovery/domains/organizations/feature'),
  useContainerVersions: () => ({
    data: [{ image_name: 'qovery/console', versions: ['1.4.2', '1.5.0'] }],
    isLoading: false,
    isFetched: true,
  }),
}))

describe('LastVersion', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should match snapshot', () => {
    const { baseElement } = renderWithProviders(
      <LastVersion organizationId="1" projectId="2" service={mockContainer} version="1.0" />
    )
    expect(baseElement).toMatchSnapshot()
  })

  it('should deploy the selected tag of a container', async () => {
    const container = { ...mockContainer, image_name: 'qovery/console', tag: '1.4.2' }
    const { userEvent } = renderWithProviders(
      <LastVersion organizationId="1" projectId="2" service={container} version={container.tag} />
    )

    await userEvent.click(screen.getByRole('button', { name: 'Deploy from another version' }))
    await selectEvent.select(screen.getByLabelText('Version'), '1.5.0', { container: document.body })
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: container.id,
      serviceType: 'CONTAINER',
      request: { image_tag: '1.5.0' },
    })
  })

  it('should deploy the selected tag of an image application', async () => {
    const application = imageApplicationFactoryMock(1)[0]
    const { userEvent } = renderWithProviders(
      <LastVersion organizationId="1" projectId="2" service={application} version="1.4.2" />
    )

    expect(screen.getByText('1.4.2')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Deploy from another version' }))
    await selectEvent.select(screen.getByLabelText('Version'), '1.5.0', { container: document.body })
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: application.id,
      serviceType: 'APPLICATION',
      request: { image_tag: '1.5.0' },
    })
  })
})
