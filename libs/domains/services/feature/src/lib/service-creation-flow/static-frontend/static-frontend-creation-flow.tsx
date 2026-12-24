import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type GitProviderEnum, type GitRepository } from 'qovery-typescript-axios'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Accordion, Button, FunnelFlow, FunnelFlowBody, InputSelect, InputText, StatusChip } from '@qovery/shared/ui'
import { useDebounce } from '@qovery/shared/util-hooks'
import {
  type FrontendRetry,
  HostingCleanupError,
  useCreateStaticFrontend,
} from '../../hooks/use-create-static-frontend/use-create-static-frontend'
import { useEnvironment } from '../../hooks/use-environment/use-environment'
import { pendingFrontends } from '../../utils/frontend-deployment/frontend-deployment'
import { BlueprintSection } from '../blueprint/blueprint-configuration-view/blueprint-creation-components/blueprint-section/blueprint-section'
import { STATIC_FRONTEND_FRAMEWORKS, detectFramework, detectNginxOutput, publicManifestUrl } from './frontend-presets'
import { FrontendProgress } from './frontend-progress'
import { StaticFrontendVariablesAccordion } from './static-frontend-sections/static-frontend-sections'
import {
  getBucketNameError,
  toServiceSlug,
  validDockerfilePath,
  validSiteFolder,
} from './static-frontend-utils/static-frontend-utils'

// Field names expected by GitRepositorySettings, shared with the application and job creation flows.
interface StaticFrontendGitFormValues {
  provider?: keyof typeof GitProviderEnum
  git_token_id?: string | null
  git_token_name?: string
  is_public_repository?: boolean
  repository: string
  git_repository?: GitRepository
  branch: string
  root_path: string
}

export interface StaticFrontendCreationFlowProps {
  onExit: () => void
}

export function StaticFrontendCreationFlow({ onExit }: StaticFrontendCreationFlowProps) {
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const { data: environment } = useEnvironment({ environmentId, suspense: true })
  const [openSections, setOpenSections] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [cleanup, setCleanup] = useState<{ executionId?: string }>()
  const [retry, setRetry] = useState<FrontendRetry>()
  const methods = useForm<StaticFrontendGitFormValues>({
    mode: 'onChange',
    defaultValues: { repository: '', branch: '', root_path: '/', is_public_repository: false },
  })
  const [repository = '', branch = '', rootPath = '', provider, selected, isPublic] = useWatch({
    control: methods.control,
    name: ['repository', 'branch', 'root_path', 'provider', 'git_repository', 'is_public_repository'],
  })
  const gitUrl = isPublic ? repository : selected?.url
  const { isValid } = methods.formState
  const isRepositoryReady = Boolean(
    provider && gitUrl && repository.trim() && branch.trim() && rootPath.trim() && isValid
  )
  const [nameOverride, setNameOverride] = useState<string>()
  const [bucketOverride, setBucketOverride] = useState<string>()
  const [dockerfile, setDockerfile] = useState('Dockerfile')
  const [preset, setPreset] = useState<string>()
  const manifestUrl =
    (isPublic || selected?.is_private === false) && gitUrl && isRepositoryReady
      ? publicManifestUrl(gitUrl, branch, rootPath.trim())
      : undefined
  const debouncedUrl = useDebounce(manifestUrl, 300)
  const manifest = debouncedUrl === manifestUrl ? manifestUrl : undefined
  const { data: detected, isFetching } = useQuery({
    queryKey: ['public-frontend-settings', manifest],
    enabled: Boolean(manifest),
    staleTime: 60000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!manifest) return null
      const read = async (url: string) => {
        try {
          const response = await fetch(url, {
            signal,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
          })
          return response.ok ? await response.text() : null
        } catch {
          return null
        }
      }
      const [pkg, file] = await Promise.all([read(manifest), read(manifest.replace(/package\.json$/, 'Dockerfile'))])
      const output = file ? detectNginxOutput(file) : undefined
      try {
        return { framework: pkg ? detectFramework(JSON.parse(pkg)) : null, output }
      } catch {
        return { framework: null, output }
      }
    },
  })
  const framework = STATIC_FRONTEND_FRAMEWORKS.find((item) => item.id === (preset ?? detected?.framework))
  const [folderOverride, setFolderOverride] = useState<string>()
  const imageFolder = dockerfile.trim() === 'Dockerfile' ? detected?.output : undefined
  const suggestedFolder =
    imageFolder ?? (framework && framework.id !== 'other' ? '/app/' + framework.outputDirectory : '')
  const siteFolder = retry?.siteFolder ?? folderOverride ?? suggestedFolder
  const [variables, setVariables] = useState<VariableData[]>([])
  // Never send secrets configured for one repository to another Dockerfile.
  const source = JSON.stringify([provider, isPublic, repository, gitUrl, branch, rootPath])
  const [configuredSource, setConfiguredSource] = useState(source)
  if (configuredSource !== source) {
    setConfiguredSource(source)
    if (variables.length) setVariables([])
    setPreset(undefined)
    setDockerfile('Dockerfile')
    if (!retry) {
      setNameOverride(undefined)
      setBucketOverride(undefined)
      setFolderOverride(undefined)
    }
  }
  const name =
    retry?.name ??
    nameOverride ??
    toServiceSlug(
      repository
        .replace(/\.git$/, '')
        .split('/')
        .pop() ?? ''
    )
  const bucketName = bucketOverride ?? retry?.bucketName ?? name
  const replacing = Boolean(retry && !retry.hostingRemoved && bucketName !== retry.bucketName)
  const nameError = /^qovery(?:-|$)/i.test(name)
    ? 'Choose a name other than qovery or one starting with qovery-.'
    : getBucketNameError(name)
  const bucketError = getBucketNameError(bucketName)
  const {
    mutateAsync: deploy,
    isLoading: isDeploying,
    error: deployError,
    reset,
    data: accepted,
    variables: submitted,
  } = useCreateStaticFrontend()
  const supported =
    environment?.cloud_provider?.provider === 'AWS' &&
    environment.mode &&
    environment.mode !== 'PRODUCTION' &&
    environment.cluster_id
  const advancedInvalid =
    !validDockerfilePath(dockerfile.trim()) || (bucketOverride !== undefined && Boolean(bucketError))
  const canDeploy =
    supported &&
    isRepositoryReady &&
    Boolean(framework) &&
    !nameError &&
    !bucketError &&
    !advancedInvalid &&
    validSiteFolder(siteFolder.trim()) &&
    manifestUrl === manifest &&
    !isFetching
  const handleDeploy = methods.handleSubmit(async (values) => {
    if (!canDeploy || !environment?.cluster_id || !values.provider || !gitUrl || isDeploying || accepted) return
    if ((replacing || retry?.hostingRemoved) && !confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    setCleanup(undefined)
    try {
      const { id, deployment_id } = await deploy({
        retry,
        onCleanup: (executionId) => setCleanup({ executionId }),
        onHostingRemoved: () => setRetry((current) => current && { ...current, hostingRemoved: true }),
        onVersionsChange: (versions) => setRetry((current) => current && { ...current, versions }),
        projectId,
        environmentId,
        clusterId: environment.cluster_id,
        bucketName,
        name,
        git: {
          provider: values.provider,
          url: gitUrl,
          git_token_id: isPublic ? undefined : values.git_token_id ?? undefined,
          branch,
          root_path: rootPath.trim(),
          dockerfile_path: dockerfile.trim(),
        },
        siteFolder: siteFolder.trim(),
        variables,
      })
      pendingFrontends.set(environmentId, { id, deployment_id })
      setRetry(undefined)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (/bucket|hosting/i.test(message)) setOpenSections(['hosting'])
      else if (/variable|secret/i.test(message)) setOpenSections(['variables'])
      return
    }
  })

  const cleanupFailed = deployError instanceof HostingCleanupError
  const working = isDeploying && (replacing || retry?.hostingRemoved)
  const logsUrl =
    '/organization/' +
    organizationId +
    '/project/' +
    projectId +
    '/environment/' +
    environmentId +
    '/deployment/' +
    cleanup?.executionId
  if (accepted && submitted) {
    return (
      <FrontendProgress
        created={accepted}
        onEdit={(canChangePrefix) => {
          setBucketOverride(submitted.bucketName)
          setRetry({
            canChangePrefix,
            versions: accepted.versions,
            created: accepted,
            buildId: accepted.buildId,
            name: submitted.name,
            bucketName: submitted.bucketName ?? submitted.name,
            siteFolder: submitted.siteFolder,
          })
          setOpenSections([canChangePrefix ? 'hosting' : 'variables'])
          reset()
        }}
        clusterId={submitted.clusterId}
        name={submitted.name}
        repository={submitted.git.url}
        branch={submitted.git.branch ?? branch}
        framework={framework}
        onExit={onExit}
      />
    )
  }

  if (!supported)
    return (
      <FunnelFlow totalSteps={1} currentStep={1} currentTitle="Frontend configuration" onExit={onExit}>
        <FunnelFlowBody>
          <p>Static frontends require a non-production AWS environment.</p>
        </FunnelFlowBody>
      </FunnelFlow>
    )
  return (
    <FormProvider {...methods}>
      <FunnelFlow
        totalSteps={2}
        currentStep={1}
        currentTitle="Frontend configuration"
        onExit={isDeploying ? undefined : onExit}
      >
        <FunnelFlowBody customContentWidth="max-w-[684px]">
          <header className="mb-5">
            <h1 className="text-2xl font-medium leading-8 text-neutral">Deploy a frontend</h1>
            <p className="mt-2 text-sm leading-5 text-neutral-subtle">
              {retry
                ? retry.canChangePrefix
                  ? 'Check your S3 bucket prefix before redeploying.'
                  : 'Update your build and redeploy to the same site.'
                : 'Choose a Git repository to publish your static site.'}
            </p>
          </header>
          <fieldset disabled={isDeploying || confirming || cleanupFailed} className="flex min-w-0 flex-col gap-3 pb-40">
            <BlueprintSection title="Repository" iconName="code-branch" active>
              <GitRepositorySettings
                gitDisabled={isDeploying}
                organizationId={organizationId}
                rootPathLabel="Root directory"
                rootPathHint="Build context in the repository."
              />
              {variables.length > 0 && (
                <p className="text-sm text-neutral-subtle">Changing the source clears environment variables.</p>
              )}
            </BlueprintSection>
            <BlueprintSection title="Build settings" iconName="hammer" active={isRepositoryReady}>
              {isRepositoryReady && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InputText
                      name="service-name"
                      disabled={Boolean(retry)}
                      label="Name"
                      value={name}
                      onChange={(event) => setNameOverride(event.currentTarget.value)}
                      error={nameError}
                    />
                    <InputSelect
                      label="Application Preset"
                      value={framework?.id}
                      placeholder="Choose a framework"
                      options={STATIC_FRONTEND_FRAMEWORKS.map(({ id, name, icon }) => ({
                        value: id,
                        label: name,
                        icon: icon ? <img src={icon} alt="" className="h-4 w-4" /> : undefined,
                      }))}
                      onChange={(value) => setPreset(Array.isArray(value) ? value[0] : value)}
                      isLoading={isFetching}
                    />
                  </div>
                  <section className="-mx-4 flex flex-col gap-3 border-t border-neutral px-4 pt-4">
                    <h3 className="text-sm font-medium text-neutral">Build & Output settings</h3>
                    <InputText
                      name="dockerfile"
                      label="Dockerfile path"
                      value={dockerfile}
                      onChange={(event) => {
                        setDockerfile(event.currentTarget.value)
                        if (retry) setVariables((current) => current.filter((v) => !v.isSecret))
                      }}
                      hint={retry ? 'Changing this path clears build secrets.' : 'Relative to the root directory.'}
                      error={
                        validDockerfilePath(dockerfile.trim())
                          ? undefined
                          : 'Enter a relative path without . or .. segments.'
                      }
                    />
                    <InputText
                      name="site-folder"
                      disabled={Boolean(retry)}
                      label="Output directory"
                      value={siteFolder}
                      onChange={(event) => setFolderOverride(event.currentTarget.value)}
                      placeholder="/usr/share/nginx/html"
                      hint={
                        retry
                          ? 'Your Dockerfile must output the site to this directory.'
                          : imageFolder && folderOverride === undefined
                            ? undefined
                            : 'Folder in the final image containing index.html and 404.html. Exclude secrets.'
                      }
                      error={
                        siteFolder && !validSiteFolder(siteFolder.trim())
                          ? 'Use an absolute directory such as /app/dist, without . or .. segments.'
                          : undefined
                      }
                    />
                    {!retry && folderOverride !== undefined && suggestedFolder && siteFolder !== suggestedFolder && (
                      <Button
                        type="button"
                        className="w-fit"
                        variant="plain"
                        size="sm"
                        onClick={() => setFolderOverride(undefined)}
                      >
                        Use {suggestedFolder}
                      </Button>
                    )}
                  </section>
                  <Accordion.Root
                    type="multiple"
                    className="-mx-4 -mb-4"
                    value={openSections}
                    onValueChange={(next) => {
                      if (bucketOverride !== undefined && Boolean(bucketError) && !next.includes('hosting')) return
                      setOpenSections(next)
                    }}
                  >
                    <Accordion.Item
                      value="hosting"
                      className="mt-0 border-t border-neutral first:rounded-t-none data-[state=open]:bg-surface-neutral-subtle"
                    >
                      <h3>
                        <Accordion.Trigger
                          aria-label="Hosting"
                          className="w-full cursor-pointer gap-2 bg-transparent px-4 font-medium text-neutral focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-brand-strong"
                          iconClassName="text-xs"
                        >
                          Hosting
                          <span className="ml-auto truncate text-xs font-normal text-neutral-subtle">
                            {bucketName ? 'S3 · ' + bucketName : 'S3 + CloudFront'}
                          </span>
                        </Accordion.Trigger>
                      </h3>
                      <Accordion.Content className="-mx-px rounded-t-lg border-x border-t border-neutral bg-surface-neutral p-4">
                        <InputText
                          name="bucket-name"
                          disabled={Boolean(retry && !retry.canChangePrefix)}
                          label="S3 bucket prefix"
                          value={bucketName}
                          onChange={(event) => setBucketOverride(event.currentTarget.value)}
                          hint="Use a prefix allowed by your AWS policy. Qovery adds a unique suffix."
                          error={bucketError}
                        />
                      </Accordion.Content>
                    </Accordion.Item>
                    <StaticFrontendVariablesAccordion
                      key={source}
                      variables={variables}
                      onVariablesChange={setVariables}
                      disabled={isDeploying}
                    />
                  </Accordion.Root>
                </>
              )}
            </BlueprintSection>
          </fieldset>

          <footer className="fixed bottom-0 left-1/2 z-10 w-full max-w-[620px] -translate-x-1/2 border-t border-neutral bg-background py-4">
            {working || cleanupFailed ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <div role={cleanupFailed ? 'alert' : 'status'} className="flex items-center gap-2">
                  <StatusChip disabledTooltip status={cleanupFailed ? 'DEPLOYMENT_ERROR' : 'DEPLOYING'} />
                  {cleanupFailed ? (
                    deployError.message
                  ) : (
                    <div>
                      <p>
                        {retry?.hostingRemoved
                          ? 'Creating hosting…'
                          : cleanup
                            ? 'Removing previous hosting…'
                            : 'Updating build settings…'}
                      </p>
                      <p className="text-xs text-neutral-subtle">Keep this window open until the deployment starts.</p>
                    </div>
                  )}
                </div>
                {cleanup?.executionId && (
                  <a className="shrink-0 underline" href={logsUrl} target="_blank" rel="noopener noreferrer">
                    View logs
                  </a>
                )}
              </div>
            ) : confirming ? (
              <div className="space-y-3">
                <p id="hosting-confirmation" className="text-sm text-neutral">
                  {retry?.hostingRemoved ? (
                    'Check that the replacement doesn’t already exist before retrying.'
                  ) : (
                    <>
                      This deletes the failed hosting and recreates it with the S3 prefix{' '}
                      <strong className="break-all">{bucketName}</strong>. Your Build is kept.
                    </>
                  )}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="lg"
                    color="neutral"
                    variant="outline"
                    onClick={() => setConfirming(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="flex-1 justify-center"
                    aria-describedby="hosting-confirmation"
                    disabled={!canDeploy}
                    onClick={handleDeploy}
                  >
                    {retry?.hostingRemoved ? 'Confirm retry' : 'Confirm replacement'}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                size="lg"
                className="w-full justify-center"
                disabled={!canDeploy || isDeploying}
                loading={isDeploying}
                onClick={handleDeploy}
              >
                {retry?.hostingRemoved
                  ? 'Retry hosting creation'
                  : replacing
                    ? 'Replace hosting & redeploy'
                    : retry
                      ? 'Redeploy'
                      : 'Deploy'}
              </Button>
            )}
          </footer>
        </FunnelFlowBody>
      </FunnelFlow>
    </FormProvider>
  )
}

export default StaticFrontendCreationFlow
