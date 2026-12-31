import * as Dialog from '@radix-ui/react-dialog'
import { type ReactNode } from 'react'
import { Button } from '../button/button'
import { Icon } from '../icon/icon'

export interface FullScreenEditorFrameProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  children: ReactNode
  onEscapeKeyDown?: Dialog.DialogContentProps['onEscapeKeyDown']
  onCloseAutoFocus?: Dialog.DialogContentProps['onCloseAutoFocus']
}

export function FullScreenEditorFrame({
  open,
  onOpenChange,
  title,
  description,
  children,
  onEscapeKeyDown,
  onCloseAutoFocus,
}: FullScreenEditorFrameProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-background-overlay" />
        <Dialog.Content
          data-testid="value-full-screen-editor"
          className="fixed left-1/2 top-6 z-modal h-[calc(100dvh-48px)] w-[calc(100vw-48px)] -translate-x-1/2 rounded-md border border-neutral bg-background shadow-[0_0_32px_rgba(0,0,0,0.08)]"
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={onEscapeKeyDown}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Dialog.Description className="sr-only">{description}</Dialog.Description>
          <div className="h-full overflow-auto">
            <Button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close fullscreen editor"
              variant="plain"
              size="md"
              radius="full"
              className="absolute right-4 top-4"
              iconOnly
            >
              <Icon iconName="xmark" iconStyle="solid" />
            </Button>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default FullScreenEditorFrame
