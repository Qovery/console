import { Command } from 'cmdk'
import { type ComponentPropsWithoutRef, forwardRef, useState } from 'react'
import { ServiceAvatar } from '@qovery/domains/services/feature'
import { Button, Checkbox, DropdownMenu, Icon, Popover, Tooltip, Truncate } from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'
import {
  type DeployByVersionService,
  type ServiceVersionSelections,
  type VersionOption,
  getFirstDeployableVersion,
  getLatestVersion,
} from './deploy-by-version'

function Version({ service, value, latest }: { service: DeployByVersionService; value?: string; latest?: boolean }) {
  if (!value) return <span className="text-neutral-subtle">Not deployed</span>

  if (service.sourceType === 'container') {
    return (
      <span className="flex min-w-0 items-center gap-1 text-ssm">
        <span className="max-w-32 truncate" title={value}>
          {value}
        </span>
        {latest && <span className="shrink-0 text-neutral-subtle">· Latest</span>}
      </span>
    )
  }

  return (
    <span className="flex min-w-0 items-center gap-1">
      {service.sourceType === 'git' && (
        <Icon iconName="code-commit" iconStyle="regular" className="shrink-0 text-ssm" />
      )}
      <span className="truncate text-ssm">
        {latest ? 'Latest' : service.sourceType === 'git' ? value.slice(0, 7) : value}
      </span>
    </span>
  )
}

function VersionServiceAvatar({ service }: { service: DeployByVersionService }) {
  const props = {
    size: 'custom' as const,
    radius: 'none' as const,
    serviceAvatarRadius: 'sm' as const,
    className: 'h-5 w-5',
  }

  if (service.serviceType === 'JOB') {
    if (!service.jobType) return null
    return (
      <ServiceAvatar
        {...props}
        service={{ icon_uri: service.iconUri, serviceType: 'JOB', job_type: service.jobType }}
      />
    )
  }

  return <ServiceAvatar {...props} service={{ icon_uri: service.iconUri, serviceType: service.serviceType }} />
}

function versionOptionClassName(selected: boolean, disabled?: boolean) {
  return twMerge(
    'flex h-[62px] w-full shrink-0 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-none border-b border-neutral px-3 py-3 text-left font-normal last:border-b-0 hover:bg-surface-neutral-subtle data-[highlighted]:bg-surface-neutral-subtle',
    selected && 'bg-surface-neutral-subtle',
    disabled &&
      'cursor-not-allowed hover:bg-transparent data-[disabled]:pointer-events-auto data-[highlighted]:bg-transparent'
  )
}

function VersionOptionLabel({ option, isGit, selected }: { option: VersionOption; isGit: boolean; selected: boolean }) {
  return (
    <>
      <span
        className={twMerge(
          'flex min-w-0 items-center gap-1 text-sm font-normal leading-5 text-neutral',
          option.isDisabled && 'text-neutral-disabled'
        )}
      >
        <span className="truncate">{isGit ? option.value.slice(0, 7) : option.value}</span>
        {selected && <Icon iconName="check" className="shrink-0 text-sm text-positive" />}
      </span>
      {(option.message || option.disabledReason) && (
        <span
          className={twMerge(
            'w-full truncate text-ssm font-normal leading-4 text-neutral-subtle',
            option.isDisabled && 'text-neutral-disabled'
          )}
        >
          {option.message ?? option.disabledReason}
        </span>
      )}
    </>
  )
}

function VersionOptionButton({
  option,
  isGit,
  selected,
  onChange,
}: {
  option: VersionOption
  isGit: boolean
  selected: boolean
  onChange: (version: string) => void
}) {
  return (
    <DropdownMenu.Item
      color="neutral"
      disabled={option.isDisabled}
      className={versionOptionClassName(selected, option.isDisabled)}
      onSelect={() => onChange(option.value)}
    >
      <VersionOptionLabel option={option} isGit={isGit} selected={selected} />
    </DropdownMenu.Item>
  )
}

function VersionOptions({
  service,
  value,
  onChange,
}: {
  service: DeployByVersionService
  value: string
  onChange: (version: string) => void
}) {
  return service.versions.map((option) => (
    <VersionOptionButton
      key={option.value}
      option={option}
      isGit={service.sourceType === 'git'}
      selected={option.value === value}
      onChange={onChange}
    />
  ))
}

interface VersionSelectorProps {
  service: DeployByVersionService
  value: string
  selected: boolean
  disabled: boolean
  onChange: (version: string) => void
}

const VersionSelectorButton = forwardRef<
  HTMLButtonElement,
  Omit<VersionSelectorProps, 'onChange'> & ComponentPropsWithoutRef<'button'>
>(function VersionSelectorButton({ service, value, selected, disabled, className, ...props }, ref) {
  return (
    <Button
      {...props}
      ref={ref}
      type="button"
      size="xs"
      color="neutral"
      variant="outline"
      disabled={disabled}
      aria-label={`Select a version for ${service.name}`}
      className={twMerge('group justify-between', selected && 'border-brand-subtle', className)}
    >
      <Version service={service} value={value} latest={value === getLatestVersion(service)} />
      <Icon
        iconName="chevron-down"
        className="shrink-0 text-ssm transition-transform duration-200 ease-[cubic-bezier(0.87,_0,_0.13,_1)] group-data-[state=open]:rotate-180"
      />
    </Button>
  )
})

function ImageTagSelector({ onChange, ...props }: VersionSelectorProps) {
  const { service, value } = props
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const typedTag = search.trim()
  const options = service.versions.filter((option) => option.value.toLowerCase().includes(typedTag.toLowerCase()))
  const canUseTypedTag =
    typedTag !== '' && typedTag !== 'latest' && !service.versions.some((option) => option.value === typedTag)

  const changeOpen = (isOpen: boolean) => {
    setOpen(isOpen)
    if (!isOpen) setSearch('')
  }

  const selectTag = (tag: string) => {
    onChange(tag)
    changeOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <Popover.Trigger>
        <VersionSelectorButton {...props} />
      </Popover.Trigger>
      <Popover.Content align="end" sideOffset={4} className="w-80 overflow-hidden rounded-md p-0">
        <Command shouldFilter={false} label={`Image tags for ${service.name}`}>
          <Command.Input
            value={search}
            onValueChange={setSearch}
            placeholder="Search or type a tag"
            className="h-9 w-full border-b border-neutral bg-transparent px-3 text-sm text-neutral placeholder:text-neutral-subtle focus:outline-none"
          />
          <Command.List
            data-testid="version-options"
            className="max-h-[248px] overflow-y-auto overflow-x-hidden overscroll-contain"
          >
            {canUseTypedTag && (
              <Command.Item
                value={`typed:${typedTag}`}
                onSelect={() => selectTag(typedTag)}
                className={twMerge(versionOptionClassName(false), 'data-[selected=true]:bg-surface-neutral-subtle')}
              >
                <span className="flex w-full min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm leading-5 text-neutral">Use “{typedTag}”</span>
                  <span className="truncate text-ssm leading-4 text-neutral-subtle">Tag not in the fetched list</span>
                </span>
              </Command.Item>
            )}
            {options.map((option) => (
              <Command.Item
                key={option.value}
                value={option.value}
                disabled={option.isDisabled}
                onSelect={() => selectTag(option.value)}
                className={twMerge(
                  versionOptionClassName(option.value === value, option.isDisabled),
                  'data-[selected=true]:bg-surface-neutral-subtle',
                  option.isDisabled && 'data-[selected=true]:bg-transparent'
                )}
              >
                <VersionOptionLabel option={option} isGit={false} selected={option.value === value} />
              </Command.Item>
            ))}
            <Command.Empty className="px-3 py-4 text-center text-ssm text-neutral-subtle">No tag found</Command.Empty>
          </Command.List>
        </Command>
      </Popover.Content>
    </Popover.Root>
  )
}

function VersionSelector({ onChange, ...props }: VersionSelectorProps) {
  if (props.service.sourceType === 'container') return <ImageTagSelector onChange={onChange} {...props} />

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <VersionSelectorButton {...props} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        align="end"
        data-testid="version-options"
        className="z-dropdown max-h-[248px] w-80 gap-0 overflow-y-auto overflow-x-hidden overscroll-contain rounded-md p-0"
      >
        <VersionOptions service={props.service} value={props.value} onChange={onChange} />
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  )
}

export function ServiceVersionRow({
  service,
  selection,
  onToggle,
  onVersionChange,
}: {
  service: DeployByVersionService
  selection: ServiceVersionSelections[string]
  onToggle: () => void
  onVersionChange: (version: string) => void
}) {
  const hasVersions = Boolean(getFirstDeployableVersion(service))
  const disabled = service.isSkipped || !hasVersions
  const tooltip = service.isSkipped
    ? 'This service is skipped and cannot be deployed at environment level.'
    : service.hasVersionError
      ? 'Versions could not be loaded for this service.'
      : 'No versions are available for this service.'

  return (
    <Tooltip content={tooltip} disabled={!disabled}>
      <li
        data-testid="service-version-row"
        className={twMerge(
          'flex min-h-[53px] items-center gap-3 border border-b-0 border-neutral p-4 last:border-b',
          'first:rounded-t-md last:rounded-b-md',
          selection.selected && !disabled && 'bg-surface-brand-subtle',
          disabled && 'opacity-50'
        )}
      >
        <label
          htmlFor={`deploy-service-${service.id}`}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-4"
        >
          <Checkbox
            id={`deploy-service-${service.id}`}
            checked={selection.selected}
            disabled={disabled}
            onCheckedChange={(checked) => checked !== 'indeterminate' && onToggle()}
          />
          <span className="flex min-w-0 items-center gap-2">
            <VersionServiceAvatar service={service} />
            <span className="min-w-0 text-sm font-medium text-neutral">
              <Truncate truncateLimit={28} text={service.name} />
            </span>
          </span>
        </label>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={twMerge(
              'flex h-6 items-center rounded border border-neutral bg-surface-neutral px-1.5 text-neutral',
              selection.selected && !disabled && 'border-brand-subtle'
            )}
          >
            <Version
              service={service}
              value={service.currentVersion}
              latest={service.currentVersion === getLatestVersion(service)}
            />
          </span>
          <Icon iconName="arrow-right" className="text-ssm text-neutral-subtle" />
          <VersionSelector
            service={service}
            value={selection.version}
            selected={selection.selected}
            disabled={disabled}
            onChange={onVersionChange}
          />
        </div>
      </li>
    </Tooltip>
  )
}
