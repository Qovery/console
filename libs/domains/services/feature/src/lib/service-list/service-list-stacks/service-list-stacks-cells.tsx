import clsx from 'clsx'
import { type BlueprintStackListSiteSource } from 'qovery-typescript-axios'
import { type MouseEvent } from 'react'
import { BLUEPRINT_CATALOG_GIT_REPOSITORY } from '@qovery/domains/services/data-access'
import {
  Avatar,
  Badge,
  Button,
  CopyToClipboard,
  DeploymentAction,
  ExternalLink,
  Icon,
  StatusChip,
  Tooltip,
} from '@qovery/shared/ui'
import { timeAgo } from '@qovery/shared/util-dates'
import { buildGitProviderUrl } from '@qovery/shared/util-git'
import { BlueprintUpToDateBadge } from '../../service-blueprint-update-flow/blueprint-up-to-date-badge'
import { type IconURI, ServiceIcons } from '../../service-icon/service-icon'
import { type StackGroup, getStackVersion } from './service-list-stacks-utils'

const stopRowClick = (event: MouseEvent) => event.stopPropagation()

export function getHost(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

function StackAvatar({ stack }: { stack: StackGroup<unknown>['stack'] }) {
  const iconUri = stack.icon_uri
  const isGenericFrontendIcon =
    stack.site && (iconUri === 'app://qovery-console/cloudfront' || iconUri === 'app://qovery-console/application')
  const icon = isGenericFrontendIcon ? undefined : ServiceIcons[iconUri as IconURI]

  return (
    <Avatar
      size="custom"
      radius="none"
      className="h-5 w-5 shrink-0"
      fallback={
        icon ? (
          <img
            src={icon.icon}
            alt={icon.title}
            className={clsx(
              'max-h-full max-w-full rounded-sm object-contain',
              icon.className,
              iconUri === 'app://qovery-console/nextjs' && 'dark:invert'
            )}
          />
        ) : (
          <span role="img" aria-label={stack.site ? 'Static frontend' : 'Stack'} className="flex">
            <Icon iconName="layer-group" iconStyle="regular" className="text-base text-neutral-subtle" />
          </span>
        )
      }
    />
  )
}

export function StackNameCell({
  group,
  isExpanded,
  controls,
  onToggle,
}: {
  group: StackGroup<unknown>
  isExpanded: boolean
  controls: string
  onToggle: () => void
}) {
  const { stack } = group
  const siteUrl = stack.site?.url

  return (
    <div className="flex h-full min-w-0 items-center gap-2.5 text-sm">
      <StackAvatar stack={stack} />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1">
          <Tooltip content={stack.name}>
            <span className="truncate font-medium">{stack.name}</span>
          </Tooltip>
          <Button
            type="button"
            variant="plain"
            color="neutral"
            size="xs"
            iconOnly
            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${stack.name}`}
            aria-expanded={isExpanded}
            aria-controls={isExpanded ? controls : undefined}
            onClick={(event) => {
              event.stopPropagation()
              onToggle()
            }}
          >
            <Icon
              iconName={isExpanded ? 'chevron-down' : 'chevron-right'}
              iconStyle="regular"
              className="text-xs text-neutral-subtle"
            />
          </Button>
        </span>
        {siteUrl && (
          <ExternalLink href={siteUrl} color="subtle" size="ssm" className="min-w-0 font-normal" onClick={stopRowClick}>
            <span className="min-w-0 truncate">{getHost(siteUrl)}</span>
          </ExternalLink>
        )}
      </span>
    </div>
  )
}

export function StackLastOperationCell({ group }: { group: StackGroup<unknown> }) {
  const { operationStatus, lastOperationAt } = group

  if (!operationStatus || !lastOperationAt) {
    return <span className="text-sm font-normal text-neutral-subtle">No operations yet</span>
  }

  const hasError = operationStatus === 'DEPLOYMENT_ERROR' || operationStatus === 'DELETE_ERROR'

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-4 text-sm">
      <div className="flex items-center gap-2">
        <DeploymentAction status={operationStatus} iconClassName="text-neutral-subtle" />
        <span className="text-neutral-subtle">{timeAgo(new Date(lastOperationAt))} ago</span>
      </div>
      <StatusChip status={operationStatus} variant={hasError ? 'default' : 'monochrome'} />
    </div>
  )
}

export function CommitChip({ commitId }: { commitId: string }) {
  return (
    <Tooltip content="Copy commit ID">
      <span onClick={stopRowClick}>
        <CopyToClipboard text={commitId}>
          <Button type="button" variant="outline" color="neutral" size="xs" className="w-[84px] justify-center pl-1">
            <Icon iconName="code-commit" className="w-4" />
            {commitId.substring(0, 7)}
          </Button>
        </CopyToClipboard>
      </span>
    </Tooltip>
  )
}

function SiteSourceVersion({ source }: { source: BlueprintStackListSiteSource }) {
  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2 text-neutral">
          <Icon className="h-3 w-3 shrink-0 text-inherit" name={source.provider} />
          <ExternalLink
            href={source.url}
            underline
            color="neutral"
            size="ssm"
            withIcon={false}
            className="min-w-0 font-normal"
            onClick={stopRowClick}
          >
            <span className="min-w-0 truncate" title={source.name}>
              {source.name}
            </span>
          </ExternalLink>
        </div>
        <div className="flex min-w-0 items-center gap-2 text-neutral-subtle">
          <Icon className="h-3 w-3 shrink-0 text-inherit" iconName="code-branch" iconStyle="regular" />
          <ExternalLink
            href={buildGitProviderUrl(source.url, source.branch)}
            underline
            color="neutral"
            size="ssm"
            withIcon={false}
            className="min-w-0 overflow-hidden font-normal"
            onClick={stopRowClick}
          >
            <span className="min-w-0 truncate" title={source.branch}>
              {source.branch}
            </span>
          </ExternalLink>
        </div>
      </div>
      {source.commit_id && <CommitChip commitId={source.commit_id} />}
    </div>
  )
}

export function CatalogVersion({ tag, isUpToDate = false }: { tag: string | null; isUpToDate?: boolean }) {
  const version = getStackVersion(tag)

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2 text-neutral">
        <Icon className="h-3 w-3 shrink-0 text-inherit" name={BLUEPRINT_CATALOG_GIT_REPOSITORY.provider} />
        <ExternalLink
          href={BLUEPRINT_CATALOG_GIT_REPOSITORY.url}
          underline
          color="neutral"
          size="ssm"
          withIcon={false}
          className="min-w-0 font-normal"
          onClick={stopRowClick}
        >
          <span className="min-w-0 truncate" title={BLUEPRINT_CATALOG_GIT_REPOSITORY.name}>
            {BLUEPRINT_CATALOG_GIT_REPOSITORY.name}
          </span>
        </ExternalLink>
      </div>
      {isUpToDate ? (
        <BlueprintUpToDateBadge />
      ) : version ? (
        <Badge variant="surface" className="gap-1 whitespace-nowrap font-medium">
          <Icon iconName="tag" className="w-3" />
          {version}
        </Badge>
      ) : null}
    </div>
  )
}

export function StackVersionCell({ group }: { group: StackGroup<unknown> }) {
  const { stack } = group

  if (stack.site) {
    return stack.site.source ? (
      <SiteSourceVersion source={stack.site.source} />
    ) : (
      <span className="text-ssm font-normal text-neutral-subtle">No Git source available</span>
    )
  }

  return <CatalogVersion tag={stack.tag} />
}
