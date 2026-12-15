import { type ContainerSourceResponse } from 'qovery-typescript-axios'
import { isContainerGitSource, isContainerImageSource } from './get-service-type'

describe('container source guards', () => {
  // Only the key of the current source is read
  const imageSource = { image: {} } as ContainerSourceResponse
  const gitSource = { git_repository: {} } as ContainerSourceResponse

  it('identifies a registry image source only', () => {
    expect(isContainerImageSource(imageSource)).toBe(true)
    expect(isContainerImageSource(gitSource)).toBe(false)
    expect(isContainerImageSource(undefined)).toBe(false)
  })

  it('identifies a Git repository source only', () => {
    expect(isContainerGitSource(gitSource)).toBe(true)
    expect(isContainerGitSource(imageSource)).toBe(false)
    expect(isContainerGitSource(undefined)).toBe(false)
  })
})
