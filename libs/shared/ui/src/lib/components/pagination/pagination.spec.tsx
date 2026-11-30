import { getByTestId } from '@testing-library/react'
import { renderWithProviders as render } from '@qovery/shared/util-tests'
import Pagination, { type PaginationProps } from './pagination'

const props: PaginationProps = {
  onNext: jest.fn(),
  onPrevious: jest.fn(),
  pageSize: '50',
  onPageSizeChange: jest.fn(),
  nextDisabled: false,
  previousDisabled: false,
}

describe('Pagination', () => {
  it('should render successfully', () => {
    const { baseElement } = render(<Pagination {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should call onNext on click on next', async () => {
    const { baseElement, userEvent } = render(<Pagination {...props} />)
    const button = getByTestId(baseElement, 'button-next-page')
    await userEvent.click(button)
    expect(props.onNext).toHaveBeenCalled()
  })

  it('should call onPrevious on click on previous', async () => {
    const { baseElement, userEvent } = render(<Pagination {...props} />)
    const button = getByTestId(baseElement, 'button-previous-page')
    await userEvent.click(button)
    expect(props.onPrevious).toHaveBeenCalled()
  })

  it('should have disabled buttons', () => {
    const { baseElement } = render(<Pagination {...props} previousDisabled nextDisabled />)
    const buttonNext = getByTestId(baseElement, 'button-next-page')
    const buttonPrevious = getByTestId(baseElement, 'button-previous-page')
    expect(buttonNext).toBeDisabled()
    expect(buttonPrevious).toBeDisabled()
  })

  it('should call onPageSizeChange on change on select', async () => {
    const { baseElement, userEvent } = render(<Pagination {...props} />)
    const select = getByTestId(baseElement, 'select-page-size')

    await userEvent.selectOptions(select, '10')

    expect(props.onPageSizeChange).toHaveBeenCalledWith('10')
  })

  it('names the page buttons for screen readers', () => {
    const { getByRole } = render(<Pagination {...props} />)
    expect(getByRole('button', { name: 'Previous page' })).toBeInTheDocument()
    expect(getByRole('button', { name: 'Next page' })).toBeInTheDocument()
  })
})

it('keeps navigation when the page size control is hidden and shows the control by default', async () => {
  const onNext = jest.fn()
  const { queryByTestId, getByRole, rerender, userEvent } = render(
    <Pagination {...props} onNext={onNext} hidePageSize />
  )
  expect(queryByTestId('select-page-size')).not.toBeInTheDocument()
  await userEvent.click(getByRole('button', { name: 'Next page' }))
  expect(onNext).toHaveBeenCalledTimes(1)
  rerender(<Pagination {...props} />)
  expect(queryByTestId('select-page-size')).toBeInTheDocument()
})
