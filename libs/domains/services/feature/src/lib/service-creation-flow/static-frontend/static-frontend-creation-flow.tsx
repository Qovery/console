import { type IconName } from '@fortawesome/fontawesome-common-types'
import { useParams } from '@tanstack/react-router'
import { type BlueprintCreationResponse, type GitProviderEnum, type GitRepository } from 'qovery-typescript-axios'
import { type ReactNode, useEffect, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Button, Callout, FunnelFlow, FunnelFlowBody, Icon, InputText } from '@qovery/shared/ui'
import { useBlueprint } from '../../hooks/use-blueprint/use-blueprint'
import { useDeployStaticFrontend } from '../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'
import { useEnvironment } from '../../hooks/use-environment/use-environment'
import { BlueprintSection } from '../blueprint/blueprint-configuration-view/blueprint-creation-components/blueprint-section/blueprint-section'
import { StaticFrontendVariablesFields } from './static-frontend-sections/static-frontend-sections'
import {
  toServiceSlug,
  validBucketName,
  validDockerfilePath,
  validSiteFolder,
} from './static-frontend-utils/static-frontend-utils'

const SECTION_ORDER = ['repository', 'project', 'build', 'variables'] as const
type StaticFrontendSectionId = (typeof SECTION_ORDER)[number]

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

function DeploymentProgress({ created, onExit }: { created: BlueprintCreationResponse; onExit: () => void }) {
  const [polling, setPolling] = useState(true)
  const { data, error } = useBlueprint({ blueprintId: created.id, refetchInterval: polling ? 5000 : false })
  const latest = data?.latest_deployment
  const deployment = latest?.id === created.deployment_id ? latest : undefined
  const failed = deployment && ['FAILED', 'CANCELED', 'INTERNAL_ERROR'].includes(deployment.status)
  const complete = deployment?.status === 'RUNNING'
  const superseded = latest && !deployment
  useEffect(() => {
    if (complete || failed || superseded) setPolling(false)
  }, [complete, failed, superseded])
  return (
    <FunnelFlow totalSteps={1} currentStep={1} currentTitle="Frontend deployment" onExit={onExit}>
      <FunnelFlowBody customContentWidth="max-w-[684px]">
        <div role="status" className="flex flex-col gap-3">
          <h1 className="text-2xl font-medium text-neutral">
            {failed
              ? 'Deployment stopped'
              : complete
                ? 'Frontend deployed'
                : superseded
                  ? 'A newer deployment is available'
                  : 'Deploying frontend'}
          </h1>
          <p className="text-sm text-neutral-subtle">
            {failed
              ? [deployment.failed_member, deployment.error_message || deployment.status].filter(Boolean).join(' · ')
              : complete
                ? 'The deployment completed successfully.'
                : superseded
                  ? 'Check your environment for the latest status.'
                  : error
                    ? 'Unable to read the deployment status. Retrying…'
                    : deployment?.phase === 'DEPLOYING_STAGES'
                      ? 'Deploying the S3 bucket, CloudFront distribution and site…'
                      : 'Creating the stack members…'}
          </p>
          <p className="text-xs text-neutral-subtle">Deployment {created.deployment_id}</p>
          <Button className="w-fit" type="button" onClick={onExit}>
            Go to environment
          </Button>
        </div>
      </FunnelFlowBody>
    </FunnelFlow>
  )
}

export interface StaticFrontendCreationFlowProps {
  onExit: () => void
}

export function StaticFrontendCreationFlow({ onExit }: StaticFrontendCreationFlowProps) {
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const { data: environment } = useEnvironment({ environmentId, suspense: true })
  const [activeSection, setActiveSection] = useState<StaticFrontendSectionId | null>('repository')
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
  const isRepositoryReady = Boolean(provider && gitUrl && repository && branch && rootPath.trim() && isValid)
  const [nameOverride, setNameOverride] = useState<string>()
  const [dockerfile, setDockerfile] = useState('Dockerfile')
  const [siteFolder, setSiteFolder] = useState('')
  const [variables, setVariables] = useState<VariableData[]>([])
  // Never send secrets configured for one repository to another Dockerfile.
  const source = JSON.stringify([provider, isPublic, repository, gitUrl])
  const [configuredSource, setConfiguredSource] = useState(source)
  if (configuredSource !== source) {
    setConfiguredSource(source)
    setNameOverride(undefined)
    setDockerfile('Dockerfile')
    setSiteFolder('')
    setVariables([])
  }
  const name =
    nameOverride ??
    toServiceSlug(
      repository
        .replace(/\.git$/, '')
        .split('/')
        .pop() ?? ''
    )
  const { mutateAsync: deploy, isLoading: isDeploying, error: deployError, data: created } = useDeployStaticFrontend()
  const supported =
    environment?.cloud_provider?.provider === 'AWS' &&
    environment.mode &&
    environment.mode !== 'PRODUCTION' &&
    environment.cluster_id
  const isSectionValid: Record<StaticFrontendSectionId, boolean> = {
    repository: isRepositoryReady,
    project: validBucketName(name),
    build: validDockerfilePath(dockerfile.trim()) && validSiteFolder(siteFolder.trim()),
    variables: true,
  }
  const canDeploy = Boolean(supported && Object.values(isSectionValid).every(Boolean))
  const goToNextSection = (id: StaticFrontendSectionId) =>
    setActiveSection(SECTION_ORDER[SECTION_ORDER.indexOf(id) + 1] ?? null)
  const handleDeploy = methods.handleSubmit(
    async (values) => {
      if (!canDeploy || !environment?.cluster_id || !values.provider || !gitUrl || isDeploying || created) return
      try {
        await deploy({
          projectId,
          environmentId,
          clusterId: environment.cluster_id,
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
      } catch {
        // The mutation error is displayed inline so the form keeps its values.
      }
    },
    () => setActiveSection('repository')
  )

  if (created) return <DeploymentProgress created={created} onExit={onExit} />
  if (!supported)
    return (
      <FunnelFlow totalSteps={1} currentStep={1} currentTitle="Frontend configuration" onExit={onExit}>
        <FunnelFlowBody>
          <p>Static frontends require a non-production AWS environment.</p>
        </FunnelFlowBody>
      </FunnelFlow>
    )
  const renderSection = ({
    id,
    title,
    iconName,
    description,
    children,
  }: {
    id: StaticFrontendSectionId
    title: string
    iconName: IconName
    description?: string
    children: ReactNode
  }) => {
    const isActive = activeSection === id && !isDeploying
    const isCompleted = isSectionValid[id]
    const isDisabled = isDeploying || (id !== 'repository' && !isRepositoryReady)

    return (
      <BlueprintSection
        key={id}
        active={isActive}
        completed={isCompleted && !isActive}
        disabled={isDisabled}
        iconName={iconName}
        title={title}
        description={isActive ? undefined : description}
        onClick={() => setActiveSection(id)}
      >
        {isActive && (
          <>
            {children}
            <Button
              type="button"
              size="md"
              color="neutral"
              className="w-fit"
              disabled={!isSectionValid[id]}
              onClick={() => goToNextSection(id)}
            >
              {id === 'variables' ? 'Done' : 'Continue'}
              {id !== 'variables' && <Icon iconName="arrow-right" />}
            </Button>
          </>
        )}
      </BlueprintSection>
    )
  }

  return (
    <FormProvider {...methods}>
      <FunnelFlow
        totalSteps={1}
        currentStep={1}
        currentTitle="Frontend configuration"
        onExit={isDeploying ? undefined : onExit}
      >
        <FunnelFlowBody customContentWidth="max-w-[684px]">
          <header className="mb-5">
            <h1 className="text-2xl font-medium leading-8 text-neutral">Deploy a frontend</h1>
            <p className="mt-2 text-sm leading-5 text-neutral-subtle">
              Static site built from Git and served from S3 and CloudFront in your AWS account.
            </p>
          </header>

          <div className="flex flex-col gap-3 pb-24">
            {renderSection({
              id: 'repository',
              title: 'Repository',
              iconName: 'code-branch',
              description: isRepositoryReady ? `${repository} · ${branch} · ${rootPath}` : undefined,
              children: (
                <GitRepositorySettings
                  gitDisabled={false}
                  organizationId={organizationId}
                  rootPathLabel="Root directory"
                  rootPathHint="Build context in the repository. Use / for the repository root."
                />
              ),
            })}

            {renderSection({
              id: 'project',
              title: 'Project',
              iconName: 'folder-open',
              description: name,
              children: (
                <InputText
                  name="service-name"
                  label="Frontend name"
                  value={name}
                  onChange={(event) => setNameOverride(event.currentTarget.value)}
                  hint="Also used as the S3 bucket prefix. Qovery adds a unique suffix."
                  error={
                    validBucketName(name)
                      ? undefined
                      : 'Use 3–54 lowercase letters, digits or hyphens. Start and end with a letter or digit. Avoid the prefix xn-- and suffix -s3alias.'
                  }
                />
              ),
            })}
            {renderSection({
              id: 'build',
              title: 'Build',
              iconName: 'hammer',
              description: siteFolder ? dockerfile + ' → ' + siteFolder : 'Dockerfile required',
              children: (
                <>
                  <InputText
                    name="dockerfile"
                    label="Dockerfile path"
                    value={dockerfile}
                    onChange={(event) => setDockerfile(event.currentTarget.value)}
                    hint="Use the Dockerfile in your Git repository."
                    error={
                      validDockerfilePath(dockerfile.trim())
                        ? undefined
                        : 'Enter a relative path without . or .. segments.'
                    }
                  />
                  <InputText
                    name="site-folder"
                    label="Site folder in the image"
                    value={siteFolder}
                    onChange={(event) => setSiteFolder(event.currentTarget.value)}
                    placeholder="/usr/share/nginx/html"
                    hint="Only files in this directory will be published. Include index.html and 404.html. Keep secrets out of this folder."
                    error={
                      siteFolder && !validSiteFolder(siteFolder.trim())
                        ? 'Use an absolute path like /app/dist, up to 255 characters. Use letters, digits, dots, hyphens and underscores in folder names.'
                        : undefined
                    }
                  />
                </>
              ),
            })}

            {renderSection({
              id: 'variables',
              title: 'Variables',
              iconName: 'key',
              description: `${variables.length} variable${variables.length === 1 ? '' : 's'}`,
              children: (
                <>
                  <p className="text-sm text-neutral-subtle">
                    These values are available during the Docker build only. Read secrets with a BuildKit secret mount
                    to keep them out of the image history.
                  </p>
                  <StaticFrontendVariablesFields variables={variables} onVariablesChange={setVariables} />
                </>
              ),
            })}

            {Boolean(deployError) && (
              <Callout.Root color="yellow">
                <Callout.Icon>
                  <Icon iconName="triangle-exclamation" iconStyle="regular" />
                </Callout.Icon>
                <Callout.Text>
                  <Callout.TextHeading>Deployment issue</Callout.TextHeading>
                  <Callout.TextDescription>
                    {deployError &&
                    typeof deployError === 'object' &&
                    'message' in deployError &&
                    typeof deployError.message === 'string'
                      ? deployError.message
                      : 'Check your repository and stack access, then try again.'}
                  </Callout.TextDescription>
                </Callout.Text>
              </Callout.Root>
            )}
          </div>

          <footer className="fixed bottom-0 left-1/2 z-10 w-full max-w-[620px] -translate-x-1/2 border-t border-neutral bg-background py-4">
            <Button
              type="button"
              size="lg"
              className="w-full justify-center"
              disabled={!canDeploy || isDeploying}
              loading={isDeploying}
              onClick={() => handleDeploy()}
            >
              Deploy
            </Button>
          </footer>
        </FunnelFlowBody>
      </FunnelFlow>
    </FormProvider>
  )
}

export default StaticFrontendCreationFlow
