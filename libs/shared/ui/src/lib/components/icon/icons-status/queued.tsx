import { type ComponentPropsWithoutRef, forwardRef } from 'react'
import { twMerge } from '@qovery/shared/util-js'
import Icon from '../icon'

export const QueuedIcon = forwardRef<HTMLSpanElement, ComponentPropsWithoutRef<'span'>>(function QueuedIcon(
  { className, ...props },
  ref
) {
  return (
    <span
      ref={ref}
      className={twMerge(
        'flex h-4 w-4 items-center justify-center text-neutral-disabled [container-type:inline-size]',
        className
      )}
      {...props}
    >
      <Icon iconName="circle-dashed" iconStyle="regular" className="text-[length:100cqw]" />
    </span>
  )
})

export default QueuedIcon
