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
      const { container } = renderWithProviders(<StatusChip presentation="deployment" status={status} />)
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
        <StatusChip presentation="deployment" status={active} />
        <StatusChip presentation="deployment" status={completed} />
      </>
    )
    const [progress, result] = Array.from(container.querySelectorAll('svg'))
    expect(progress.firstElementChild).toHaveClass('motion-safe:animate-spin')
    expect(progress.lastElementChild).not.toHaveClass('motion-safe:animate-spin')
    expect(progress.lastElementChild?.getAttribute('d')).toEqual(result.lastElementChild?.getAttribute('d'))
    expect(result.querySelector('[class*="animate-spin"]')).toBeNull()
  })

  it('only animates the active step, keeping its summary still', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip presentation="summary" status="DEPLOYING" />
        <StatusChip presentation="deployment" status="DEPLOYING" variant="monochrome" />
      </>
    )
    const [summary, step] = Array.from(container.querySelectorAll('svg'))
    expect(summary).toHaveClass('text-neutral')
    expect(summary.querySelector('circle')).toBeInTheDocument()
    expect(summary.querySelector('[class*="animate-spin"]')).toBeNull()
    expect(step).toHaveClass('text-neutral-subtle')
    expect(step.firstElementChild).toHaveClass('motion-safe:animate-spin')
  })

  it('uses the pipeline hammer for an ongoing image build while keeping the log color', () => {
    const { container } = renderWithProviders(
      <>
        <StatusChip presentation="deployment" status="BUILDING" />
        <StatusChip presentation="deployment" status="ONGOING" isBuild />
        <StatusChip presentation="deployment" status="ONGOING" />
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
        <StatusChip presentation="deployment" status="BUILDING" />
        <StatusChip presentation="deployment" status="BUILD_ERROR" />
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
        <StatusChip presentation="deployment" status="RUNNING" />
        <StatusChip presentation="deployment" status="DEPLOYED" variant="monochrome" />
        <StatusChip status="DEPLOYED" variant="monochrome" />
      </>
    )
    const [health, lastOperation, outlined] = Array.from(container.querySelectorAll('svg'))
    expect(health).toHaveClass('text-positive')
    expect(health).toHaveAttribute('fill', 'currentColor')
    expect(lastOperation).toHaveClass('text-neutral-subtle')
    expect(lastOperation).toEqual(outlined)
  })
})
