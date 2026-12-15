import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { type JobLifecycleTypeEnum } from 'qovery-typescript-axios'
import { type Dispatch, type PropsWithChildren, type SetStateAction, createContext, useContext, useState } from 'react'
import { type UseFormReturn, useForm } from 'react-hook-form'
import { type ServiceTemplateOptionType } from '@qovery/domains/services/feature'
import { type JobType, ServiceTypeEnum } from '@qovery/shared/enums'
import {
  type FlowVariableData,
  type JobConfigureData,
  type JobGeneralData,
  type JobResourcesData,
} from '@qovery/shared/interfaces'
import { FunnelFlow } from '@qovery/shared/ui'
import { type DockerfileSettingsData } from '../dockerfile-settings/dockerfile-settings'
import { findTemplateData } from './job-create-utils/job-create-utils'
import { TemplateFormSync } from './template-form-sync'

export interface JobCreateContextInterface {
  currentStep: JobCreationStep
  setCurrentStep: (step: JobCreationStep) => void
  generalData: JobGeneralData | undefined
  setGeneralData: Dispatch<SetStateAction<JobGeneralData | undefined>>

  dockerfileForm: UseFormReturn<DockerfileSettingsData>

  configureData: JobConfigureData | undefined
  setConfigureData: Dispatch<SetStateAction<JobConfigureData | undefined>>

  resourcesData: JobResourcesData | undefined
  setResourcesData: Dispatch<SetStateAction<JobResourcesData | undefined>>

  variableData: FlowVariableData | undefined
  setVariableData: Dispatch<SetStateAction<FlowVariableData | undefined>>

  // When the job runs, chosen on the general step. It is mapped to the API job type and schedule in the request
  jobType: JobCreationType
  setJobType: (jobType: JobCreationType) => void
  // A template sets up a lifecycle job: its type can't be changed
  isJobTypeSelectable: boolean
  // KEDA jobs only run on a cluster with KEDA enabled
  isKedaEnabled: boolean
  // The source picked on the general step: a lifecycle job built from Git has a Dockerfile step
  setSourceType: (sourceType: JobGeneralData['serviceType'] | undefined) => void
  jobURL: string | undefined

  templateType: keyof typeof JobLifecycleTypeEnum | undefined
  setTemplateType: Dispatch<SetStateAction<JobLifecycleTypeEnum | undefined>>

  dockerfileDefaultContent?: string
  setDockerfileDefaultContent: Dispatch<SetStateAction<string | undefined>>
}

export const JobCreateContext = createContext<JobCreateContextInterface | undefined>(undefined)

// this is to avoid to set initial value twice https://stackoverflow.com/questions/49949099/react-createcontext-point-of-defaultvalue
export const useJobCreateContext = () => {
  const jobCreateContext = useContext(JobCreateContext)
  if (!jobCreateContext) throw new Error('useJobCreateContext must be used within a JobCreateContext')
  return jobCreateContext
}

export type JobCreationType = 'CRON' | 'LIFECYCLE' | 'KEDA'

export const getDefaultJobIconUri = (jobType: JobCreationType) =>
  jobType === 'KEDA' ? 'app://qovery-console/keda' : undefined

export const isJobCreationType = (value: unknown): value is JobCreationType =>
  value === 'CRON' || value === 'LIFECYCLE' || value === 'KEDA'

// The cron and KEDA jobs are both scheduled jobs for the API (CRON_JOB), with their own schedule
export const toServiceJobType = (jobType: JobCreationType): JobType =>
  jobType === 'LIFECYCLE' ? ServiceTypeEnum.LIFECYCLE_JOB : ServiceTypeEnum.CRON_JOB

export type JobCreationStep = 'general' | 'dockerfile' | 'configure' | 'resources' | 'variables' | 'summary'

// Only a lifecycle job built from Git asks for its Dockerfile: a scheduled job takes it from its build settings
export const hasDockerfileStep = (jobType: JobCreationType, sourceType: JobGeneralData['serviceType'] | undefined) =>
  jobType === 'LIFECYCLE' && sourceType !== ServiceTypeEnum.CONTAINER

/**
 * The steps this job goes through, for the progress indicator: they follow the job type and the source.
 */
export const getJobCreationSteps = (
  jobType: JobCreationType,
  sourceType?: JobGeneralData['serviceType']
): { key: JobCreationStep; title: string }[] => [
  { key: 'general', title: 'Create new job' },
  ...(hasDockerfileStep(jobType, sourceType) ? [{ key: 'dockerfile' as const, title: 'Dockerfile' }] : []),
  { key: 'configure', title: jobType === 'LIFECYCLE' ? 'Triggers' : 'Job configuration' },
  { key: 'resources', title: 'Set resources' },
  { key: 'variables', title: 'Set variable environments' },
  { key: 'summary', title: 'Ready to install' },
]

export interface JobCreationFlowProps extends PropsWithChildren {
  creationFlowUrl: string
  // Selected when the flow opens, e.g. by a link to the former cron or lifecycle job flows
  defaultJobType?: JobCreationType
  isKedaEnabled?: boolean
}

export function JobCreationFlow({
  children,
  creationFlowUrl,
  defaultJobType = 'CRON',
  isKedaEnabled = false,
}: JobCreationFlowProps) {
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const { template, option } = useSearch({ strict: false })
  const navigate = useNavigate()
  const templateData = findTemplateData(template, option)

  const [currentStep, setCurrentStep] = useState<JobCreationStep>('general')
  const [generalData, setGeneralData] = useState<JobGeneralData | undefined>(() => {
    // Pre-fill from template data for templates without a backend template_id (e.g. s3-cli).
    // Templates WITH a template_id are handled by <TemplateFormSync> which fetches from the
    // backend before rendering children, so StepGeneral always mounts with the right defaults.
    // For templates WITHOUT a template_id the funnel renders immediately, so we seed the state
    // here (lazy initializer runs once, synchronously, before the first render) to guarantee
    // StepGeneral's useForm sees the correct defaultValues on mount.
    if (templateData && !('template_id' in templateData && templateData.template_id)) {
      return {
        auto_deploy: true,
        description: '',
        name: templateData.slug,
        serviceType: templateData.slug === 'container' ? 'CONTAINER' : 'APPLICATION',
        icon_uri: templateData.icon_uri,
      } as JobGeneralData
    }
    return undefined
  })
  // Templates set up lifecycle jobs
  const isJobTypeSelectable = !template
  const [jobType, setJobTypeState] = useState<JobCreationType>(() => {
    if (!isJobTypeSelectable) return 'LIFECYCLE'
    return defaultJobType === 'KEDA' && !isKedaEnabled ? 'CRON' : defaultJobType
  })
  const [sourceType, setSourceType] = useState<JobGeneralData['serviceType'] | undefined>()
  const jobCreationSteps = getJobCreationSteps(jobType, sourceType ?? generalData?.serviceType)
  const [jobURL] = useState<string>(creationFlowUrl)
  const [templateType, setTemplateType] = useState<keyof typeof JobLifecycleTypeEnum>()
  const [dockerfileDefaultContent, setDockerfileDefaultContent] = useState<string>()

  const dockerfileForm = useForm<DockerfileSettingsData>({
    mode: 'onChange',
    defaultValues: {
      dockerfile_source: 'GIT_REPOSITORY',
    },
  })

  const [configureData, setConfigureData] = useState<JobConfigureData | undefined>()
  const [resourcesData, setResourcesData] = useState<JobResourcesData | undefined>({
    memory: 512,
    cpu: 500,
    gpu: 0,
    cpu_architecture: 'DEFAULT',
  })

  const [variableData, setVariableData] = useState<FlowVariableData | undefined>({
    variables: [],
    externalSecrets: [],
  })

  const setJobType = (nextJobType: JobCreationType) => {
    if (nextJobType === jobType) return
    setJobTypeState(nextJobType)
    // The configuration step asks for other settings with each job type: start it again
    setConfigureData(undefined)
  }
  const currentStepIndex = jobCreationSteps.findIndex(({ key }) => key === currentStep)

  const funnel = (
    <FunnelFlow
      onExit={() => {
        if (window.confirm('Do you really want to leave?')) {
          navigate({
            to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/new',
            params: {
              organizationId,
              projectId,
              environmentId,
            },
          })
        }
      }}
      totalSteps={jobCreationSteps.length}
      currentStep={currentStepIndex + 1}
      currentTitle={jobCreationSteps[currentStepIndex]?.title}
    >
      {children}
    </FunnelFlow>
  )

  return (
    <JobCreateContext.Provider
      value={{
        currentStep,
        setCurrentStep,
        generalData,
        setGeneralData,
        dockerfileForm,
        configureData,
        setConfigureData,
        resourcesData,
        setResourcesData,
        variableData,
        setVariableData,
        jobType,
        setJobType,
        isJobTypeSelectable,
        isKedaEnabled,
        setSourceType,
        jobURL,
        templateType,
        setTemplateType,
        dockerfileDefaultContent,
        setDockerfileDefaultContent,
      }}
    >
      {templateData && 'template_id' in templateData && templateData.template_id ? (
        // Sync general data with backend template data
        <TemplateFormSync
          environmentId={environmentId}
          templateData={templateData as ServiceTemplateOptionType & { template_id: string }}
        >
          {funnel}
        </TemplateFormSync>
      ) : (
        funnel
      )}
    </JobCreateContext.Provider>
  )
}
