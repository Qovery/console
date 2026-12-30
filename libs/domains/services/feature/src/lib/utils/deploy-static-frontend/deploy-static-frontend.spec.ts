import { getBlueprint, mutations } from '@qovery/domains/services/data-access'
import { listVariables, mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { deployStaticFrontend } from './deploy-static-frontend'

jest.mock('@qovery/domains/services/data-access', () => ({
  getBlueprint: jest.fn(),
  mutations: {
    deleteBlueprint: jest.fn(),
    editProjectBuild: jest.fn(),
    deployBlueprint: jest.fn(),
    createProjectBuild: jest.fn(),
    deleteProjectBuild: jest.fn(),
    createBlueprintDeployment: jest.fn(),
  },
}))
jest.mock('@qovery/domains/variables/data-access', () => ({
  listVariables: jest.fn(),
  mutations: { editVariable: jest.fn(), deleteVariable: jest.fn(), createVariable: jest.fn() },
}))
const request = {
  projectId: 'p',
  clusterId: 'c',
  environmentId: 'env',
  name: 'portfolio',
  git: {
    url: 'https://github.com/acme/portfolio.git',
    branch: 'main',
    provider: 'GITHUB' as const,
    dockerfile_path: 'Dockerfile',
  },
  variables: [{ variable: 'TOKEN', value: 'secret', isSecret: true }],
  siteFolder: '/app/dist',
}
beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(variableMutations.createVariable).mockResolvedValue({
    id: 'token',
    key: 'TOKEN',
    is_secret: true,
    updated_at: 'first',
  } as Awaited<ReturnType<typeof variableMutations.createVariable>>)
  jest
    .mocked(mutations.createProjectBuild)
    .mockResolvedValue({ id: 'build' } as Awaited<ReturnType<typeof mutations.createProjectBuild>>)
})
it('writes build secrets only on the Build and binds it to the site stage', async () => {
  await deployStaticFrontend(request)
  expect(variableMutations.createVariable).toHaveBeenCalledWith({
    variableRequest: {
      variable_parent_id: 'build',
      variable_scope: 'BUILD',
      key: 'TOKEN',
      value: 'secret',
      is_secret: true,
    },
  })
  expect(mutations.createBlueprintDeployment).toHaveBeenCalledWith({
    environmentId: 'env',
    deploy: true,
    payload: {
      kind: 'StackBlueprint',
      tag: 'AWS/static-frontend/default/1.0.0',
      name: 'portfolio',
      icon: 'app://qovery-console/application',
      variables: [
        { name: 'bucket_name', value: 'portfolio' },
        { name: 'site_folder', value: '/app/dist' },
      ],
      stage_sources: [{ stage: 'site', build: { build_id: 'build', tag: 'latest' } }],
    },
  })
  expect(mutations.deleteProjectBuild).not.toHaveBeenCalled()
})
it('cleans up the new Build if adding a variable fails', async () => {
  jest.mocked(variableMutations.createVariable).mockRejectedValue(new Error('failed'))
  await expect(deployStaticFrontend(request)).rejects.toThrow('failed')
  expect(mutations.createBlueprintDeployment).not.toHaveBeenCalled()
  expect(mutations.deleteProjectBuild).toHaveBeenCalledWith('build')
})
it('cleans up a rejected stack but keeps the Build on an ambiguous response', async () => {
  jest
    .mocked(mutations.createBlueprintDeployment)
    .mockRejectedValueOnce({ response: { status: 403 } })
    .mockRejectedValueOnce(new Error('Timeout'))
  await expect(deployStaticFrontend(request)).rejects.toMatchObject({ response: { status: 403 } })
  await expect(deployStaticFrontend(request)).rejects.toThrow('Could not confirm')
  expect(mutations.deleteProjectBuild).toHaveBeenCalledTimes(1)
})
it('rejects duplicate keys before creating anything', async () => {
  await expect(
    deployStaticFrontend({ ...request, variables: [...request.variables, ...request.variables] })
  ).rejects.toThrow('unique')
  expect(mutations.createProjectBuild).not.toHaveBeenCalled()
})

it('keeps the stack name independent of the AWS bucket prefix', async () => {
  await deployStaticFrontend({ ...request, bucketName: 'qovery-portfolio' })
  expect(mutations.createBlueprintDeployment).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({
        name: 'portfolio',
        variables: expect.arrayContaining([{ name: 'bucket_name', value: 'qovery-portfolio' }]),
      }),
    })
  )
})

describe('failed frontend retries', () => {
  const retry = {
    created: {
      id: 'stack',
      environment_id: 'env',
      deployment_id: 'first',
      execution_id: 'run',
      tag: 'tag',
      catalog_url: 'url',
    },
    name: 'portfolio',
    bucketName: 'portfolio',
    siteFolder: '/app/dist',
    buildId: 'build',
    versions: [
      { key: 'TOKEN', id: 'token', is_secret: true, updated_at: 'first' },
      { key: 'OLD', id: 'old', is_secret: false, updated_at: 'first' },
    ],
  }
  beforeEach(() => {
    jest.mocked(variableMutations.editVariable).mockImplementation(
      async ({ variableId }) =>
        ({
          ...retry.versions.find((v) => v.id === variableId),
          // q-core persists an edit with a different timestamp from the one it returns.
          updated_at: 'response',
          value: 'redacted',
        }) as Awaited<ReturnType<typeof variableMutations.editVariable>>
    )
    jest
      .mocked(getBlueprint)
      .mockResolvedValue({ latest_deployment: { id: 'first', status: 'FAILED' } } as Awaited<
        ReturnType<typeof getBlueprint>
      >)
    jest
      .mocked(listVariables)
      .mockResolvedValue([
        { scope: 'PROJECT', key: 'KEEP', id: 'env-var' },
        ...retry.versions.map((v) => ({ ...v, scope: 'BUILD' })),
      ] as Awaited<ReturnType<typeof listVariables>>)
  })
  it('reports cleanup only when it starts or the execution changes', async () => {
    const failed = {
      environment_id: 'env',
      name: retry.name,
      tag: 'AWS/static-frontend/default/1.0.0',
      latest_deployment: { id: 'first', status: 'FAILED', failed_member: 'storage' },
    }
    const deleting = (execution_id: string) => ({ latest_deployment: { phase: 'DELETING', execution_id } })
    const queryFn = jest
      .fn()
      .mockResolvedValueOnce(failed)
      .mockResolvedValueOnce(failed)
      .mockResolvedValueOnce(deleting('a'))
      .mockResolvedValueOnce(deleting('a'))
      .mockResolvedValueOnce(deleting('b'))
      .mockRejectedValueOnce({ response: { status: 404 } })
    jest.mocked(getBlueprint).mockImplementation(queryFn)
    const onCleanup = jest.fn()
    jest.useFakeTimers()
    try {
      const result = deployStaticFrontend({
        ...request,
        retry: { ...retry, canChangePrefix: true },
        bucketName: 'new-prefix',
        onCleanup,
      })
      await jest.advanceTimersByTimeAsync(15000)
      await result
      expect(onCleanup.mock.calls).toEqual([[], ['a'], ['b']])
    } finally {
      jest.useRealTimers()
    }
  })

  describe('hosting removal', () => {
    const failed = {
      environment_id: 'env',
      name: retry.name,
      tag: 'AWS/static-frontend/default/1.0.0',
      latest_deployment: { id: 'first', status: 'FAILED', failed_member: 'storage' },
    }
    const deleting = { latest_deployment: { phase: 'DELETING', status: 'RUNNING', execution_id: 'a' } }
    const notFound = { response: { status: 404 } }
    const replacement = { ...request, retry: { ...retry, canChangePrefix: true }, bucketName: 'new-prefix' }
    const resumed = { ...replacement, retry: { ...replacement.retry, removalRequested: true } }

    beforeEach(() => {
      jest.useFakeTimers()
      jest
        .mocked(mutations.createBlueprintDeployment)
        .mockResolvedValue({ id: 'new-stack' } as Awaited<ReturnType<typeof mutations.createBlueprintDeployment>>)
    })
    afterEach(() => jest.useRealTimers())

    it.each([
      ['a network error', { message: 'Network Error' }],
      ['a 502', { response: { status: 502 } }],
    ])('keeps waiting for the removal after %s', async (_, error) => {
      const read = jest
        .fn()
        .mockResolvedValueOnce(failed)
        .mockResolvedValueOnce(failed)
        .mockResolvedValueOnce(deleting)
        .mockRejectedValueOnce(error)
        .mockRejectedValueOnce(notFound)
      jest.mocked(getBlueprint).mockImplementation(read)
      const onHostingRemoved = jest.fn()
      const result = deployStaticFrontend({ ...replacement, onHostingRemoved })
      await jest.advanceTimersByTimeAsync(10000)
      await expect(result).resolves.toMatchObject({ id: 'new-stack', buildId: 'build' })
      expect(onHostingRemoved).toHaveBeenCalledTimes(1)
      expect(mutations.deleteBlueprint).toHaveBeenCalledTimes(1)
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledTimes(1)
    })

    it('stops waiting when the removal can no longer be read', async () => {
      const forbidden = { response: { status: 403 } }
      const read = jest
        .fn()
        .mockResolvedValueOnce(failed)
        .mockResolvedValueOnce(failed)
        .mockRejectedValueOnce(forbidden)
      jest.mocked(getBlueprint).mockImplementation(read)
      await expect(deployStaticFrontend(replacement)).rejects.toBe(forbidden)
      expect(mutations.createBlueprintDeployment).not.toHaveBeenCalled()
    })

    it('records the removal request even if the response is lost', async () => {
      const lost = { message: 'Network Error' }
      jest.mocked(getBlueprint).mockResolvedValue(failed as Awaited<ReturnType<typeof getBlueprint>>)
      jest.mocked(mutations.deleteBlueprint).mockRejectedValue(lost)
      const onRemovalRequested = jest.fn()
      await expect(deployStaticFrontend({ ...replacement, onRemovalRequested })).rejects.toBe(lost)
      expect(onRemovalRequested).toHaveBeenCalledTimes(1)
      expect(mutations.createBlueprintDeployment).not.toHaveBeenCalled()
    })

    it('recreates hosting when the requested removal has already finished', async () => {
      jest.mocked(getBlueprint).mockRejectedValue(notFound)
      const onHostingRemoved = jest.fn()
      await expect(deployStaticFrontend({ ...resumed, onHostingRemoved })).resolves.toMatchObject({ id: 'new-stack' })
      expect(onHostingRemoved).toHaveBeenCalledTimes(1)
      expect(mutations.deleteBlueprint).not.toHaveBeenCalled()
    })

    it('waits for a removal in progress instead of submitting it again', async () => {
      const read = jest
        .fn()
        .mockResolvedValueOnce(deleting)
        .mockResolvedValueOnce(deleting)
        .mockRejectedValueOnce(notFound)
      jest.mocked(getBlueprint).mockImplementation(read)
      const result = deployStaticFrontend(resumed)
      await jest.advanceTimersByTimeAsync(0)
      expect(mutations.createBlueprintDeployment).not.toHaveBeenCalled()
      await jest.advanceTimersByTimeAsync(5000)
      await expect(result).resolves.toMatchObject({ id: 'new-stack' })
      expect(mutations.deleteBlueprint).not.toHaveBeenCalled()
    })

    it('submits the removal again when the server never started it', async () => {
      const read = jest
        .fn()
        .mockResolvedValueOnce(failed)
        .mockResolvedValueOnce(failed)
        .mockResolvedValueOnce(failed)
        .mockRejectedValueOnce(notFound)
      jest.mocked(getBlueprint).mockImplementation(read)
      await expect(deployStaticFrontend(resumed)).resolves.toMatchObject({ id: 'new-stack' })
      expect(mutations.deleteBlueprint).toHaveBeenCalledTimes(1)
    })

    it('does not treat a missing stack as removed when no removal was requested', async () => {
      jest.mocked(getBlueprint).mockRejectedValue(notFound)
      await expect(deployStaticFrontend(replacement)).rejects.toBe(notFound)
      expect(mutations.createBlueprintDeployment).not.toHaveBeenCalled()
    })
  })

  it('updates existing secrets, removes omitted Build variables and leaves inherited values alone', async () => {
    jest.mocked(mutations.deployBlueprint).mockResolvedValue({ deployment_id: 'second', execution_id: 'run2' })
    const next = await deployStaticFrontend({ ...request, retry })
    expect(next).toMatchObject({ id: 'stack', deployment_id: 'second', buildId: 'build' })
    expect(variableMutations.editVariable).toHaveBeenCalledWith({
      variableId: 'token',
      variableEditRequest: { key: 'TOKEN', value: 'secret' },
    })
    expect(variableMutations.deleteVariable).toHaveBeenCalledTimes(1)
    expect(variableMutations.deleteVariable).toHaveBeenCalledWith({ variableId: 'old' })
    expect(mutations.editProjectBuild).toHaveBeenCalledWith('build', {
      kind: 'BUILD',
      name: 'portfolio',
      git_repository: request.git,
    })
    expect(mutations.createProjectBuild).not.toHaveBeenCalled()
  })
  it('keeps confirmed edits when the refresh fails and lets the user retry a failed deployment', async () => {
    const persisted = { ...retry.versions[0], updated_at: 'persisted' }
    const onVersionsChange = jest.fn()
    jest.mocked(listVariables).mockImplementation(
      jest
        .fn()
        .mockResolvedValueOnce(retry.versions.map((v) => ({ ...v, scope: 'BUILD' })))
        .mockRejectedValueOnce(new Error('Refresh failed'))
        .mockResolvedValue([{ ...persisted, scope: 'BUILD' }])
    )
    jest
      .mocked(mutations.deployBlueprint)
      .mockRejectedValueOnce(new Error('Deployment rejected'))
      .mockResolvedValue({ deployment_id: 'second', execution_id: 'run2' })
    await expect(deployStaticFrontend({ ...request, retry, onVersionsChange })).rejects.toThrow('Deployment rejected')
    expect(onVersionsChange).toHaveBeenCalledWith([expect.objectContaining({ id: 'token', updated_at: 'response' })])
    const next = await deployStaticFrontend({
      ...request,
      retry: { ...retry, versions: onVersionsChange.mock.calls[0][0] },
    })
    expect(next.deployment_id).toBe('second')
    expect(next.versions).toEqual([persisted])
  })

  it('refreshes persisted timestamps in one read after editing multiple variables', async () => {
    const current = retry.versions.map((v) => ({ ...v, scope: 'BUILD' }))
    const updated = retry.versions.map((v) => ({ ...v, updated_at: 'second' }))
    const queryFn = jest.fn().mockResolvedValueOnce(current).mockResolvedValueOnce(updated)
    jest.mocked(listVariables).mockImplementation(queryFn)
    const next = await deployStaticFrontend({
      ...request,
      retry,
      variables: [...request.variables, { variable: 'OLD', value: 'new', isSecret: false }],
    })
    expect(queryFn).toHaveBeenCalledTimes(2)
    expect(next.versions).toEqual(updated)
  })
  it.each(['TOKEN', 'OLD'])('blocks a stale retry when %s changed outside the form', async (key) => {
    const versions = retry.versions.map((v) => (v.key === key ? { ...v, updated_at: 'previous' } : v))
    await expect(deployStaticFrontend({ ...request, retry: { ...retry, versions } })).rejects.toThrow(
      'outside this form'
    )
    expect(variableMutations.deleteVariable).not.toHaveBeenCalled()
    expect(variableMutations.editVariable).not.toHaveBeenCalled()
    expect(mutations.editProjectBuild).not.toHaveBeenCalled()
  })
  it('tracks a successful deletion even if the next write fails', async () => {
    const onVersionsChange = jest.fn()
    jest.mocked(mutations.editProjectBuild).mockRejectedValue(new Error('failed'))
    await expect(deployStaticFrontend({ ...request, retry, onVersionsChange })).rejects.toThrow('failed')
    expect(onVersionsChange).toHaveBeenLastCalledWith([retry.versions[0]])
  })
  it('does not edit a replaced deployment or unexpected variables', async () => {
    await expect(
      deployStaticFrontend({ ...request, retry: { ...retry, created: { ...retry.created, deployment_id: 'older' } } })
    ).rejects.toThrow('deployment has changed')
    await expect(deployStaticFrontend({ ...request, retry: { ...retry, versions: [] } })).rejects.toThrow(
      'outside this form'
    )
    expect(variableMutations.deleteVariable).not.toHaveBeenCalled()
    expect(mutations.editProjectBuild).not.toHaveBeenCalled()
    expect(mutations.deployBlueprint).not.toHaveBeenCalled()
  })
})
