import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type GitProviderEnum, type GitRepository } from 'qovery-typescript-axios'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Button, Callout, FunnelFlow, FunnelFlowBody, Icon, InputSelect, InputText } from '@qovery/shared/ui'
import { useDeployStaticFrontend } from '../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'
import { useEnvironment } from '../../hooks/use-environment/use-environment'
import { BlueprintSection } from '../blueprint/blueprint-configuration-view/blueprint-creation-components/blueprint-section/blueprint-section'
import { STATIC_FRONTEND_FRAMEWORKS, detectFramework, detectNginxOutput, publicManifestUrl } from './frontend-presets'
import { FrontendProgress } from './frontend-progress'
import { StaticFrontendVariablesFields } from './static-frontend-sections/static-frontend-sections'
import {
  toServiceSlug,
  validBucketName,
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
  const [editingRepository, setEditingRepository] = useState(true)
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
    (isPublic || selected?.is_private === false) && gitUrl && isRepositoryReady && !editingRepository
      ? publicManifestUrl(gitUrl, branch, rootPath.trim())
      : undefined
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
  const siteFolder = folderOverride ?? suggestedFolder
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
    setFolderOverride(undefined)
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
    data: accepted,
    variables: submitted,
  } = useDeployStaticFrontend()
  const supported =
    environment?.cloud_provider?.provider === 'AWS' &&
    environment.mode &&
    environment.mode !== 'PRODUCTION' &&
    environment.cluster_id
  const advancedInvalid =
    !validDockerfilePath(dockerfile.trim()) || (bucketOverride !== undefined && !validBucketName(bucketName))
  const canDeploy =
    supported &&
    isRepositoryReady &&
    Boolean(framework) &&
    !reservedName &&
    validBucketName(name) &&
    validBucketName(bucketName) &&
    !advancedInvalid &&
    validSiteFolder(siteFolder.trim()) &&
    !isFetching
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
    },
    () => setEditingRepository(true)
  )

  if (accepted && submitted) {
    return (
      <FrontendProgress
        created={accepted}
        clusterId={submitted.clusterId}
        name={submitted.name}
        repository={repository}
        branch={branch}
        framework={framework?.name}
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
        totalSteps={1}
        currentStep={1}
        currentTitle="Frontend configuration"
        onExit={isDeploying ? undefined : onExit}
      >
        <FunnelFlowBody customContentWidth="max-w-[684px]">
          <header className="mb-5">
            <h1 className="text-2xl font-medium leading-8 text-neutral">Deploy a frontend</h1>
            <p className="mt-2 text-sm leading-5 text-neutral-subtle">
              Choose a Git repository to publish your static site.
            </p>
          </header>

          <div className="flex flex-col gap-3 pb-24">
            <BlueprintSection
              title="Repository"
              iconName="code-branch"
              active={editingRepository}
              completed={!editingRepository}
              disabled={isDeploying}
              description={
                editingRepository
                  ? undefined
                  : [repository, branch, rootPath !== '/' ? rootPath : null].filter(Boolean).join(' · ')
              }
              onClick={() => setEditingRepository(true)}
            >
              {editingRepository && (
                <GitRepositorySettings
                  gitDisabled={false}
                  organizationId={organizationId}
                  rootPathLabel="Root directory"
                  rootPathHint="Build context in the repository."
                />
              )}
            </BlueprintSection>
            {!editingRepository && (
              <>
                <BlueprintSection title="Build settings" iconName="hammer" active>
                  <div className="grid gap-3 sm:grid-cols-2">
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
                      placeholder="Choose a framework"
                      options={STATIC_FRONTEND_FRAMEWORKS.map(({ id, name, icon }) => ({
                        value: id,
                        label: name,
                        icon: icon ? <img src={icon} alt="" className="h-4 w-4" /> : undefined,
                      }))}
                      onChange={(value) => setPreset(Array.isArray(value) ? value[0] : value)}
                      isLoading={isFetching}
                      hint={detected?.framework && !preset ? 'Detected from package.json' : undefined}
                    />
                  </div>
                  <InputText
                    name="site-folder"
                    label="Output directory"
                    value={siteFolder}
                    onChange={(event) => setFolderOverride(event.currentTarget.value)}
                    placeholder="/usr/share/nginx/html"
                    hint={
                      imageFolder && folderOverride === undefined
                        ? 'Detected from your Dockerfile.'
                        : 'Absolute path in the final Docker image containing index.html and 404.html. Exclude secrets.'
                    }
                    error={
                      siteFolder && !validSiteFolder(siteFolder.trim())
                        ? 'Use an absolute directory such as /app/dist, without . or .. segments.'
                        : undefined
                    }
                  />
                  {folderOverride !== undefined && suggestedFolder && siteFolder !== suggestedFolder && (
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
                  <details open={advancedInvalid || undefined} className="border-t border-neutral pt-3">
                    <summary className="cursor-pointer text-sm font-medium text-neutral">Advanced settings</summary>
                    <div className="mt-3 flex flex-col gap-3">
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
                </BlueprintSection>
                <details className="rounded-xl border border-neutral bg-surface-neutral p-4">
                  <summary className="cursor-pointer text-sm font-medium text-neutral">
                    Build variables {variables.length ? '(' + variables.length + ')' : '(optional)'}
                  </summary>
                  <p className="my-3 text-sm text-neutral-subtle">Available during the build only.</p>
                  <StaticFrontendVariablesFields variables={variables} onVariablesChange={setVariables} />
                </details>
                {variables.some((variable) => variable.isSecret) && (
                  <p role="note" className="text-sm text-neutral-subtle">
                    Keep secrets out of build logs, image layers and published files.
                  </p>
                )}
              </>
            )}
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
              disabled={(editingRepository ? !isRepositoryReady : !canDeploy) || isDeploying}
              loading={isDeploying}
              onClick={() => (editingRepository ? setEditingRepository(false) : handleDeploy())}
            >
              {editingRepository ? 'Continue' : 'Deploy'}
            </Button>
          </footer>
        </FunnelFlowBody>
      </FunnelFlow>
    </FormProvider>
  )
}

export default StaticFrontendCreationFlow
