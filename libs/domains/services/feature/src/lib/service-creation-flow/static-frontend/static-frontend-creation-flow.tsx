import { type IconName } from '@fortawesome/fontawesome-common-types'
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type GitProviderEnum, type GitRepository } from 'qovery-typescript-axios'
import { type ReactNode, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Button, Callout, FunnelFlow, FunnelFlowBody, Icon, InputSelect, InputText, toast } from '@qovery/shared/ui'
import { useDeployStaticFrontend } from '../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'
import { useEnvironment } from '../../hooks/use-environment/use-environment'
import { BlueprintSection } from '../blueprint/blueprint-configuration-view/blueprint-creation-components/blueprint-section/blueprint-section'
import { STATIC_FRONTEND_FRAMEWORKS, detectFramework, publicManifestUrl } from './frontend-presets'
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
  const [bucketOverride, setBucketOverride] = useState<string>()
  const [dockerfile, setDockerfile] = useState('Dockerfile')
  const [preset, setPreset] = useState<string>()
  const manifest =
    isPublic && isRepositoryReady && activeSection !== 'repository'
      ? publicManifestUrl(repository, branch, rootPath.trim())
      : undefined
  const { data: detected, isFetching } = useQuery({
    queryKey: ['public-frontend-framework', manifest],
    enabled: Boolean(manifest),
    staleTime: 60000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!manifest) return null
      try {
        const response = await fetch(manifest, {
          signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
        })
        return response.ok ? detectFramework(await response.json()) : null
      } catch {
        return null
      }
    },
  })
  const framework = STATIC_FRONTEND_FRAMEWORKS.find((item) => item.id === (preset ?? detected))
  const [siteFolder, setSiteFolder] = useState('')
  const [variables, setVariables] = useState<VariableData[]>([])
  // Never send secrets configured for one repository to another Dockerfile.
  const source = JSON.stringify([provider, isPublic, repository, gitUrl, branch, rootPath])
  const [configuredSource, setConfiguredSource] = useState(source)
  if (configuredSource !== source) {
    setConfiguredSource(source)
    setNameOverride(undefined)
    setPreset(undefined)
    setBucketOverride(undefined)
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
  const bucketName = bucketOverride ?? name
  const reservedName = /^qovery(?:-|$)/i.test(name)
  const {
    mutateAsync: deploy,
    isLoading: isDeploying,
    error: deployError,
    isSuccess: accepted,
  } = useDeployStaticFrontend()
  const supported =
    environment?.cloud_provider?.provider === 'AWS' &&
    environment.mode &&
    environment.mode !== 'PRODUCTION' &&
    environment.cluster_id
  const isSectionValid: Record<StaticFrontendSectionId, boolean> = {
    repository: isRepositoryReady,
    project: validBucketName(name) && !reservedName && validBucketName(bucketName),
    build: validDockerfilePath(dockerfile.trim()) && validSiteFolder(siteFolder.trim()),
    variables: true,
  }
  const canDeploy = Boolean(supported && Object.values(isSectionValid).every(Boolean))
  const goToNextSection = (id: StaticFrontendSectionId) =>
    setActiveSection(SECTION_ORDER[SECTION_ORDER.indexOf(id) + 1] ?? null)
  const handleDeploy = methods.handleSubmit(
    async (values) => {
      if (!canDeploy || !environment?.cluster_id || !values.provider || !gitUrl || isDeploying || accepted) return
      try {
        await deploy({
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
      } catch {
        // Keep the form and its values on a rejected request.
        return
      }
      toast('success', 'Frontend deployment started', name)
      onExit()
    },
    () => setActiveSection('repository')
  )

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
              description: framework ? name + ' · ' + framework.name : name,
              children: (
                <>
                  <InputText
                    name="service-name"
                    label="Frontend name"
                    value={name}
                    onChange={(event) => setNameOverride(event.currentTarget.value)}
                    error={
                      reservedName
                        ? 'Choose a name other than qovery or one starting with qovery-.'
                        : validBucketName(name)
                          ? undefined
                          : 'Use 3–54 lowercase letters, digits or hyphens. Start and end with a letter or digit. Avoid the prefix xn-- and suffix -s3alias.'
                    }
                  />
                  <InputSelect
                    label="Framework"
                    value={framework?.id}
                    placeholder="Choose a framework (optional)"
                    options={STATIC_FRONTEND_FRAMEWORKS.map(({ id, name, icon }) => ({
                      value: id,
                      label: name,
                      icon: icon ? <img src={icon} alt="" className="h-4 w-4" /> : undefined,
                    }))}
                    onChange={(value) => setPreset(Array.isArray(value) ? value[0] : value)}
                    isLoading={isFetching}
                    hint={
                      detected && !preset
                        ? 'Detected from package.json.'
                        : 'Suggests an output directory. Your Dockerfile controls the build.'
                    }
                  />
                  <details open={!validBucketName(bucketName) || undefined}>
                    <summary className="cursor-pointer text-sm text-neutral-subtle">Storage settings</summary>
                    <div className="mt-3">
                      <InputText
                        name="bucket-name"
                        label="S3 bucket prefix"
                        value={bucketName}
                        onChange={(event) => setBucketOverride(event.currentTarget.value)}
                        hint="Use a prefix allowed by your AWS policy. Qovery adds a unique suffix."
                        error={
                          validBucketName(bucketName)
                            ? undefined
                            : 'Use 3–54 lowercase letters, digits or hyphens. Start and end with a letter or digit. Avoid the prefix xn-- and suffix -s3alias.'
                        }
                      />
                    </div>
                  </details>
                </>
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
                    name="site-folder"
                    label="Output directory"
                    value={siteFolder}
                    onChange={(event) => setSiteFolder(event.currentTarget.value)}
                    placeholder={
                      framework && framework.id !== 'other'
                        ? '/app/' + framework.outputDirectory
                        : '/usr/share/nginx/html'
                    }
                    hint="Absolute path in the final Docker image. Include index.html and 404.html. Keep secrets out of this folder."
                    error={
                      siteFolder && !validSiteFolder(siteFolder.trim())
                        ? 'Use an absolute path like /app/dist, up to 255 characters. Use letters, digits, dots, hyphens and underscores in folder names.'
                        : undefined
                    }
                  />

                  {framework && framework.id !== 'other' && !siteFolder && (
                    <Button
                      type="button"
                      className="w-fit"
                      size="sm"
                      color="neutral"
                      onClick={() => setSiteFolder('/app/' + framework.outputDirectory)}
                    >
                      Use /app/{framework.outputDirectory}
                    </Button>
                  )}
                  <details open={!validDockerfilePath(dockerfile.trim()) || undefined}>
                    <summary className="cursor-pointer text-sm text-neutral-subtle">
                      Dockerfile path · {dockerfile}
                    </summary>
                    <div className="mt-3">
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
                    </div>
                  </details>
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
              disabled={!canDeploy || isDeploying || accepted}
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
