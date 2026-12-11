import { type IconName } from '@fortawesome/fontawesome-common-types'
import { useState } from 'react'
import { useCopyToClipboard } from '@qovery/shared/util-hooks'
import { twMerge } from '@qovery/shared/util-js'
import Button, { type ButtonProps } from '../button/button'
import Icon from '../icon/icon'

export interface CopyButtonProps {
  content: string
  size?: ButtonProps['size']
  iconPosition?: 'left' | 'right'
  className?: string
  iconOnly?: boolean
  /** The accessible name of an icon-only button, e.g. "Copy IBAN" (default "Copy"). */
  label?: string
}

export function CopyButton({
  content,
  size,
  iconPosition = 'right',
  className,
  iconOnly = false,
  label = 'Copy',
}: CopyButtonProps) {
  const [icon, setIcon] = useState<IconName>('copy')
  const [, copyToClipboard] = useCopyToClipboard()

  const onClickCopyToClipboard = (content: string) => {
    copyToClipboard(content)
    setIcon('check')
    setTimeout(() => {
      setIcon('copy')
    }, 1000)
  }

  return (
    <Button
      type="button"
      color="neutral"
      variant="outline"
      size={size}
      iconOnly={iconOnly}
      aria-label={iconOnly ? label : undefined}
      onClick={() => onClickCopyToClipboard(content)}
      className={twMerge('cursor-pointer font-sans font-medium', className)}
    >
      {iconPosition === 'left' && <Icon iconName={icon} iconStyle="solid" className="text-sm" />}
      {!iconOnly && 'Copy'}
      {iconPosition === 'right' && <Icon iconName={icon} className="text-sm" />}
    </Button>
  )
}

export default CopyButton
