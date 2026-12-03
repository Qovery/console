import { type Member } from 'qovery-typescript-axios'
import { Button, DropdownMenu, Icon, Tooltip } from '@qovery/shared/ui'

interface OwnerActionsProps {
  displayName: string
  candidates?: Member[]
  onTransfer?: (member: Member) => void
}

export function OwnerActions({ displayName, candidates, onTransfer }: OwnerActionsProps) {
  const emailCounts = new Map<string, number>()
  for (const member of candidates ?? []) emailCounts.set(member.email, (emailCounts.get(member.email) ?? 0) + 1)

  return (
    <div className="flex items-center justify-end gap-1">
      {candidates && onTransfer && (
        <DropdownMenu.Root>
          <Tooltip content="Transfer ownership">
            <DropdownMenu.Trigger asChild>
              <Button
                type="button"
                aria-label="Transfer ownership"
                variant="outline"
                color="neutral"
                size="sm"
                iconOnly
              >
                <Icon iconName="right-left" iconStyle="regular" />
              </Button>
            </DropdownMenu.Trigger>
          </Tooltip>
          <DropdownMenu.Content align="end" className="max-h-72 overflow-y-auto">
            <p className="px-2 py-1 text-xs font-medium text-neutral-subtle">Choose a new owner</p>
            {candidates.map((member) => (
              <DropdownMenu.Item
                className="h-auto shrink-0 py-1.5"
                key={member.id}
                textValue={member.name || member.email}
                onSelect={() => onTransfer(member)}
              >
                <span className="min-w-0">
                  <span className="block truncate">{member.name || member.email}</span>
                  {member.name && member.name !== member.email && (
                    <span className="block truncate text-xs text-neutral-subtle">{member.email}</span>
                  )}
                  {(emailCounts.get(member.email) ?? 0) > 1 && (
                    <span className="block break-all text-xs text-neutral-subtle">{member.id}</span>
                  )}
                </span>
              </DropdownMenu.Item>
            ))}
            {candidates.length === 0 && (
              <p className="px-2 py-1 text-sm text-neutral-subtle">No other members available.</p>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      )}
      <Tooltip content="You cannot remove the organization owner.">
        <span
          role="group"
          tabIndex={0}
          aria-label={'Remove member ' + displayName}
          className="inline-flex cursor-not-allowed rounded"
        >
          <Button
            type="button"
            aria-label={'Remove member ' + displayName}
            variant="outline"
            color="neutral"
            size="sm"
            iconOnly
            disabled
          >
            <Icon iconName="trash" iconStyle="regular" />
          </Button>
        </span>
      </Tooltip>
    </div>
  )
}
