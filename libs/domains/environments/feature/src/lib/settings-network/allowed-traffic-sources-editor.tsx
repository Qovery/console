import {
  type AllowedTrafficSourceErrorResponse,
  type AllowedTrafficSourceRequest,
  type EnvironmentAllowedTrafficSourceCandidatesResponse,
  type EnvironmentAllowedTrafficSourcesResponse,
} from 'qovery-typescript-axios'
import { useFormContext } from 'react-hook-form'
import { match } from 'ts-pattern'
import { type Value } from '@qovery/shared/interfaces'
import { Badge, Button, Callout, EmptyState, Icon, InputSelect, Skeleton } from '@qovery/shared/ui'
import { isForbiddenError } from '@qovery/shared/util-js'
import { useAllowedTrafficSourceCandidates } from '../hooks/use-allowed-traffic-source-candidates/use-allowed-traffic-source-candidates'
import {
  ALLOWED_TRAFFIC_SOURCES_HELP,
  CANDIDATES_UNAVAILABLE,
  NEW_SOURCE_SENTENCE,
  NO_CANDIDATES,
  REMOVED_SOURCES_HEADING,
  SOURCES_EMPTY_DESCRIPTION,
  SOURCES_EMPTY_TITLE,
  SOURCES_FORBIDDEN,
  SOURCES_IP_NOT_ALLOWED,
  SOURCES_LIMIT,
  SOURCES_PICKER_LABEL,
  SOURCES_ROW_REFUSALS_HEADER,
  SOURCES_STATES_STALE,
  SOURCES_UNAVAILABLE,
  SOURCES_UNREADABLE_REQUEST,
  getAllowedTrafficSourceName,
  getAllowedTrafficSourceRefusal,
  getAllowedTrafficSourceStateCopy,
  getAllowedTrafficSourceSupportingText,
  getEnvironmentCandidateDescription,
  getProjectCandidateDescription,
  getRemoveAllowedTrafficSourceLabel,
  getRemovedSourcesDescription,
} from './allowed-traffic-sources-copy'
import {
  MAX_ALLOWED_TRAFFIC_SOURCES,
  type NetworkIsolationFormValues,
  addAllowedTrafficSource,
  allowedTrafficSourceKey,
  isSameAllowedTrafficSource,
  removeAllowedTrafficSource,
} from './network-isolation-form-values'

export type AllowedTrafficSourcesRefusal =
  | { kind: 'FORBIDDEN' }
  | { kind: 'IP_NOT_ALLOWED' }
  | { kind: 'REFUSED'; errors?: AllowedTrafficSourceErrorResponse[] }

// The auth interceptor rejects with a plain `SerializedError` that keeps axios' `response`.
type ErrorWithResponse = { response?: { status?: number; data?: { error?: unknown; errors?: unknown } } }

/** A refusal the list shows in its own words; undefined for any other failure, which the form toasts. */
export function toAllowedTrafficSourcesRefusal(error: unknown): AllowedTrafficSourcesRefusal | undefined {
  const response = (error as ErrorWithResponse | null | undefined)?.response
  if (isForbiddenError(error)) {
    return response?.data?.error === 'IP_NOT_ALLOWED' ? { kind: 'IP_NOT_ALLOWED' } : { kind: 'FORBIDDEN' }
  }
  if (response?.status === 400) {
    const errors = response.data?.errors
    return {
      kind: 'REFUSED',
      errors: Array.isArray(errors) ? (errors as AllowedTrafficSourceErrorResponse[]) : undefined,
    }
  }
  return undefined
}

const rowErrorOf = (refusal: AllowedTrafficSourcesRefusal | undefined, source: AllowedTrafficSourceRequest) =>
  refusal?.kind === 'REFUSED'
    ? refusal.errors?.find((error) => error.index !== null && error.kind === source.kind && error.id === source.id)
    : undefined

const sourceMessageId = (source: AllowedTrafficSourceRequest) =>
  `allowed-traffic-source-${allowedTrafficSourceKey(source)}`

function RefusalCallout({ refusal, clusterName }: { refusal: AllowedTrafficSourcesRefusal; clusterName: string }) {
  const lines = match(refusal)
    .with({ kind: 'FORBIDDEN' }, () => [SOURCES_FORBIDDEN])
    .with({ kind: 'IP_NOT_ALLOWED' }, () => [SOURCES_IP_NOT_ALLOWED])
    .with({ kind: 'REFUSED' }, ({ errors }) => {
      if (!errors || errors.length === 0) return [SOURCES_UNREADABLE_REQUEST]
      const hasRowErrors = errors.some(({ index }) => index !== null)
      return [
        ...(hasRowErrors ? [SOURCES_ROW_REFUSALS_HEADER] : []),
        ...errors
          .filter(({ index }) => index === null)
          .map((error) => getAllowedTrafficSourceRefusal(error, { clusterName })),
      ]
    })
    .exhaustive()

  return (
    <Callout.Root color="red" role="alert">
      <Callout.Icon>
        <Icon iconName="circle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Callout.Text>
    </Callout.Root>
  )
}

// react-select passes its own option wrapper: the option given to InputSelect is under `data`.
const matchesSearchText = (option: Value, inputValue: string) => {
  const { searchText = '' } = (option as unknown as { data: Value }).data
  return searchText.toLowerCase().includes(inputValue.trim().toLowerCase())
}

interface SourceRow {
  source: AllowedTrafficSourceRequest
  name: string
  isVisible: boolean
  supportingText: string
  badge?: { label: string; color: 'neutral' | 'green' | 'yellow' }
  sentence?: string
  removeLabel: string
}

function SourcesPicker({
  candidates,
  isLoading,
  isError,
  isAtLimit,
  isLocked,
  draftSources,
  ownProjectId,
  onPick,
}: {
  candidates?: EnvironmentAllowedTrafficSourceCandidatesResponse
  isLoading: boolean
  isError: boolean
  isAtLimit: boolean
  isLocked: boolean
  draftSources: AllowedTrafficSourceRequest[]
  ownProjectId?: string
  onPick: (source: AllowedTrafficSourceRequest) => void
}) {
  const isInDraft = (source: AllowedTrafficSourceRequest) =>
    draftSources.some((other) => isSameAllowedTrafficSource(other, source))
  const options = [
    ...(candidates?.environments ?? [])
      .filter(({ id }) => !isInDraft({ kind: 'ENVIRONMENT', id }))
      .map((environment) => ({
        label: environment.name,
        value: allowedTrafficSourceKey({ kind: 'ENVIRONMENT', id: environment.id }),
        description: getEnvironmentCandidateDescription(environment),
        searchText: `${environment.name} ${environment.project_name}`,
      })),
    ...(candidates?.projects ?? [])
      .filter(({ id }) => !isInDraft({ kind: 'PROJECT', id }))
      .map((project) => ({
        label: project.name,
        value: allowedTrafficSourceKey({ kind: 'PROJECT', id: project.id }),
        description: getProjectCandidateDescription(project, { ownProjectId }),
        searchText: project.name,
      })),
  ]

  const hasNoCandidate = candidates !== undefined && candidates.environments.length + candidates.projects.length === 0
  const hint = match({ isError, isAtLimit, hasNoCandidate })
    .with({ isError: true }, () => CANDIDATES_UNAVAILABLE)
    .with({ isAtLimit: true }, () => SOURCES_LIMIT)
    .with({ hasNoCandidate: true }, () => NO_CANDIDATES)
    .otherwise(() => undefined)

  return (
    <InputSelect
      label={SOURCES_PICKER_LABEL}
      options={options}
      value=""
      isSearchable
      filterOption={matchesSearchText}
      portal
      isLoading={isLoading}
      disabled={isLocked || isError || isAtLimit || isLoading || hasNoCandidate}
      hint={hint}
      onChange={(value) => {
        const [kind, id] = String(value).split(':')
        if ((kind === 'ENVIRONMENT' || kind === 'PROJECT') && id) onPick({ kind, id })
      }}
    />
  )
}

export interface AllowedTrafficSourcesEditorProps {
  environmentId: string
  ownProjectId?: string
  list?: EnvironmentAllowedTrafficSourcesResponse
  isListLoading: boolean
  isListRefreshFailed: boolean
  refusal?: AllowedTrafficSourcesRefusal
  isReadOnly: boolean
  isLocked: boolean
}

export function AllowedTrafficSourcesEditor({
  environmentId,
  ownProjectId,
  list,
  isListLoading,
  isListRefreshFailed,
  refusal,
  isReadOnly,
  isLocked,
}: AllowedTrafficSourcesEditorProps) {
  const { setValue, watch } = useFormContext<NetworkIsolationFormValues>()
  const draft = watch('sources')
  const candidatesQuery = useAllowedTrafficSourceCandidates({
    environmentId,
    enabled: Boolean(list) && !isReadOnly,
  })

  if (!list) {
    return isListLoading ? (
      <div className="flex flex-col gap-2" data-testid="allowed-traffic-sources-loading">
        <Skeleton width="100%" height={36} />
        <Skeleton width="100%" height={36} />
      </div>
    ) : (
      <Callout.Root color="neutral">
        <Callout.Icon>
          <Icon iconName="circle-info" iconStyle="regular" />
        </Callout.Icon>
        <Callout.Text>{SOURCES_UNAVAILABLE}</Callout.Text>
      </Callout.Root>
    )
  }

  const describeAdded = (source: AllowedTrafficSourceRequest) => {
    if (source.kind === 'ENVIRONMENT') {
      const environment = candidatesQuery.data?.environments.find(({ id }) => id === source.id)
      return environment
        ? { name: environment.name, supportingText: getEnvironmentCandidateDescription(environment) }
        : { name: 'Environment', supportingText: '' }
    }
    const project = candidatesQuery.data?.projects.find(({ id }) => id === source.id)
    return project
      ? { name: project.name, supportingText: getProjectCandidateDescription(project, { ownProjectId }) }
      : { name: 'Project', supportingText: '' }
  }

  const rows: SourceRow[] = [
    ...list.sources
      .filter((source) => !draft.removed.some((removed) => isSameAllowedTrafficSource(removed, source)))
      .map((source) => {
        const copy = getAllowedTrafficSourceStateCopy(source)
        return {
          source: { kind: source.kind, id: source.id },
          name: getAllowedTrafficSourceName(source),
          isVisible: source.visible,
          supportingText: getAllowedTrafficSourceSupportingText(source, { ownProjectId }),
          badge: { label: copy.badgeLabel, color: copy.badgeColor },
          sentence: copy.sentence,
          removeLabel: getRemoveAllowedTrafficSourceLabel(source),
        }
      }),
    // A refetch can bring in an entry the draft adds: it then shows once, as saved.
    ...draft.added
      .filter((source) => !list.sources.some((saved) => isSameAllowedTrafficSource(saved, source)))
      .map((source) => {
        const { name, supportingText } = describeAdded(source)
        return {
          source,
          name,
          isVisible: true,
          supportingText,
          sentence: NEW_SOURCE_SENTENCE,
          removeLabel: `Remove ${name}`,
        }
      }),
  ]

  const setDraft = (next: NetworkIsolationFormValues['sources']) => setValue('sources', next)
  const isAtLimit = rows.length >= MAX_ALLOWED_TRAFFIC_SOURCES
  const picker = !isReadOnly && (
    <SourcesPicker
      candidates={candidatesQuery.data}
      isLoading={candidatesQuery.isLoading}
      isError={candidatesQuery.isError && !candidatesQuery.data}
      isAtLimit={isAtLimit}
      isLocked={isLocked}
      draftSources={rows.map(({ source }) => source)}
      ownProjectId={ownProjectId}
      onPick={(source) => setDraft(addAllowedTrafficSource(draft, source, list.sources))}
    />
  )

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-neutral-subtle">{ALLOWED_TRAFFIC_SOURCES_HELP}</p>
      {refusal && <RefusalCallout refusal={refusal} clusterName={list.cluster_name} />}
      {isListRefreshFailed && (
        <Callout.Root color="neutral">
          <Callout.Icon>
            <Icon iconName="circle-info" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>{SOURCES_STATES_STALE}</Callout.Text>
        </Callout.Root>
      )}
      {rows.length === 0 ? (
        <EmptyState
          size="sm"
          icon="network-wired"
          iconStyle="regular"
          title={SOURCES_EMPTY_TITLE}
          description={SOURCES_EMPTY_DESCRIPTION}
        />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Allowed traffic sources">
          {rows.map((row) => {
            const error = rowErrorOf(refusal, row.source)
            const message = error
              ? getAllowedTrafficSourceRefusal(error, { clusterName: list.cluster_name })
              : row.sentence
            const messageId = message ? sourceMessageId(row.source) : undefined

            return (
              <li key={allowedTrafficSourceKey(row.source)} className="flex flex-col gap-1">
                <div className="flex items-start gap-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:justify-between md:gap-3">
                    <div className="flex min-w-0 flex-col">
                      <span
                        className={row.isVisible ? 'truncate font-medium text-neutral' : 'truncate text-neutral-subtle'}
                      >
                        {row.name}
                      </span>
                      {row.supportingText && (
                        <span className="break-words text-xs text-neutral-subtle">{row.supportingText}</span>
                      )}
                    </div>
                    {row.badge && (
                      <Badge color={row.badge.color} className="shrink-0 self-start font-medium md:self-center">
                        {row.badge.label}
                      </Badge>
                    )}
                  </div>
                  {!isReadOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      color="neutral"
                      size="md"
                      iconOnly
                      aria-label={row.removeLabel}
                      aria-describedby={messageId}
                      aria-invalid={error ? true : undefined}
                      disabled={isLocked}
                      onClick={() => setDraft(removeAllowedTrafficSource(draft, row.source, list.sources))}
                    >
                      <Icon iconName="trash-can" iconStyle="regular" />
                    </Button>
                  )}
                </div>
                {message && (
                  <p
                    id={messageId}
                    className={error ? 'text-xs font-medium text-negative' : 'text-xs text-neutral-subtle'}
                  >
                    {message}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {picker}
      {list.removed_since_last_deploy.length > 0 && (
        <Callout.Root color="yellow">
          <Callout.Icon>
            <Icon iconName="triangle-exclamation" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>
            <Callout.TextHeading>{REMOVED_SOURCES_HEADING}</Callout.TextHeading>
            <Callout.TextDescription>
              {getRemovedSourcesDescription(list.removed_since_last_deploy)}
            </Callout.TextDescription>
          </Callout.Text>
        </Callout.Root>
      )}
    </div>
  )
}
