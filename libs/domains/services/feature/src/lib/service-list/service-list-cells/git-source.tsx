import clsx from 'clsx'
import { type ApplicationGitRepository } from 'qovery-typescript-axios'
import { type MouseEventHandler } from 'react'
import { ExternalLink, Icon } from '@qovery/shared/ui'
import { buildGitProviderUrl } from '@qovery/shared/util-git'

interface GitSourceProps {
  repository: Pick<ApplicationGitRepository, 'provider' | 'url' | 'name'>
  branch?: string
  as?: 'div' | 'span'
  linkClassName?: string
  onClick?: MouseEventHandler<HTMLAnchorElement>
}

export function GitSource({ repository, branch, as: Row = 'div', linkClassName, onClick }: GitSourceProps) {
  return (
    <>
      <Row className="flex min-w-0 items-center gap-2 text-neutral">
        <Icon className="h-3 w-3 shrink-0 text-inherit" name={repository.provider} />
        <ExternalLink
          href={repository.url}
          underline
          color="neutral"
          size="ssm"
          withIcon={false}
          className={clsx('min-w-0', linkClassName, 'font-normal')}
          onClick={onClick}
        >
          <span className="min-w-0 truncate" title={repository.name}>
            {repository.name}
          </span>
        </ExternalLink>
      </Row>
      {branch !== undefined && (
        <Row className="flex min-w-0 items-center gap-2 text-neutral-subtle">
          <Icon className="h-3 w-3 shrink-0 text-inherit" iconName="code-branch" iconStyle="regular" />
          <ExternalLink
            href={buildGitProviderUrl(repository.url, branch)}
            underline
            color="neutral"
            size="ssm"
            withIcon={false}
            className={clsx('min-w-0', linkClassName, 'overflow-hidden font-normal')}
            onClick={onClick}
          >
            <span className="min-w-0 truncate" title={branch}>
              {branch}
            </span>
          </ExternalLink>
        </Row>
      )}
    </>
  )
}
