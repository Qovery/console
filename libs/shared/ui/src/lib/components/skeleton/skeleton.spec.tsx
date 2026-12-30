import { createRef } from 'react'
import { render, renderWithProviders, screen } from '@qovery/shared/util-tests'
import Skeleton, { type SkeletonProps } from './skeleton'

describe('Skeleton', () => {
  let props: SkeletonProps

  beforeEach(() => {
    props = {
      children: <p>my-test</p>,
    }
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<Skeleton {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should have a custom width', () => {
    props.show = true
    props.width = 10

    renderWithProviders(<Skeleton {...props} />)

    const skeleton = screen.getByRole('generic', { busy: true })

    expect(skeleton).toHaveStyle(`width: 10px`)
  })

  it('should have a custom height', () => {
    props.show = true
    props.height = 10

    renderWithProviders(<Skeleton {...props} />)

    const skeleton = screen.getByRole('generic', { busy: true })

    expect(skeleton).toHaveStyle(`height: 10px`)
  })

  it('should have a truncate class', () => {
    props.truncate = true

    renderWithProviders(<Skeleton {...props} />)

    const skeleton = screen.getByRole('generic', { busy: true })

    expect(skeleton?.classList).toContain('truncate')
  })

  it('should have a rounded 100%', () => {
    props.rounded = true
    props.square = true

    renderWithProviders(<Skeleton {...props} />)

    const skeleton = screen.getByRole('generic', { busy: true })

    expect(skeleton).toHaveStyle(`border-radius: 100%`)
  })

  it('renders cached content immediately, then animates after a later loading state', () => {
    const ref = createRef<HTMLDivElement>()
    const { rerender } = render(<Skeleton ref={ref} {...props} show={false} />)
    expect(ref.current).not.toHaveClass('motion-safe:animate-fadein')

    rerender(<Skeleton ref={ref} {...props} show />)
    rerender(<Skeleton ref={ref} {...props} show={false} />)
    expect(ref.current).toHaveClass('motion-safe:animate-fadein')
  })

  it('reveals children on the same ref after loading', () => {
    const ref = createRef<HTMLDivElement>()
    const { rerender } = render(<Skeleton ref={ref} {...props} />)
    const container = ref.current
    expect(container).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText('my-test')).not.toBeInTheDocument()

    rerender(<Skeleton ref={ref} {...props} show={false} />)

    expect(container).toHaveClass('motion-safe:animate-fadein')
    expect(ref.current).toBe(container)
    expect(container).toHaveAttribute('aria-busy', 'false')
    expect(screen.getByText('my-test')).toBeVisible()
  })
})
