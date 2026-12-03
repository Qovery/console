import { FormProvider, useForm } from 'react-hook-form'
import { fireEvent, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ImageTag } from './image-tag'

let mockIsFetching = false

jest.mock('../hooks/use-container-versions/use-container-versions', () => ({
  useContainerVersions: () => ({
    data: mockIsFetching ? [] : [{ image_name: 'qovery/console', versions: ['1.4.2', '1.5.0'] }],
    isFetching: mockIsFetching,
  }),
}))

function TagForm({ imageTag, onSubmit }: { imageTag: string; onSubmit: (data: { image_tag?: string }) => void }) {
  const methods = useForm<{ image_tag?: string }>({ mode: 'onChange', defaultValues: { image_tag: imageTag } })

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <ImageTag
          control={methods.control}
          organizationId="organization-id"
          containerRegistryId="registry-id"
          imageName="qovery/console"
          imageTag={methods.watch('image_tag')}
        />
        <button type="submit" disabled={!methods.formState.isValid}>
          Save
        </button>
      </form>
    </FormProvider>
  )
}

describe('ImageTag', () => {
  const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement)

  beforeEach(() => {
    mockIsFetching = false
  })

  describe('while the tags are loading', () => {
    beforeEach(() => {
      mockIsFetching = true
    })

    it('should not submit an empty tag', async () => {
      const onSubmit = jest.fn()
      renderWithProviders(<TagForm imageTag="" onSubmit={onSubmit} />)

      submit()

      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled())
      expect(onSubmit).not.toHaveBeenCalled()
    })

    it('should still submit the tag already set', async () => {
      const onSubmit = jest.fn()
      renderWithProviders(<TagForm imageTag="1.4.2" onSubmit={onSubmit} />)

      submit()

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
      expect(onSubmit.mock.calls[0][0]).toEqual({ image_tag: '1.4.2' })
    })
  })

  it('should not submit an empty tag once the tags are loaded', async () => {
    const onSubmit = jest.fn()
    renderWithProviders(<TagForm imageTag="" onSubmit={onSubmit} />)

    submit()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled())
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
