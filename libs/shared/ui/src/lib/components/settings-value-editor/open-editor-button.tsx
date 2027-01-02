import { forwardRef } from 'react'
import { Button, type ButtonProps } from '../button/button'
import { Icon } from '../icon/icon'

export interface OpenEditorButtonProps extends Omit<ButtonProps, 'children' | 'iconOnly'> {
  readOnly?: boolean
}

export const OpenEditorButton = forwardRef<HTMLButtonElement, OpenEditorButtonProps>(function OpenEditorButton(
  { readOnly = false, variant = 'plain', color = 'neutral', size = 'sm', 'aria-label': ariaLabel, ...props },
  forwardedRef
) {
  return (
    <Button
      {...props}
      ref={forwardedRef}
      type="button"
      variant={variant}
      color={color}
      size={size}
      iconOnly
      aria-label={ariaLabel ?? (readOnly ? 'View' : 'Open editor')}
    >
      <Icon iconName="arrows-maximize" iconStyle="regular" className="text-xs" />
    </Button>
  )
})
