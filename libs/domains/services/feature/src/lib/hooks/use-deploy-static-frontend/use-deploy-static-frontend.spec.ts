import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { mutations } from '@qovery/domains/services/data-access'
import { mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { queries } from '@qovery/state/util-queries'
import { deployStaticFrontend, useDeployStaticFrontend } from './use-deploy-static-frontend'

jest.mock('@qovery/domains/services/data-access', () => ({
  mutations: {
    editProjectBuild: jest.fn(),
    deployBlueprint: jest.fn(),
    createProjectBuild: jest.fn(),
    deleteProjectBuild: jest.fn(),
    createBlueprintDeployment: jest.fn(),
  },
}))
jest.mock('@qovery/domains/variables/data-access', () => ({
  mutations: { editVariable: jest.fn(), deleteVariable: jest.fn(), createVariable: jest.fn() },
}))
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: { blueprint: jest.fn(), list: jest.fn(), stacks: jest.fn() },
    variables: { list: jest.fn() },
  },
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
      icon: 'app://qovery-console/cloudfront',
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
    jest.mocked(queries.services.blueprint).mockReturnValue({
      queryFn: async () => ({ latest_deployment: { id: 'first', status: 'FAILED' } }),
    } as unknown as ReturnType<typeof queries.services.blueprint>)
    jest.mocked(queries.variables.list).mockReturnValue({
      queryFn: async () => [
        { scope: 'PROJECT', key: 'KEEP', id: 'env-var' },
        ...retry.versions.map((v) => ({ ...v, scope: 'BUILD' })),
      ],
    } as unknown as ReturnType<typeof queries.variables.list>)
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
  it('refreshes persisted timestamps in one read after editing multiple variables', async () => {
    const current = retry.versions.map((v) => ({ ...v, scope: 'BUILD' }))
    const updated = retry.versions.map((v) => ({ ...v, updated_at: 'second' }))
    const queryFn = jest.fn().mockResolvedValueOnce(current).mockResolvedValueOnce(updated)
    jest
      .mocked(queries.variables.list)
      .mockReturnValue({ queryFn } as unknown as ReturnType<typeof queries.variables.list>)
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

it('marks the services and their stacks for a reload once the stack is accepted', async () => {
  const queryKey = (key: string[]) => ({ queryKey: key }) as never
  jest.mocked(queries.services.blueprint).mockReturnValue(queryKey(['blueprint', 'stack']))
  jest.mocked(queries.services.list).mockReturnValue(queryKey(['services', 'env']))
  jest.mocked(queries.services.stacks).mockReturnValue(queryKey(['stacks', 'env']))
  Object.assign(queries.variables.list, { _def: ['variables'] })
  jest
    .mocked(mutations.createBlueprintDeployment)
    .mockResolvedValue({ id: 'stack', deployment_id: 'dispatch' } as Awaited<
      ReturnType<typeof mutations.createBlueprintDeployment>
    >)
  const client = new QueryClient()
  client.setQueryData(['services', 'env'], [])
  client.setQueryData(['stacks', 'env'], [])
  client.setQueryData(['unrelated'], [])
  const { result } = renderHook(() => useDeployStaticFrontend(), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
  })

  await result.current.mutateAsync(request)

  expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true)
  expect(client.getQueryState(['stacks', 'env'])?.isInvalidated).toBe(true)
  expect(client.getQueryState(['unrelated'])?.isInvalidated).toBe(false)
})
