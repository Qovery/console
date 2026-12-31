import { useState } from 'react'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { type RowNote, RowNotes } from './settings-catalog-row-notes'

const NEEDS: RowNote = {
  id: 'needs',
  tone: 'warning',
  text: 'Needs Static IP turned on. The save is refused until it is.',
}
const CONFLICT: RowNote = { id: 'conflict', tone: 'warning', text: 'Use one of the two: remove Custom VPC first.' }
const TERRAFORM: RowNote = { id: 'terraform', tone: 'warning', text: 'Last set with Terraform.' }
const DOWNTIME: RowNote = { id: 'downtime', tone: 'warning', text: 'The cluster restarts its nodes.' }
const REDEPLOY: RowNote = { id: 'redeploy', tone: 'info', text: 'Services use this value after their next deployment.' }
const UNSUPPORTED: RowNote = { id: 'unsupported', tone: 'info', text: 'This cluster kind cannot use it.' }

function noteTexts(container: HTMLElement) {
  return within(container)
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent)
}

function boxes(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-accent-color]'))
}

function overflowRegions(toggle: HTMLElement) {
  return (toggle.getAttribute('aria-controls') ?? '').split(' ').map((id) => document.getElementById(id) as HTMLElement)
}

describe('SettingsCatalog.RowNotes', () => {
  it('renders nothing without notes', () => {
    const { container } = renderWithProviders(<RowNotes notes={[]} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('puts warnings first, keeping the given order inside each tone', () => {
    const { container } = renderWithProviders(<RowNotes notes={[REDEPLOY, NEEDS, UNSUPPORTED, CONFLICT]} max={10} />)

    expect(noteTexts(container)).toEqual([NEEDS.text, CONFLICT.text, REDEPLOY.text, UNSUPPORTED.text])
  })

  it('groups the notes in one yellow box for warnings and one neutral box for information, one line each', () => {
    const { container } = renderWithProviders(<RowNotes notes={[NEEDS, REDEPLOY, CONFLICT]} />)

    const [warnings, information] = boxes(container)
    expect(boxes(container)).toHaveLength(2)
    expect(warnings).toHaveAttribute('data-accent-color', 'yellow')
    expect(warnings.querySelector('[data-icon="triangle-exclamation"], .fa-triangle-exclamation')).not.toBeNull()
    expect(noteTexts(warnings)).toEqual([NEEDS.text, CONFLICT.text])
    expect(information).toHaveAttribute('data-accent-color', 'neutral')
    expect(information.querySelector('[data-icon="circle-info"], .fa-circle-info')).not.toBeNull()
    expect(noteTexts(information)).toEqual([REDEPLOY.text])
  })

  it('shows only the boxes of the tones it has', () => {
    const { container } = renderWithProviders(<RowNotes notes={[REDEPLOY]} />)

    expect(boxes(container).map((box) => box.dataset['accentColor'])).toEqual(['neutral'])
  })

  it('never uses red', () => {
    const { container } = renderWithProviders(
      <RowNotes notes={[NEEDS, CONFLICT, TERRAFORM, DOWNTIME, REDEPLOY, UNSUPPORTED]} max={10} />
    )

    expect(container.querySelector('[data-accent-color="red"]')).toBeNull()
    expect(container.innerHTML).not.toMatch(/negative/)
  })

  it('gives each note its id, on the text a field can be described by', () => {
    renderWithProviders(<RowNotes notes={[NEEDS, REDEPLOY]} />)

    expect(document.getElementById('needs')).toHaveTextContent(NEEDS.text as string)
    expect(document.getElementById('redeploy')).toHaveTextContent(REDEPLOY.text as string)
  })

  it('runs the action of a note, described by the note by default', async () => {
    const onClick = jest.fn()
    const { userEvent } = renderWithProviders(
      <RowNotes notes={[{ ...NEEDS, action: { label: 'Go to setting', onClick } }]} />
    )

    const button = screen.getByRole('button', { name: 'Go to setting' })
    expect(button).toHaveAccessibleDescription(NEEDS.text as string)

    await userEvent.click(button)

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('describes the action by the ids it is given', () => {
    renderWithProviders(
      <>
        <span id="target">Static IP</span>
        <RowNotes
          notes={[{ ...NEEDS, action: { label: 'Go to setting', onClick: jest.fn(), describedBy: 'target' } }]}
        />
      </>
    )

    expect(screen.getByRole('button', { name: 'Go to setting' })).toHaveAccessibleDescription('Static IP')
  })

  it('has no toggle up to the cap', () => {
    renderWithProviders(<RowNotes notes={[NEEDS, CONFLICT, REDEPLOY]} />)

    expect(screen.queryByRole('button', { name: /notes?$/ })).not.toBeInTheDocument()
  })

  it('shows 3 notes, then reveals the rest in place and hides them again', async () => {
    const { container, userEvent } = renderWithProviders(
      <RowNotes notes={[REDEPLOY, NEEDS, CONFLICT, UNSUPPORTED, TERRAFORM]} />
    )

    const toggle = screen.getByRole('button', { name: 'Show 2 more notes' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const [region] = overflowRegions(toggle)
    expect(overflowRegions(toggle)).toHaveLength(1)
    expect(region).toHaveClass('hidden')
    expect(noteTexts(region)).toEqual([REDEPLOY.text, UNSUPPORTED.text])
    expect(boxes(container)).toHaveLength(2)

    await userEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName('Show fewer notes')
    expect(region).not.toHaveClass('hidden')

    await userEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAccessibleName('Show 2 more notes')
    expect(region).toHaveClass('hidden')
  })

  it('keeps the overflow in the box of its tone, hiding a box whose notes all overflow', async () => {
    const { container, userEvent } = renderWithProviders(
      <RowNotes notes={[NEEDS, CONFLICT, TERRAFORM, DOWNTIME, REDEPLOY]} />
    )

    const [warnings, information] = boxes(container)
    expect(boxes(container)).toHaveLength(2)
    const toggle = screen.getByRole('button', { name: 'Show 2 more notes' })
    const regions = overflowRegions(toggle)
    expect(regions).toHaveLength(2)
    expect(warnings).toContainElement(regions[0])
    expect(noteTexts(regions[0])).toEqual([DOWNTIME.text])
    expect(regions[1]).toBe(information)
    expect(information).toHaveClass('hidden')
    expect(information).not.toHaveClass('flex')

    await userEvent.click(toggle)

    for (const region of regions) expect(region).not.toHaveClass('hidden')
    expect(information).toHaveClass('flex')
  })

  it('starts collapsed again when the notes overflow after a time without overflow', async () => {
    function Notes() {
      const [many, setMany] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setMany((isMany) => !isMany)}>
            Change notes
          </button>
          <RowNotes notes={many ? [NEEDS, CONFLICT, TERRAFORM, REDEPLOY] : [NEEDS, REDEPLOY]} />
        </>
      )
    }
    const { userEvent } = renderWithProviders(<Notes />)

    await userEvent.click(screen.getByRole('button', { name: 'Show 1 more note' }))
    expect(screen.getByRole('button', { name: 'Show fewer notes' })).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Change notes' }))
    expect(screen.queryByRole('button', { name: /^Show / })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Change notes' }))
    const toggle = screen.getByRole('button', { name: 'Show 1 more note' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(overflowRegions(toggle)[0]).toHaveClass('hidden')
  })

  it('separates the notes of one box by 8 px', async () => {
    const { container, userEvent } = renderWithProviders(
      <RowNotes notes={[NEEDS, CONFLICT, TERRAFORM, DOWNTIME]} max={2} />
    )

    await userEvent.click(screen.getByRole('button', { name: 'Show 2 more notes' }))

    const [warnings] = boxes(container)
    expect(warnings.querySelectorAll('ul')).toHaveLength(2)
    for (const list of Array.from(warnings.querySelectorAll('ul'))) expect(list).toHaveClass('gap-2')
    expect(warnings.querySelector('ul')?.parentElement).toHaveClass('flex-col', 'gap-2')
  })

  it('says "1 more note" for a single hidden note', () => {
    renderWithProviders(<RowNotes notes={[NEEDS, CONFLICT, TERRAFORM, REDEPLOY]} />)

    expect(screen.getByRole('button', { name: 'Show 1 more note' })).toBeInTheDocument()
  })

  it('follows the cap it is given', () => {
    renderWithProviders(<RowNotes notes={[NEEDS, CONFLICT, REDEPLOY]} max={1} />)

    expect(screen.getByRole('button', { name: 'Show 2 more notes' })).toBeInTheDocument()
  })
})
