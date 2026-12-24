import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type BlueprintCreationResponse, type BlueprintDetailsResponse } from 'qovery-typescript-axios'
import { useLayoutEffect, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import { LiveElapsedDuration } from '@qovery/shared/console-shared'
import { Button, FunnelFlow, FunnelFlowBody, Icon, Section, StatusChip, Tooltip } from '@qovery/shared/ui'
import { dateDifference } from '@qovery/shared/util-dates'
import { queries } from '@qovery/state/util-queries'
import {
  cloudFrontUrl,
  frontendDeploymentKey,
  frontendUrlKey,
} from '../../hooks/use-deploy-static-frontend/use-frontend-deployment'
import { type FrontendLine, useFrontendLogs } from '../../hooks/use-deploy-static-frontend/use-frontend-logs'
import { type StaticFrontendFramework } from './frontend-presets'

interface FrontendProgressProps {
  created: BlueprintCreationResponse
  clusterId: string
  name: string
  repository: string
  branch: string
  framework?: StaticFrontendFramework
  onEdit: (canChangePrefix: boolean) => void
  onExit: () => void
}

function deploymentState(stack: BlueprintDetailsResponse | undefined, id: string) {
  const deployment = stack?.latest_deployment
  if (!deployment) return 'pending'
  if (deployment.id !== id || deployment.phase === 'DELETING') return 'replaced'
  return match(deployment.status)
    .with('RUNNING', () => 'published' as const)
    .with('FAILED', 'CANCELED', 'INTERNAL_ERROR', () => 'stopped' as const)
    .otherwise(() => 'pending' as const)
}

function useProgress(created: BlueprintCreationResponse) {
  const client = useQueryClient()
  const { environment_id: environmentId, deployment_id: id } = created
  const stack = useQuery({
    ...queries.services.blueprint({ blueprintId: created.id }),
    retry: 1,
    refetchOnWindowFocus: (data) => deploymentState(data.state.data, id) === 'pending',
    refetchInterval: (data) => (deploymentState(data, id) === 'pending' ? 5000 : false),
    onSuccess(data) {
      if (deploymentState(data, id) === 'pending') return
      // Only the list needs a notification if the user left before completion.
      client.setQueryData<BlueprintCreationResponse | null>(frontendDeploymentKey(environmentId), (pending) =>
        pending?.deployment_id === id ? null : pending
      )
    },
  })
  const state = deploymentState(stack.data, id)
  const deployment = state === 'replaced' ? undefined : stack.data?.latest_deployment
  const history = useQuery({
    ...queries.environments.deploymentHistoryV2({ environmentId, pageSize: 10 }),
    enabled: deployment?.phase === 'DEPLOYING_STAGES' && state === 'pending',
    refetchInterval: 5000,
    retry: false,
    select: (runs) => runs?.find((run) => run.identifier.execution_id === deployment?.execution_id)?.stages,
  })
  const urlKey = frontendUrlKey(stack.data)
  const output = useQuery({
    ...queries.variables.list({ parentId: environmentId, scope: 'ENVIRONMENT', isSecret: false }),
    enabled: state === 'published' && Boolean(urlKey),
    staleTime: 0,
    select: (variables) => cloudFrontUrl(variables?.find((v) => v.key === urlKey)?.value),
  })
  const members = stack.data?.members?.filter((member) => member.service_type === 'TERRAFORM') ?? []
  const hosting = (['storage', 'cdn'] as const).flatMap((key) => {
    const id = members.find((member) => member.stage === key)?.service_id
    if (!id || history.isError) return []
    const stage = history.data?.find((stage) => stage.services.some((service) => service.identifier.service_id === id))
    if (!stage) return []
    const name = key === 'storage' ? 'Storage' : 'Content delivery (CDN)'
    const label = match(stage.status)
      .with('ONGOING', () => (key === 'storage' ? 'Setting up storage…' : 'Configuring content delivery (CDN)…'))
      .with('DONE', () => name + ' ready')
      .with('QUEUED', () => name + ' queued')
      .with('ERROR', () => name + ' setup failed')
      .with('SKIPPED', () => name + ' skipped')
      .with('CANCELED', () => name + ' setup canceled')
      .exhaustive()
    return [{ key, status: stage.status, label }]
  })
  const infrastructureReady = hosting.length === 2 && hosting.every(({ status }) => status === 'DONE')
  return { state, deployment, hosting, infrastructureReady, stack, output }
}

export function FrontendProgress({
  created,
  clusterId,
  name,
  repository,
  branch,
  framework,
  onEdit,
  onExit,
}: FrontendProgressProps) {
  const { state, deployment, hosting, infrastructureReady, stack, output } = useProgress(created)
  const { organizationId, projectId } = useParams({ strict: false })
  const failedStage = deployment?.failed_member
  const failedService = stack.data?.members?.find(
    (member) => member.stage === failedStage && member.service_type === 'TERRAFORM'
  )?.service_id
  const execution = deployment?.execution_id
  const checkStorage =
    deployment?.status === 'FAILED' && failedStage === 'storage' && Boolean(execution && failedService)
  const diagnosis = useQuery({
    ...queries.services.bucketCreationDenied(created.environment_id, execution ?? '', failedService ?? ''),
    enabled: checkStorage,
    retry: false,
  })
  const denied = checkStorage && diagnosis.data === true
  const checking = checkStorage && (diagnosis.isLoading || diagnosis.isFetching)
  const diagnosisFailed = checkStorage && diagnosis.isError && !checking
  const logBase = `/organization/${organizationId}/project/${projectId}/environment/${created.environment_id}`
  const logs = failedService
    ? `${logBase}/service/${failedService}/deployments/logs/${execution}`
    : `${logBase}/deployment/${execution}`
  const published = state === 'published'
  const stopped = state === 'stopped'
  const publisher = stack.data?.members?.find((member) => member.service_type === 'PUBLISHER')
  const feed = useFrontendLogs({
    clusterId,
    environmentId: created.environment_id,
    publisherId: publisher?.service_id,
    executionId: deployment?.phase === 'DEPLOYING_STAGES' ? deployment.execution_id : undefined,
    finished: state !== 'pending',
  })
  const built = published || feed.built
  const ready = built || feed.build.length > 0 || infrastructureReady || deployment?.failed_member === 'site'
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const title = match(state)
    .with('published', () => 'Frontend published')
    .with('stopped', () => (deployment?.status === 'CANCELED' ? 'Deployment canceled' : 'Deployment failed'))
    .with('replaced', () => 'Deployment no longer current')
    .otherwise(() => (stack.isError ? 'Status unavailable' : 'Deploying ' + name))
  const steps = [
    {
      label: 'Set up hosting',
      info: 'Qovery creates an Amazon S3 bucket for your files and a CloudFront distribution to serve them.',
      complete: ready,
      lines: undefined,
    },
    {
      label: 'Build',
      info: 'Qovery runs your Dockerfile to generate the static files. Logs show the latest 500 lines.',
      complete: built,
      lines: feed.build,
    },
    {
      label: 'Publish',
      info: 'Qovery uploads the files from your output directory to S3 and makes them available through CloudFront.',
      complete: published,
      lines: feed.publish,
    },
  ]
  const frameworkLabel = framework && framework.id !== 'other' ? framework.name : 'Dockerfile'
  const repoPath = repository
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/$/, '')
    .replace(/\.git$/, '')
  const current = steps.findIndex((step) => !step.complete)
  return (
    <FunnelFlow totalSteps={2} currentStep={2} currentTitle="Frontend deployment" onExit={onExit}>
      <FunnelFlowBody customContentWidth="max-w-[684px]">
        <header className="mb-5">
          <h1 className="text-2xl font-medium leading-8 text-neutral">Deploy a frontend</h1>
        </header>
        <div className="flex flex-col gap-3 pb-24 text-sm [overflow-wrap:anywhere]">
          <section
            aria-label="Deployment summary"
            className="flex items-center gap-3 rounded-xl border border-neutral bg-surface-neutral p-4 shadow-sm"
          >
            <Tooltip content={frameworkLabel}>
              <span
                role="img"
                tabIndex={0}
                aria-label={frameworkLabel}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-neutral bg-surface-neutral-subtle focus-visible:outline-brand-strong"
              >
                {framework?.icon ? (
                  <img src={framework.icon} alt="" className="size-6" />
                ) : (
                  <Icon iconName="code" iconStyle="regular" className="text-neutral-subtle" />
                )}
              </span>
            </Tooltip>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-medium text-neutral">{name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-subtle">
                <span>{repoPath}</span>
                <span className="flex min-w-0 items-center gap-1.5">
                  <Icon iconName="code-branch" iconStyle="regular" className="text-xs" />
                  {branch}
                </span>
              </div>
            </div>
            {stopped && (
              <Button
                type="button"
                size="sm"
                color="neutral"
                variant="outline"
                disabled={checking || diagnosisFailed}
                onClick={() => onEdit(denied)}
              >
                <Icon iconName="pen" iconStyle="regular" />
                Edit
              </Button>
            )}
          </section>
          <Section className="divide-y divide-neutral rounded-xl border border-neutral bg-surface-neutral shadow-sm">
            <div className="flex items-center justify-between gap-3 p-4">
              <h2 role="status" className="flex items-center gap-2 text-base font-medium">
                <Icon iconName="rocket" iconStyle="regular" />
                {title}
              </h2>
              {deployment?.started_at &&
                (deployment.terminated_at ? (
                  <span className="text-neutral-subtle">
                    {dateDifference(new Date(deployment.terminated_at), new Date(deployment.started_at))}
                  </span>
                ) : (
                  <LiveElapsedDuration createdAt={deployment.started_at} />
                ))}
            </div>
            {state === 'replaced' ? (
              <p className="p-4">Open the environment to follow the latest deployment.</p>
            ) : stack.isError ? (
              <p className="p-4">We couldn’t refresh the status. Trying again…</p>
            ) : (
              steps.map(({ label, lines, info, complete }, i) => {
                const active = i === current
                const failed = active && stopped
                const open = expanded[label] ?? (active && Boolean(lines))
                const status = match({ complete, failed, active })
                  .with({ complete: true }, () => 'DEPLOYED' as const)
                  .with({ failed: true }, () => 'DEPLOYMENT_ERROR' as const)
                  .with({ active: true }, () => 'DEPLOYING' as const)
                  .otherwise(() => 'QUEUED' as const)
                const caption = match(status)
                  .with('DEPLOYED', () => 'Done')
                  .with('DEPLOYMENT_ERROR', () => (deployment?.status === 'CANCELED' ? 'Canceled' : 'Failed'))
                  .with('DEPLOYING', () => 'In progress')
                  .otherwise(() => (stopped ? 'Skipped' : 'Waiting'))
                return (
                  <div key={label}>
                    <div className="relative flex items-center px-4">
                      {lines ? (
                        <button
                          type="button"
                          className="flex min-w-0 items-center gap-2 py-4 text-left font-medium after:absolute after:inset-0 focus-visible:outline-brand-strong"
                          aria-labelledby={'frontend-label-' + i + ' frontend-status-' + i}
                          aria-expanded={open}
                          aria-controls={'frontend-step-' + i}
                          onClick={() => setExpanded((prev) => ({ ...prev, [label]: !open }))}
                        >
                          <Icon
                            iconName={open ? 'chevron-down' : 'chevron-right'}
                            className="w-3 text-xs text-neutral-subtle"
                          />
                          <span id={'frontend-label-' + i}>{label}</span>
                        </button>
                      ) : (
                        <span className="py-4 pl-5 font-medium">{label}</span>
                      )}
                      <Tooltip content={info} classNameContent="max-w-64">
                        <button
                          type="button"
                          aria-label={'About ' + label}
                          className="relative flex size-7 shrink-0 items-center justify-center rounded text-neutral-subtle focus-visible:outline-brand-strong"
                        >
                          <Icon iconName="circle-info" iconStyle="regular" />
                        </button>
                      </Tooltip>
                      <span
                        id={'frontend-status-' + i}
                        className="ml-auto flex shrink-0 items-center gap-2 text-xs font-normal text-neutral-subtle"
                      >
                        <StatusChip disabledTooltip status={status} />
                        {caption}
                      </span>
                    </div>
                    {i === 0 && active && state === 'pending' && hosting.length > 0 && (
                      <ul
                        aria-label="Hosting progress"
                        aria-live="polite"
                        className="-mt-2 space-y-2.5 pb-4 pl-9 pr-4 text-xs text-neutral-subtle"
                      >
                        {hosting.map(({ key, status, label }) => (
                          <li key={key} className="flex items-center gap-2">
                            <StatusChip disabledTooltip status={status} />
                            <span className={status === 'ONGOING' ? 'text-neutral' : undefined}>{label}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {lines && (
                      <div hidden={!open} id={'frontend-step-' + i}>
                        {open && (
                          <LogOutput
                            label={label}
                            lines={lines}
                            empty={
                              feed.unavailable
                                ? 'Logs are unavailable.'
                                : active && !stopped
                                  ? 'Waiting for logs…'
                                  : 'No logs available.'
                            }
                          />
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
            {stopped && (
              <div className="flex flex-wrap items-center gap-3 p-4">
                <p role="alert" className="min-w-0 flex-1 text-negative">
                  {deployment?.status === 'CANCELED'
                    ? title
                    : checking
                      ? 'Checking S3 permissions…'
                      : diagnosisFailed
                        ? 'Couldn’t load the storage logs. Retry the check to edit hosting.'
                        : denied
                          ? 'AWS denied permission to create the S3 bucket. Select Edit to change the bucket prefix or contact your AWS administrator.'
                          : failedStage === 'storage'
                            ? 'We couldn’t set up S3 storage. Check the deployment logs for details.'
                            : failedStage === 'cdn'
                              ? 'We couldn’t set up CloudFront. Check the deployment logs for details.'
                              : deployment?.error_message || title}
                </p>
                {diagnosisFailed && (
                  <Button
                    type="button"
                    size="sm"
                    color="neutral"
                    variant="outline"
                    onClick={() => void diagnosis.refetch()}
                  >
                    Retry check
                  </Button>
                )}
                {execution && deployment?.phase === 'DEPLOYING_STAGES' && deployment.status !== 'CANCELED' && (
                  <Button
                    type="button"
                    size="sm"
                    color="neutral"
                    variant="outline"
                    onClick={() => window.open(logs, '_blank', 'noopener,noreferrer')}
                  >
                    View logs <Icon iconName="arrow-up-right-from-square" />
                  </Button>
                )}
              </div>
            )}
            {state === 'pending' && (
              <p className="p-4 text-neutral-subtle">You can close this window and your deployment will continue.</p>
            )}
            {published && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                {output.data ? (
                  <>
                    <span>{output.data}</span>
                    <Button onClick={() => window.open(output.data, '_blank', 'noopener,noreferrer')}>
                      Open site <Icon iconName="arrow-up-right-from-square" />
                    </Button>
                  </>
                ) : (
                  <>
                    <span>{output.isFetching ? 'Getting your site URL…' : 'Your site URL is unavailable.'}</span>
                    {frontendUrlKey(stack.data) && (
                      <Button
                        variant="outline"
                        color="neutral"
                        loading={output.isFetching}
                        onClick={() => void output.refetch()}
                      >
                        Refresh URL
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
          </Section>
        </div>
        <footer className="fixed bottom-0 left-1/2 z-10 w-full max-w-[620px] -translate-x-1/2 border-t border-neutral bg-background py-4">
          <Button type="button" size="lg" className="w-full justify-center" onClick={onExit}>
            Go to environment <Icon iconName="arrow-right" />
          </Button>
        </footer>
      </FunnelFlowBody>
    </FunnelFlow>
  )
}

function LogOutput({ label, lines, empty }: { label: string; lines: FrontendLine[]; empty: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && follow.current) el.scrollTop = el.scrollHeight
  }, [lines])
  return (
    <div
      role="region"
      aria-label={label + ' logs'}
      ref={ref}
      tabIndex={0}
      onScroll={(event) => {
        const el = event.currentTarget
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
      }}
      className="max-h-56 overflow-auto border-t border-neutral bg-surface-neutral-subtle px-4 py-3 font-mono text-xs leading-5 focus-visible:outline-brand-strong"
    >
      {lines.length === 0 ? (
        <span className="text-neutral-subtle">{empty}</span>
      ) : (
        lines.map((line) => (
          <div key={line.id} className="flex items-start gap-3">
            <time dateTime={line.timestamp} className="shrink-0 text-neutral-subtle">
              {line.timestamp.slice(11, 19)}
            </time>
            <span className={line.error ? 'whitespace-pre-wrap text-negative' : 'whitespace-pre-wrap'}>
              {line.text}
            </span>
          </div>
        ))
      )}
    </div>
  )
}
