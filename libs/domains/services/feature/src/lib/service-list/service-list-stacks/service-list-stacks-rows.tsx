import clsx from 'clsx'
import { type Environment } from 'qovery-typescript-axios'
import { type KeyboardEvent, type MouseEvent, useCallback, useRef, useState } from 'react'
import { type AnyService } from '@qovery/domains/services/data-access'
import {
  Avatar,
  Button,
  Callout,
  ExternalLink,
  Icon,
  Link,
  LoaderSpinner,
  StatusChip,
  TablePrimitives,
  Tooltip,
} from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'
import { getFrontendHostingIcon } from '../../blueprint-utils/blueprint-utils'
import { useBlueprint } from '../../hooks/use-blueprint/use-blueprint'
import { StackPartActions } from '../../service-actions/stack-part-actions'
import { ServiceAvatar } from '../../service-avatar/service-avatar'
import { type IconURI } from '../../service-icon/service-icon'
import { ServiceLastDeploymentCell } from '../service-list-cells'
import { CatalogVersion, CommitChip, getHost } from './service-list-stacks-cells'
import { type StackGroup, type StackMemberEntry } from './service-list-stacks-utils'

const { Table } = TablePrimitives

const cellClassName = 'relative flex h-full items-center border-r border-neutral last:border-r-0'
const serviceOverviewRoute =
  '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/overview'
const stopRowClick = (event: MouseEvent) => event.stopPropagation()

export function getStackExpandedRowIds(group: StackGroup<unknown>) {
  const baseId = `stack-${group.stack.id}`
  if (group.stack.site || group.members.length === 0) return [baseId]
  return group.members.map((_, index) => `${baseId}-${index}`)
}

const placeholderLabel = (entry: StackMemberEntry<unknown>) =>
  entry.kind === 'not-created' ? 'Not created yet' : 'Not available'

const serviceLinkParams = (environment: Environment, serviceId: string) => ({
  organizationId: environment.organization.id,
  projectId: environment.project.id,
  environmentId: environment.id,
  serviceId,
})

function TreeConnector({ isLast }: { isLast: boolean }) {
  return (
    <span aria-hidden className="absolute inset-0">
      <span className={clsx('absolute left-6 top-0 border-l border-neutral', isLast ? 'h-1/2' : 'h-full')} />
      <span className="absolute left-6 right-1 top-1/2 border-t border-neutral" />
    </span>
  )
}

function PlaceholderIcon() {
  return <Icon iconName="circle-dashed" iconStyle="regular" className="w-5 shrink-0 text-center text-neutral-subtle" />
}

function MemberAvatar({ service, iconUri }: { service: AnyService; iconUri?: IconURI }) {
  return (
    <ServiceAvatar
      service={iconUri ? { ...service, icon_uri: iconUri } : service}
      size="custom"
      className={clsx('shrink-0', iconUri ? 'size-4' : 'size-5')}
      serviceAvatarRadius="sm"
      radius="none"
    />
  )
}

interface StackMemberRowProps {
  id: string
  entry: StackMemberEntry<AnyService>
  isLast: boolean
  environment: Environment
  className: string
  onNavigateToService: (serviceId: string) => void
}

function StackMemberRow({ id, entry, isLast, environment, className, onNavigateToService }: StackMemberRowProps) {
  const service = entry.kind === 'service' ? entry.service : undefined
  const navigationProps = service
    ? {
        tabIndex: 0,
        onClick: () => onNavigateToService(service.id),
        onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
          if (event.key === 'Enter' && event.target === event.currentTarget) onNavigateToService(service.id)
        },
      }
    : {}

  return (
    <Table.Row
      id={id}
      className={twMerge(className, service && 'cursor-pointer hover:bg-surface-neutral-component')}
      {...navigationProps}
    >
      <Table.Cell className={twMerge(cellClassName, 'border-none p-0')}>
        <TreeConnector isLast={isLast} />
      </Table.Cell>
      <Table.Cell className={twMerge(cellClassName, 'border-none p-0')}>
        <div className="flex min-w-0 items-center gap-2.5 text-sm">
          {service ? (
            <>
              <MemberAvatar service={service} />
              <Link
                to={serviceOverviewRoute}
                params={serviceLinkParams(environment, service.id)}
                color="neutral"
                className="min-w-0 font-normal"
                onClick={stopRowClick}
              >
                <Tooltip content={service.name}>
                  <span className="block min-w-0 truncate hover:underline">{service.name}</span>
                </Tooltip>
              </Link>
            </>
          ) : (
            <>
              <PlaceholderIcon />
              <span className="truncate text-neutral">{entry.member.stage}</span>
            </>
          )}
        </div>
      </Table.Cell>
      <Table.Cell className={cellClassName}>{entry.status && <StatusChip status={entry.status} />}</Table.Cell>
      <Table.Cell className={cellClassName}>
        {service ? (
          <ServiceLastDeploymentCell service={service} environment={environment} />
        ) : (
          <span className="text-sm text-neutral-subtle">{placeholderLabel(entry)}</span>
        )}
      </Table.Cell>
      <Table.Cell className={cellClassName}>
        <CatalogVersion tag={entry.member.tag} />
      </Table.Cell>
      <Table.Cell className={cellClassName}>
        {service && (
          <div className="flex h-full items-center" onClick={stopRowClick}>
            <StackPartActions environment={environment} serviceId={service.id} />
          </div>
        )}
      </Table.Cell>
    </Table.Row>
  )
}

interface StackMemberRowsProps {
  group: StackGroup<AnyService>
  environment: Environment
  rowClassName: string
  onNavigateToService: (serviceId: string) => void
}

export function StackMemberRows({ group, environment, rowClassName, onNavigateToService }: StackMemberRowsProps) {
  const rowIds = getStackExpandedRowIds(group)
  const childRowClassName = twMerge(rowClassName, 'h-12 bg-surface-neutral-subtle')

  if (group.members.length === 0) {
    return (
      <Table.Row id={rowIds[0]} className={childRowClassName}>
        <Table.Cell className="col-[2/-1] flex h-full items-center p-0 text-sm text-neutral-subtle">
          No services yet
        </Table.Cell>
      </Table.Row>
    )
  }

  return (
    <>
      {group.members.map((entry, index) => (
        <StackMemberRow
          key={entry.member.stage}
          id={rowIds[index]}
          entry={entry}
          isLast={index === group.members.length - 1}
          environment={environment}
          className={childRowClassName}
          onNavigateToService={onNavigateToService}
        />
      ))}
    </>
  )
}

function PublicationFailure({ blueprintId }: { blueprintId: string }) {
  const [isReasonShown, setIsReasonShown] = useState(false)
  // The list holds no error text: the reason is read only when asked for
  const { data: blueprint, isFetching, isError, refetch } = useBlueprint({ blueprintId, enabled: isReasonShown })
  const reasonRef = useRef<HTMLSpanElement | null>(null)
  // The button that had focus goes away once the reason shows: focus moves to the reason
  const focusReason = useCallback((node: HTMLSpanElement | null) => {
    reasonRef.current = node
    node?.focus()
  }, [])

  return (
    <Callout.Root color="red">
      <Callout.Icon>
        <Icon iconName="circle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text aria-live="polite">
        <Callout.TextHeading>Site publication failed</Callout.TextHeading>
        {isReasonShown && (
          <Callout.TextDescription
            ref={focusReason}
            tabIndex={-1}
            className="whitespace-pre-wrap break-words focus:outline-none"
          >
            {isFetching ? (
              <LoaderSpinner className="w-4" />
            ) : isError ? (
              "The reason couldn't be loaded."
            ) : (
              blueprint?.latest_deployment?.error_message ?? 'No reason was reported.'
            )}
          </Callout.TextDescription>
        )}
      </Callout.Text>
      {(!isReasonShown || (isError && !isFetching)) && (
        <Button
          type="button"
          variant="outline"
          color="neutral"
          size="sm"
          className="shrink-0"
          onClick={() => {
            if (isReasonShown) {
              reasonRef.current?.focus()
              void refetch()
            } else {
              setIsReasonShown(true)
            }
          }}
        >
          {isReasonShown ? 'Try again' : 'See why'}
        </Button>
      )}
    </Callout.Root>
  )
}

function CommitAuthor({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

  return (
    <span className="flex min-w-0 items-center gap-1.5 text-neutral-subtle">
      <Avatar
        src={avatarUrl ?? undefined}
        alt=""
        size="custom"
        radius="full"
        className="size-4 shrink-0 border border-neutral"
        fallback={<span className="text-2xs font-medium text-neutral-subtle">{initials}</span>}
      />
      <span className="truncate">{name}</span>
    </span>
  )
}

interface StackSitePanelProps {
  group: StackGroup<AnyService>
  environment: Environment
  rowClassName: string
}

export function StackSitePanel({ group, environment, rowClassName }: StackSitePanelProps) {
  const { stack, members, isPublicationFailed } = group
  const [rowId] = getStackExpandedRowIds(group)
  const url = stack.site?.url ?? undefined
  const source = stack.site?.source
  const commitMessage = source?.commit_message?.split('\n')[0]

  return (
    <Table.Row id={rowId} className={twMerge(rowClassName, 'bg-surface-neutral-subtle')}>
      <Table.Cell className="col-[2/-1] h-auto pb-3.5 pl-0 pr-4 pt-2.5">
        <div className="flex items-start justify-between gap-4 text-ssm">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <dl className="flex flex-col gap-3">
              {source?.commit_id && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-neutral-subtle">Last commit</dt>
                  <dd className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <CommitChip commitId={source.commit_id} />
                    {commitMessage &&
                      (source.commit_page_url ? (
                        <ExternalLink
                          href={source.commit_page_url}
                          color="neutral"
                          size="ssm"
                          underline
                          withIcon={false}
                          className="min-w-0 break-words font-normal"
                        >
                          <span className="min-w-0">{commitMessage}</span>
                        </ExternalLink>
                      ) : (
                        <span className="min-w-0 break-words text-neutral">{commitMessage}</span>
                      ))}
                    {source.commit_author_name && (
                      <CommitAuthor name={source.commit_author_name} avatarUrl={source.commit_author_avatar_url} />
                    )}
                  </dd>
                </div>
              )}
              {url && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-neutral-subtle">Domains</dt>
                  <dd className="flex">
                    <ExternalLink href={url} color="neutral" size="ssm" className="min-w-0 font-normal">
                      <span className="truncate">{getHost(url)}</span>
                    </ExternalLink>
                  </dd>
                </div>
              )}
              <div className="flex flex-col gap-0.5">
                <dt className="text-neutral-subtle">Runs on</dt>
                <dd>
                  <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {members.map((entry) => (
                      <li key={entry.member.stage} className="flex min-w-0 items-center gap-1.5">
                        {entry.kind === 'service' ? (
                          <>
                            <MemberAvatar service={entry.service} iconUri={getFrontendHostingIcon(entry.member.tag)} />
                            <Link
                              to={serviceOverviewRoute}
                              params={serviceLinkParams(environment, entry.service.id)}
                              color="neutral"
                              size="ssm"
                              underline
                              className="min-w-0 font-normal"
                            >
                              <span className="truncate">{entry.service.name}</span>
                            </Link>
                            <StatusChip status={entry.status} className="shrink-0" />
                          </>
                        ) : (
                          <>
                            <PlaceholderIcon />
                            <span className="text-neutral">{entry.member.stage}</span>
                            <span className="text-neutral-subtle">{placeholderLabel(entry)}</span>
                            {entry.status && <StatusChip status={entry.status} />}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
            {isPublicationFailed && <PublicationFailure blueprintId={stack.id} />}
          </div>
          {url && (
            <ExternalLink as="button" href={url} variant="outline" color="neutral" size="sm" className="shrink-0">
              Visit
              <Icon iconName="arrow-up-right" iconStyle="regular" />
            </ExternalLink>
          )}
        </div>
      </Table.Cell>
    </Table.Row>
  )
}
