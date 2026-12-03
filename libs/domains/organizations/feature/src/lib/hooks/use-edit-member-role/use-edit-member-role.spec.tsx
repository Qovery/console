import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { type Member } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useEditMemberRole } from './use-edit-member-role'

it('replaces roles after saving even when an older members request finishes later', async () => {
  const organizationId = 'org'
  const members: Member[] = [
    { id: 'alice', email: 'alice@example.com', created_at: '', role_id: 'old', role_name: 'Old role' },
    { id: 'bob', email: 'bob@example.com', created_at: '' },
  ]
  const roles = [{ id: 'new', name: 'Platform Team' }]
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const membersQuery = queries.organizations.members({ organizationId })
  client.setQueryData(membersQuery.queryKey, members, { updatedAt: 0 })
  client.setQueryData(queries.organizations.availableRoles({ organizationId }).queryKey, roles)

  let finishRead!: (value: { data: { results: Member[] } }) => void
  const staleRead = new Promise<{ data: { results: Member[] } }>((resolve) => {
    finishRead = resolve
  })
  const request = jest
    .spyOn(axios, 'request')
    .mockImplementation(async (config) => (config.method === 'GET' ? staleRead : { data: undefined }))
  try {
    const { result } = renderHook(() => ({ list: useQuery(membersQuery), edit: useEditMemberRole() }), {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    await waitFor(() => expect(result.current.list.isFetching).toBe(true))
    await act(async () => {
      await result.current.edit.mutateAsync({ organizationId, userId: 'alice', roleIds: ['new'] })
      finishRead({ data: { results: members } })
      await staleRead
    })
    await waitFor(() =>
      expect(result.current.list.data).toEqual([
        { ...members[0], roles, role_id: 'new', role_name: 'Platform Team' },
        members[1],
      ])
    )
    expect(request.mock.calls.filter(([config]) => config.method === 'GET')).toHaveLength(1)
  } finally {
    request.mockRestore()
    client.clear()
  }
})
