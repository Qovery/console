import { StateEnum } from 'qovery-typescript-axios'
import { renderWithProviders } from '@qovery/shared/util-tests'
import StatusChip, { type StatusChipProps } from './status-chip'

describe('StatusChip', () => {
  const props: StatusChipProps = {
    status: StateEnum.DEPLOYED,
  }

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<StatusChip {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should match snapshot for READY status', () => {
    const { container } = renderWithProviders(<StatusChip status="READY" />)
    expect(container).toMatchSnapshot()
  })

  it('should match snapshot for DEPLOYED status', () => {
    const { container } = renderWithProviders(<StatusChip status="DEPLOYED" />)
    expect(container).toMatchSnapshot()
  })

  it('should match snapshot for QUEUED status', () => {
    const { container } = renderWithProviders(<StatusChip status="QUEUED" />)
    expect(container).toMatchSnapshot()
  })

  it('should match snapshot for WARNING status', () => {
    const { container } = renderWithProviders(<StatusChip status="WARNING" />)
    expect(container).toMatchSnapshot()
  })

  it('should match snapshot for ERROR status', () => {
    const { container } = renderWithProviders(<StatusChip status="ERROR" />)
    expect(container).toMatchSnapshot()
  })

  it('should match snapshot for UNKNOW status', () => {
    const { container } = renderWithProviders(<StatusChip status={undefined} />)
    expect(container).toMatchSnapshot()
  })
})

describe('deployment status icons', () => {
  it.each(['QUEUED', 'DEPLOYMENT_QUEUED', 'STOP_QUEUED', 'RESTART_QUEUED', 'DELETE_QUEUED'] as const)(
    'shows the same static dashed circle for %s',
    (status) => {
      const { container } = renderWithProviders(<StatusChip variant="deployment" status={status} />)
      expect(container.querySelector('.fa-circle-dashed')).toHaveClass('fa-regular')
      expect(container.querySelector('[class*="animate-spin"]')).toBeNull()
    }
  )

  it.each([
    ['CANCELING', 'CANCELED'],
    ['STOPPING', 'STOPPED'],
    ['DELETING', 'DELETED'],
  ] as const)('keeps the glyph the same size between %s and %s', (active, completed) => {
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status={active} />
        <StatusChip variant="deployment" status={completed} />
      </>
    )
    const [progress, result] = Array.from(container.querySelectorAll('svg'))
    expect(progress.firstElementChild).toHaveClass('motion-safe:animate-spin')
    expect(progress.lastElementChild).not.toHaveClass('motion-safe:animate-spin')
    expect(progress.lastElementChild?.getAttribute('d')).toEqual(result.lastElementChild?.getAttribute('d'))
    expect(result.querySelector('[class*="animate-spin"]')).toBeNull()
  })

  it('animates the deployment ring in both default and monochrome colors', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status="DEPLOYING" />
        <StatusChip status="DEPLOYING" variant="monochrome" />
      </>
    )
    const [deployment, monochrome] = Array.from(container.querySelectorAll('svg'))
    expect(deployment).toHaveClass('text-neutral')
    expect(monochrome).toHaveClass('text-neutral-subtle')
    expect(deployment.firstElementChild).toHaveClass('motion-safe:animate-spin')
    expect(monochrome.firstElementChild).toHaveClass('motion-safe:animate-spin')
  })

  it('uses the pipeline hammer for an ongoing image build while keeping the log color', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status="BUILDING" />
        <StatusChip variant="deployment" status="ONGOING" isBuild />
        <StatusChip variant="deployment" status="ONGOING" />
      </>
    )
    const [pipelineBuild, imageBuild, deployment] = Array.from(container.querySelectorAll('svg'))
    expect(pipelineBuild).toHaveClass('text-brand')
    expect(imageBuild).toHaveClass('text-neutral')
    expect(imageBuild.lastElementChild).toEqual(pipelineBuild.lastElementChild)
    expect(imageBuild.lastElementChild).not.toEqual(deployment.lastElementChild)
  })

  it('keeps the build hammer white on a solid error background', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status="BUILDING" />
        <StatusChip variant="deployment" status="BUILD_ERROR" />
      </>
    )
    const [building, failed] = Array.from(container.querySelectorAll('svg'))
    const background = failed.querySelector('circle')
    expect(failed).toHaveClass('text-negative')
    expect(background).toBeInTheDocument()
    expect(background?.closest('[fill]')).toHaveAttribute('fill', 'currentColor')
    expect(failed.lastElementChild).toHaveAttribute('fill', '#fff')
    expect(failed.lastElementChild?.getAttribute('d')).toEqual(building.lastElementChild?.getAttribute('d'))
  })

  it('keeps a successful last operation outlined next to a filled running status', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status="RUNNING" />
        <StatusChip status="DEPLOYED" variant="monochrome" />
      </>
    )
    const [health, lastOperation] = Array.from(container.querySelectorAll('svg'))
    expect(health).toHaveClass('text-positive')
    expect(health).toHaveAttribute('fill', 'currentColor')
    expect(lastOperation).toHaveClass('text-neutral-subtle')
    expect(lastOperation).toHaveAttribute('fill', 'none')
  })
})
