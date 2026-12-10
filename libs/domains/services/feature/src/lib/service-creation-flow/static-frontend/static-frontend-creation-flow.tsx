import { type IconName } from '@fortawesome/fontawesome-common-types'
import { useNavigate, useParams } from '@tanstack/react-router'
import { type GitProviderEnum, type GitRepository } from 'qovery-typescript-axios'
import { type ReactNode, useEffect, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Button, Callout, FunnelFlow, FunnelFlowBody, Icon } from '@qovery/shared/ui'
import { useDeployStaticFrontend } from '../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'
import { useDetectStaticFrontend } from '../../hooks/use-detect-static-frontend/use-detect-static-frontend'
import { BlueprintSection } from '../blueprint/blueprint-configuration-view/blueprint-creation-components/blueprint-section/blueprint-section'
import {
  StaticFrontendBuildFields,
  type StaticFrontendCommandKey,
  StaticFrontendDomainFields,
  StaticFrontendProjectFields,
  StaticFrontendVariablesFields,
} from './static-frontend-sections/static-frontend-sections'
import {
  type StaticFrontendFrameworkId,
  getMockStaticFrontendUrl,
  getStaticFrontendFramework,
  isValidCustomDomain,
  toServiceSlug,
} from './static-frontend-utils/static-frontend-utils'

type StaticFrontendSectionId = 'repository' | 'project' | 'build' | 'variables' | 'domain'

const SECTION_ORDER: StaticFrontendSectionId[] = ['repository', 'project', 'build', 'variables', 'domain']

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

const DETECTION_INPUT_FIELDS = ['provider', 'git_token_id', 'is_public_repository', 'repository', 'branch', 'root_path']

export interface StaticFrontendCreationFlowProps {
  onExit: () => void
}

export function StaticFrontendCreationFlow({ onExit }: StaticFrontendCreationFlowProps) {
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const [activeSection, setActiveSection] = useState<StaticFrontendSectionId | null>('repository')
  const methods = useForm<StaticFrontendGitFormValues>({
    mode: 'onChange',
    defaultValues: { repository: '', branch: '', root_path: '/', is_public_repository: false },
  })
  const [repository = '', branch = '', rootPath = ''] = useWatch({
    control: methods.control,
    name: ['repository', 'branch', 'root_path'],
  })
  // `repository` holds the selected repository name, or the URL typed for a public repository.
  const repositoryFullName = repository
  const isGitFormValid = methods.formState.isValid
  const [serviceNameOverride, setServiceNameOverride] = useState<string>()
  const [frameworkOverride, setFrameworkOverride] = useState<StaticFrontendFrameworkId>()
  const [commandOverrides, setCommandOverrides] = useState<Partial<Record<StaticFrontendCommandKey, string>>>({})
  const [nodeVersionOverride, setNodeVersionOverride] = useState<string>()
  const [variables, setVariables] = useState<VariableData[]>([])
  const [customDomain, setCustomDomain] = useState('')

  const { data: detection, isFetching: isDetecting } = useDetectStaticFrontend({
    repositoryFullName,
    branch,
    rootPath,
  })
  const serviceName =
    serviceNameOverride ??
    toServiceSlug(
      repositoryFullName
        .replace(/\.git$/, '')
        .split('/')
        .pop() ?? ''
    )
  const { mutateAsync: deployStaticFrontend, isLoading: isDeploying, error: deployError } = useDeployStaticFrontend()

  const frameworkId = frameworkOverride ?? detection?.framework
  const framework = getStaticFrontendFramework(frameworkId)
  const installCommand = commandOverrides.installCommand ?? detection?.installCommand ?? ''
  const buildCommand = commandOverrides.buildCommand ?? detection?.buildCommand ?? ''
  const outputDirectory = commandOverrides.outputDirectory ?? detection?.outputDirectory ?? ''
  const nodeVersion = nodeVersionOverride ?? detection?.nodeVersion ?? '20'
  const defaultUrl = getMockStaticFrontendUrl({ serviceName: serviceName || 'frontend', environmentId })

  const isRepositoryReady = Boolean(repositoryFullName && branch && rootPath.trim() && isGitFormValid)
  const isConfigured = Boolean(isRepositoryReady && detection && !isDetecting)
  const isSectionValid: Record<StaticFrontendSectionId, boolean> = {
    repository: isRepositoryReady,
    project: Boolean(isConfigured && frameworkId && serviceName.trim()),
    build: Boolean(isConfigured && buildCommand.trim() && outputDirectory.trim()),
    variables: isConfigured,
    domain: isConfigured && (!customDomain || isValidCustomDomain(customDomain)),
  }
  const canDeploy = Object.values(isSectionValid).every(Boolean)

  // A new repository, branch or root folder means a new detection: drop the values the user overrode.
  useEffect(() => {
    const subscription = methods.watch((_, { name }) => {
      if (!name || !DETECTION_INPUT_FIELDS.includes(name)) return
      setFrameworkOverride(undefined)
      setCommandOverrides({})
      setNodeVersionOverride(undefined)
      if (name !== 'branch' && name !== 'root_path') setServiceNameOverride(undefined)
    })
    return () => subscription.unsubscribe()
  }, [methods])

  const goToNextSection = (section: StaticFrontendSectionId) => {
    const nextSection = SECTION_ORDER[SECTION_ORDER.indexOf(section) + 1]
    setActiveSection(nextSection ?? null)
  }

  // Submitting through the form runs the Git field rules (a public repository URL, for example) one last time.
  const handleDeploy = methods.handleSubmit(
    async ({ provider, git_token_id }) => {
      if (!canDeploy || !detection || !framework) return

      try {
        const { serviceId, executionId } = await deployStaticFrontend({
          environmentId,
          serviceName,
          git: {
            provider: provider ?? '',
            gitTokenId: git_token_id ?? undefined,
            repository: repositoryFullName,
            branch,
            rootPath,
          },
          build: {
            framework: framework.id,
            packageManager: detection.packageManager,
            installCommand,
            buildCommand,
            outputDirectory,
            nodeVersion,
          },
          variables: variables.map(({ variable, value, isSecret, file }) => ({
            key: variable ?? '',
            value: value ?? '',
            isSecret,
            file: file && { mountPath: file.path, enableInterpolation: file.enable_interpolation ?? false },
          })),
          customDomain: customDomain || undefined,
        })

        navigate({
          to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId',
          params: { organizationId, projectId, environmentId, serviceId, executionId },
        })
      } catch {
        // The "Not deployed" callout below shows the error.
      }
    },
    () => setActiveSection('repository')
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
    const isDisabled = isDeploying || (id !== 'repository' && !isConfigured)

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
              disabled={id === 'repository' && !isRepositoryReady}
              onClick={() => goToNextSection(id)}
            >
              {id === 'domain' ? 'Done' : 'Continue'}
              {id !== 'domain' && <Icon iconName="arrow-right" />}
            </Button>
          </>
        )}
      </BlueprintSection>
    )
  }

  return (
    <FormProvider {...methods}>
      <FunnelFlow totalSteps={1} currentStep={1} currentTitle="Frontend configuration" onExit={onExit}>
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
              description: isRepositoryReady ? `${repositoryFullName} · ${branch} · ${rootPath}` : undefined,
              children: (
                <GitRepositorySettings
                  gitDisabled={false}
                  organizationId={organizationId}
                  rootPathLabel="Root directory"
                  rootPathHint="Folder that contains the frontend's package.json. Use / for the repository root."
                />
              ),
            })}

            {renderSection({
              id: 'project',
              title: 'Project',
              iconName: 'folder-open',
              description: framework
                ? `${serviceName} · ${framework.name}`
                : isRepositoryReady && isDetecting
                  ? 'Detecting...'
                  : undefined,
              children: (
                <StaticFrontendProjectFields
                  serviceName={serviceName}
                  rootPath={rootPath}
                  frameworkId={frameworkId}
                  detection={detection}
                  isDetecting={isDetecting}
                  onServiceNameChange={setServiceNameOverride}
                  onFrameworkChange={setFrameworkOverride}
                />
              ),
            })}

            {renderSection({
              id: 'build',
              title: 'Build',
              iconName: 'hammer',
              description: detection ? `${buildCommand} → ${outputDirectory}` : undefined,
              children: detection && (
                <StaticFrontendBuildFields
                  detection={detection}
                  overrides={commandOverrides}
                  nodeVersion={nodeVersion}
                  onOverridesChange={setCommandOverrides}
                  onNodeVersionChange={setNodeVersionOverride}
                />
              ),
            })}

            {renderSection({
              id: 'variables',
              title: 'Variables',
              iconName: 'key',
              description: [`${variables.length} variable${variables.length === 1 ? '' : 's'}`]
                .filter(Boolean)
                .join(' · '),
              children: <StaticFrontendVariablesFields variables={variables} onVariablesChange={setVariables} />,
            })}

            {renderSection({
              id: 'domain',
              title: 'Domain',
              iconName: 'globe',
              description: customDomain || 'Qovery URL',
              children: (
                <StaticFrontendDomainFields
                  defaultUrl={defaultUrl}
                  customDomain={customDomain}
                  onCustomDomainChange={setCustomDomain}
                />
              ),
            })}

            {deployError instanceof Error && (
              <Callout.Root color="yellow">
                <Callout.Icon>
                  <Icon iconName="triangle-exclamation" iconStyle="regular" />
                </Callout.Icon>
                <Callout.Text>
                  <Callout.TextHeading>Not deployed</Callout.TextHeading>
                  <Callout.TextDescription>
                    {deployError.message} Once it exists, Deploy opens this service's deployment logs.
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
              disabled={!canDeploy}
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
