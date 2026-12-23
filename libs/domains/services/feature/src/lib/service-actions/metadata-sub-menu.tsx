import { type Environment } from 'qovery-typescript-axios'
import { useState } from 'react'
import { DropdownMenu, Icon } from '@qovery/shared/ui'
import { useCopyToClipboard } from '@qovery/shared/util-hooks'

export interface Metadata {
  label: string
  value: string
}

export function getEnvironmentMetadata(environment: Environment): Metadata[] {
  return [
    { label: 'Cluster ID', value: environment.cluster_id },
    { label: 'Organization ID', value: environment.organization.id },
    { label: 'Project ID', value: environment.project.id },
    { label: 'Environment ID', value: environment.id },
  ]
}

export function MetadataSubMenu({ title, metadata }: { title: string; metadata: Metadata[] }) {
  const [copiedMetadataLabel, setCopiedMetadataLabel] = useState<string>()
  const [, copyToClipboard] = useCopyToClipboard()

  const copyMetadata = ({ label, value }: Metadata) => {
    copyToClipboard(value)
    setCopiedMetadataLabel(label)
    setTimeout(() => {
      setCopiedMetadataLabel(undefined)
    }, 1000)
  }

  return (
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger icon={<Icon iconName="circle-info" />}>{title}</DropdownMenu.SubTrigger>
      <DropdownMenu.SubContent className="w-[290px]">
        <div className="flex flex-col gap-1 px-1 py-1">
          {metadata.map(({ label, value }) => (
            <DropdownMenu.Item
              key={label}
              className="grid h-auto grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-2 px-2 py-1.5"
              onSelect={(event) => {
                event.preventDefault()
                copyMetadata({ label, value })
              }}
            >
              <span className="text-ssm text-neutral-subtle">{label}</span>
              <span className="truncate font-mono text-ssm text-neutral" title={value}>
                {value}
              </span>
              <Icon
                iconName={copiedMetadataLabel === label ? 'check' : 'copy'}
                className="justify-self-end text-ssm text-neutral-subtle"
              />
            </DropdownMenu.Item>
          ))}
        </div>
      </DropdownMenu.SubContent>
    </DropdownMenu.Sub>
  )
}

export default MetadataSubMenu
