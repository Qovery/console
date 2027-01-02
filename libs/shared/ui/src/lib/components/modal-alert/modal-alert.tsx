import * as Dialog from '@radix-ui/react-dialog'
import { useContext } from 'react'
import Button from '../button/button'
import { ModalContext } from '../modal/modal-root'

export interface ModalAlertProps {
  isOpen: boolean
  // Given, the alert is controlled by its caller instead of the ModalProvider context
  onOpenChange?: (open: boolean) => void
  onConfirm?: () => void
  title?: string
  description?: string
  cancelLabel?: string
  confirmLabel?: string
  onCloseAutoFocus?: (event: Event) => void
}

export function ModalAlert({
  isOpen,
  onOpenChange,
  onConfirm,
  title = 'Discard changes?',
  description = 'Are you sure you want to discard your changes?',
  cancelLabel = 'Cancel',
  confirmLabel = 'Discard',
  onCloseAutoFocus,
}: ModalAlertProps) {
  const { setModalAlertOpen, setAlertModalChoice } = useContext(ModalContext)

  const choose = (choice: boolean) => {
    if (onOpenChange) {
      if (choice) onConfirm?.()
      onOpenChange(false)
      return
    }
    setAlertModalChoice(choice)
    setModalAlertOpen(!isOpen)
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange ?? (() => setModalAlertOpen(!isOpen))}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal__overlay fixed left-0 top-0 z-overlay flex h-screen w-full bg-background-overlay" />
        <Dialog.Content
          data-testid="modal-alert"
          onCloseAutoFocus={onCloseAutoFocus}
          style={{ width: `470px`, top: '200px' }}
          className="modal__content fixed left-1/2 top-[84px] z-modal rounded-md border border-neutral bg-background shadow-[0_0_32px_rgba(0,0,0,0.08)]"
        >
          <div className="max-h-[80vh] overflow-auto p-6">
            <Dialog.Title className="h4 mb-2 text-neutral">{title}</Dialog.Title>
            <Dialog.Description className="mb-6 text-sm text-neutral-subtle">{description}</Dialog.Description>

            <div className="flex justify-end gap-4">
              <Button type="button" size="lg" color="neutral" variant="plain" onClick={() => choose(false)}>
                {cancelLabel}
              </Button>
              <Button type="button" size="lg" onClick={() => choose(true)}>
                {confirmLabel}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default ModalAlert
