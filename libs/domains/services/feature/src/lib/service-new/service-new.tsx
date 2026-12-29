import { useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import {
  type BlueprintItem,
  type CloudProviderEnum,
  type LifecycleTemplateListResponseResultsInner,
} from 'qovery-typescript-axios'
import { type ReactNode, useMemo, useState } from 'react'
import { useBillingPaywall } from '@qovery/shared/billing/feature'
import { Button, Heading, Icon, InputSearch, Section, Skeleton, useModal } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'
import { BlueprintDetailsPanel } from '../blueprint-details-panel/blueprint-details-panel'
import { BlueprintQueryBoundary } from '../blueprint-query-boundary/blueprint-query-boundary'
import {
  OTHER_BLUEPRINT_CATEGORY,
  getBlueprintDisplayName,
  getBlueprintPrimaryCategory,
  isBlueprintCompatibleWithCluster,
  isStaticFrontendBlueprint,
} from '../blueprint-utils/blueprint-utils'
import { useBlueprintCatalog } from '../hooks/use-blueprint-catalog/use-blueprint-catalog'
import { FrontendFrameworksIcon } from '../service-creation-flow/static-frontend/frontend-frameworks-icon/frontend-frameworks-icon'
import { BlueprintCard, type BlueprintLock } from './blueprint-card/blueprint-card'
import { BlueprintMissingModal } from './blueprint-missing-modal/blueprint-missing-modal'
import { BaseServiceCard, Card, CardService, SectionByTag, type ServiceBlock } from './service-card/service-card'
import { getCreateFlowPath, getServicesPath } from './service-new-utils/service-new-utils'
import { serviceTemplates } from './service-templates'

export interface ServiceNewProps {
  organizationId: string
  projectId: string
  environmentId: string
  /** From environment.cloud_provider.provider (may be string from API) */
  cloudProvider?: CloudProviderEnum | string
  environmentMode?: string
  availableTemplates?: LifecycleTemplateListResponseResultsInner[]
}

function BlueprintSectionHeader({ action }: { action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Heading>Blueprints</Heading>
        <p className="text-sm leading-5 text-neutral-subtle">
          Qovery managed blueprints that you can deploy in a few clicks.
        </p>
      </div>
      {action}
    </div>
  )
}

function BlueprintSectionFallback() {
  return (
    <Section className="gap-4">
      <BlueprintSectionHeader action={<Skeleton width={240} height={36} />} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex h-full min-h-[186px] flex-col gap-4 rounded-lg border border-neutral bg-surface-neutral p-4"
          >
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton width={36} height={36} />
              <div className="flex flex-col gap-2">
                <Skeleton width="50%" height={16} />
                <Skeleton height={14} />
                <Skeleton width="80%" height={14} />
              </div>
            </div>
            <div className="mt-auto flex items-center gap-1">
              <Skeleton width={58} height={28} />
              <Skeleton width={82} height={28} />
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}

function BlueprintSectionErrorFallback({
  resetErrorBoundary,
  title,
}: {
  resetErrorBoundary: () => void
  title: string
}) {
  return (
    <Section className="gap-4">
      <BlueprintSectionHeader />
      <div className="flex min-h-[186px] flex-col items-center justify-center gap-3 rounded border border-neutral bg-surface-neutral px-3 py-6 text-sm text-neutral-subtle">
        <span>Unable to load {title}.</span>
        <Button type="button" variant="plain" color="neutral" size="md" onClick={resetErrorBoundary}>
          <Icon iconName="rotate-right" className="text-xs" />
          Retry
        </Button>
      </div>
    </Section>
  )
}

function BlueprintSection({
  blueprintSearchInput,
  cloudProvider,
  onBlueprintSearchInputChange,
  onViewDetails,
  lock,
}: {
  blueprintSearchInput: string
  cloudProvider?: CloudProviderEnum | string
  onBlueprintSearchInputChange: (value: string) => void
  onViewDetails: (blueprint: BlueprintItem) => void
  lock?: BlueprintLock
}) {
  const { organizationId = '' } = useParams({ strict: false })
  const { data: blueprintCatalog } = useBlueprintCatalog({
    organizationId,
    suspense: true,
  })
  const { openModal, closeModal } = useModal()
  const blueprints = blueprintCatalog?.blueprints ?? []
  const filterBlueprint = (blueprint: BlueprintItem) =>
    `${blueprint.name} ${getBlueprintDisplayName(blueprint)} ${blueprint.description} ${blueprint.categories?.join(' ')}`
      .toLowerCase()
      .includes(blueprintSearchInput.toLowerCase())
  const compatibleBlueprints = blueprints.filter(
    (blueprint) =>
      // Hidden even without the static-frontend flag: the generic form cannot supply its Git Build.
      !isStaticFrontendBlueprint(blueprint.provider, blueprint.serviceFamily) &&
      isBlueprintCompatibleWithCluster(blueprint.provider, cloudProvider)
  )
  const filteredBlueprints = compatibleBlueprints.filter(filterBlueprint)
  const categorizedBlueprints = Array.from(
    filteredBlueprints.reduce((categories, blueprint) => {
      const category = getBlueprintPrimaryCategory(blueprint)
      const categoryBlueprints = categories.get(category) ?? []
      categoryBlueprints.push(blueprint)
      categories.set(category, categoryBlueprints)

      return categories
    }, new Map<string, BlueprintItem[]>())
  ).sort(([leftCategory], [rightCategory]) => {
    if (leftCategory === OTHER_BLUEPRINT_CATEGORY) return 1
    if (rightCategory === OTHER_BLUEPRINT_CATEGORY) return -1

    return 0
  })

  const openBlueprintMissingModal = () =>
    openModal({
      content: (
        <BlueprintMissingModal
          organizationId={organizationId}
          cloudProvider={cloudProvider}
          searchInput={blueprintSearchInput}
          onClose={closeModal}
        />
      ),
    })

  return (
    <Section className="gap-4">
      <BlueprintSectionHeader
        action={
          <div className="flex items-center gap-2">
            <InputSearch
              placeholder="Search blueprints..."
              className="w-60"
              customSize="h-9 text-sm"
              onChange={onBlueprintSearchInputChange}
            />
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="md"
              className="h-9"
              onClick={openBlueprintMissingModal}
            >
              Request blueprint
            </Button>
          </div>
        }
      />
      {filteredBlueprints.length > 0 ? (
        <div className="flex flex-col gap-8">
          {categorizedBlueprints.map(([category, blueprints], index) => (
            <section key={category} className="flex flex-col gap-2" aria-labelledby={`blueprint-category-${index}`}>
              <Heading id={`blueprint-category-${index}`} level={3}>
                {category}
              </Heading>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {blueprints.map((blueprint) => (
                  <BlueprintCard
                    // Several blueprints can share a provider and a service family; the name tells them apart.
                    key={`${blueprint.provider}-${blueprint.name}`}
                    blueprint={blueprint}
                    onViewDetails={onViewDetails}
                    lock={lock}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="flex min-h-[186px] flex-col items-center justify-center gap-3 rounded border border-neutral bg-surface-neutral px-3 py-6 text-center">
          <div className="flex flex-col items-center gap-1">
            <Icon iconName="wave-pulse" className="text-neutral-subtle" />
            <p className="mt-1 text-xs font-medium text-neutral-subtle">No blueprints found</p>
          </div>
          <Button type="button" variant="outline" color="neutral" size="sm" onClick={openBlueprintMissingModal}>
            Request blueprint
          </Button>
        </div>
      )}
    </Section>
  )
}

export function ServiceNew({
  organizationId,
  projectId,
  environmentId,
  cloudProvider,
  environmentMode,
  availableTemplates = [],
}: ServiceNewProps) {
  const isServiceCatalogEnabled = Boolean(useFeatureFlagEnabled('service-catalog'))
  const isStaticFrontendEnabled =
    Boolean(useFeatureFlagEnabled('static-frontend')) &&
    cloudProvider === 'AWS' &&
    Boolean(environmentMode && environmentMode !== 'PRODUCTION')
  const { showChat } = useSupportChat()
  // Blueprints and Terraform can be outside the plan (pricing-api decides): the list stays browsable.
  const paywall = useBillingPaywall(
    organizationId,
    {
      actions:
        isServiceCatalogEnabled || isStaticFrontendEnabled
          ? ['blueprint.create', 'terraform.create']
          : ['terraform.create'],
    },
    { onContactSales: showChat, variant: 'page' }
  )
  const { open: openPaywall } = paywall
  const blueprintGate = paywall.gate('blueprint.create')
  const blueprintLockedGate = blueprintGate && paywall.locked('blueprint.create') ? blueprintGate : undefined
  const terraformGate = paywall.gate('terraform.create')
  const terraformLockedGate = terraformGate && paywall.locked('terraform.create') ? terraformGate : undefined

  const serviceEmpty: ServiceBlock[] = useMemo(
    () => [
      {
        title: 'Application',
        description: 'API, web app, worker',
        icon: <Icon name="APPLICATION" width={32} height={32} />,
        link: getServicesPath(organizationId, projectId, environmentId, getCreateFlowPath('application')),
        cloud_provider: cloudProvider,
      },
      ...(isStaticFrontendEnabled
        ? [
            {
              title: 'Frontend',
              description: 'Static site on a CDN',
              icon: <FrontendFrameworksIcon />,
              ...(blueprintLockedGate
                ? { lock: { gate: blueprintLockedGate, open: () => openPaywall('blueprint.create') } }
                : { link: getServicesPath(organizationId, projectId, environmentId, getCreateFlowPath('frontend')) }),
              cloud_provider: cloudProvider,
              badge: 'NEW',
            },
          ]
        : []),
      {
        title: 'Job',
        description: 'Cron or event script',
        icon: <Icon name="LIFECYCLE_JOB" width={32} height={32} />,
        link: getServicesPath(organizationId, projectId, environmentId, getCreateFlowPath('job')),
        cloud_provider: cloudProvider,
      },
      {
        title: 'Helm',
        description: 'Any Helm chart',
        icon: <Icon name="HELM" width={32} height={32} />,
        link: getServicesPath(organizationId, projectId, environmentId, getCreateFlowPath('helm')),
        cloud_provider: cloudProvider,
      },
      {
        title: 'Terraform',
        description: 'Your Terraform code',
        icon: <Icon name="TERRAFORM" width={32} height={32} />,
        ...(terraformLockedGate
          ? {
              lock: { gate: terraformLockedGate, open: () => openPaywall('terraform.create') },
            }
          : { link: getServicesPath(organizationId, projectId, environmentId, getCreateFlowPath('terraform')) }),
        cloud_provider: cloudProvider,
        badge: 'NEW',
      },
    ],
    [
      blueprintLockedGate,
      cloudProvider,
      environmentId,
      isStaticFrontendEnabled,
      openPaywall,
      terraformLockedGate,
      organizationId,
      projectId,
    ]
  )

  const [blueprintSearchInput, setBlueprintSearchInput] = useState('')
  const [selectedBlueprint, setSelectedBlueprint] = useState<BlueprintItem | null>(null)
  const [isBlueprintDetailsOpen, setIsBlueprintDetailsOpen] = useState(false)
  const blueprintLock: BlueprintLock | undefined = blueprintLockedGate
    ? {
        gate: blueprintLockedGate,
        open: () => {
          setIsBlueprintDetailsOpen(false)
          paywall.open('blueprint.create')
        },
      }
    : undefined

  const openBlueprintDetails = (blueprint: BlueprintItem) => {
    if (blueprintLock) return blueprintLock.open()
    // Blueprints in the plan: the first time, the intro says so (when staff turned it on), then the details open.
    paywall.proceed('blueprint.create', () => {
      setSelectedBlueprint(blueprint)
      setIsBlueprintDetailsOpen(true)
    })
  }

  return (
    <>
      <div className="flex w-full flex-col gap-8">
        <Section className="gap-4">
          <div className="flex flex-col gap-1">
            <Heading>Base services</Heading>
            <p className="text-sm leading-5 text-neutral-subtle">Start from your own code, chart or configuration.</p>
          </div>
          <div
            className={clsx(
              'grid grid-cols-1 gap-3 sm:grid-cols-2',
              serviceEmpty.length > 4 ? 'md:grid-cols-3' : 'lg:grid-cols-4',
              // The paywall label is longer than a description: locked cards need the full page width to sit in one row.
              serviceEmpty.length > 4 && (serviceEmpty.some(({ lock }) => lock) ? 'xl:grid-cols-5' : 'lg:grid-cols-5')
            )}
          >
            {serviceEmpty.map((service) => (
              <BaseServiceCard key={service.title} {...service} />
            ))}
          </div>
        </Section>

        {isServiceCatalogEnabled && (
          <BlueprintQueryBoundary
            errorFallback={BlueprintSectionErrorFallback}
            fallback={<BlueprintSectionFallback />}
            resetKeys={[organizationId, isServiceCatalogEnabled]}
            title="blueprint catalog"
          >
            <BlueprintSection
              blueprintSearchInput={blueprintSearchInput}
              cloudProvider={cloudProvider}
              onBlueprintSearchInputChange={setBlueprintSearchInput}
              onViewDetails={openBlueprintDetails}
              lock={blueprintLock}
            />
          </BlueprintQueryBoundary>
        )}
        {!isServiceCatalogEnabled && (
          <>
            <SectionByTag
              title="Data & Storage"
              description="Find your perfect data and storage template with presets."
              tag="DATA_STORAGE"
              cloudProvider={cloudProvider}
              availableTemplates={availableTemplates}
              organizationId={organizationId}
              projectId={projectId}
              environmentId={environmentId}
            />
            <SectionByTag
              title="Back-end"
              description="Find your perfect Back-end template with presets."
              tag="BACK_END"
              cloudProvider={cloudProvider}
              availableTemplates={availableTemplates}
              organizationId={organizationId}
              projectId={projectId}
              environmentId={environmentId}
            />
            <SectionByTag
              title="Front-end"
              description="Find your perfect Front-end template with presets."
              tag="FRONT_END"
              cloudProvider={cloudProvider}
              availableTemplates={availableTemplates}
              organizationId={organizationId}
              projectId={projectId}
              environmentId={environmentId}
            />
            <Section>
              <Heading className="mb-1">IAC</Heading>
              <p className="mb-5 text-xs text-neutral-subtle">
                Deploy external cloud resources with Terraform or use IAC templates.
              </p>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {serviceEmpty
                  .filter((s) => s.title === 'Terraform')
                  .map((service) => (
                    <Card key={service.title} {...service} />
                  ))}
                {serviceTemplates
                  .filter((c) => c.cloud_provider === cloudProvider || !c.cloud_provider)
                  .filter(({ tag: t }) => t === 'IAC')
                  .sort((a, b) => a.title.localeCompare(b.title))
                  .map((service) => (
                    <CardService
                      key={service.title}
                      availableTemplates={availableTemplates}
                      organizationId={organizationId}
                      projectId={projectId}
                      environmentId={environmentId}
                      cloudProvider={cloudProvider}
                      {...service}
                    />
                  ))}
              </div>
            </Section>
            <SectionByTag
              title="More template"
              description="Look for other template presets."
              tag="OTHER"
              cloudProvider={cloudProvider}
              availableTemplates={availableTemplates}
              organizationId={organizationId}
              projectId={projectId}
              environmentId={environmentId}
            />
          </>
        )}
      </div>
      <BlueprintDetailsPanel
        blueprint={selectedBlueprint}
        open={isBlueprintDetailsOpen}
        onOpenChange={setIsBlueprintDetailsOpen}
        onExitComplete={() => setSelectedBlueprint(null)}
        lock={blueprintLock}
      />
      {paywall.element}
    </>
  )
}
