import clsx from 'clsx'
import { type ElementRef, type PropsWithChildren, forwardRef, useState } from 'react'
import { SkeletonBox } from 'skullet/react'
import { twMerge } from '@qovery/shared/util-js'

export interface SkeletonProps extends PropsWithChildren {
  width?: number | string
  height?: number | string
  show?: boolean
  rounded?: boolean
  square?: boolean
  truncate?: boolean
  'aria-label'?: string
  className?: string
}

export const Skeleton = forwardRef<ElementRef<'div'>, SkeletonProps>(function Skeleton(
  { children, show = true, width, height, rounded, square, truncate, className, 'aria-label': label },
  forwardedRef
) {
  const [hasShownPlaceholder, setHasShownPlaceholder] = useState(show)
  if (show && !hasShownPlaceholder) setHasShownPlaceholder(true)

  return (
    <div
      ref={forwardedRef}
      aria-label={label}
      aria-busy={show}
      className={twMerge(
        clsx('flex', {
          truncate: truncate,
          'relative block': show,
          'motion-safe:animate-fadein': !show && hasShownPlaceholder,
          rounded: !rounded && !square,
        }),
        className
      )}
      style={{
        width: show ? width : '',
        height: show ? height : '',
        borderRadius: rounded ? '100%' : square ? '0' : '',
      }}
    >
      {show ? (
        <SkeletonBox className="pointer-events-none absolute inset-0" width="100%" height="100%" radius="inherit" />
      ) : (
        children
      )}
    </div>
  )
})

export default Skeleton
