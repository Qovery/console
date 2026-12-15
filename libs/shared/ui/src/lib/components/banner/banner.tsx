import { type IconName } from '@fortawesome/fontawesome-common-types'
import { type VariantProps, cva } from 'class-variance-authority'
import { type ComponentPropsWithoutRef, type PropsWithChildren, type ReactNode, forwardRef } from 'react'
import { twMerge } from '@qovery/shared/util-js'
import Button from '../button/button'
import Icon from '../icon/icon'

const bannerVariants = cva(
  'flex h-10 items-center justify-center text-sm font-medium max-md:h-auto max-md:min-h-10 max-md:px-4 max-md:py-2',
  {
    variants: {
      color: {
        brand: ['bg-surface-brand-component', 'text-brand'],
        yellow: ['bg-surface-warning-component', 'text-warning'],
        purple: ['bg-surface-accent1-component', 'text-accent1'],
        red: ['bg-surface-negative-component', 'text-negative'],
      },
    },
  }
)
type BannerDivProps = Omit<ComponentPropsWithoutRef<'div'>, 'color'>

export type BannerColor = NonNullable<VariantProps<typeof bannerVariants>['color']>

// Map banner colors to the subset supported by Button (no `purple` on Button)
const BANNER_TO_BUTTON_COLOR: Record<BannerColor, 'brand' | 'yellow' | 'red'> = {
  brand: 'brand',
  yellow: 'yellow',
  red: 'red',
  purple: 'brand',
}

export interface BannerProps extends BannerDivProps, VariantProps<typeof bannerVariants> {
  navigation?: ReactNode
  stackOnMobile?: boolean
  buttonLabel?: string
  buttonIconRight?: IconName
  onClickButton?: () => void
  dismissible?: boolean
  onDismiss?: () => void
}

export interface BannerNavigationProps extends PropsWithChildren {
  currentIndex: number
  count: number
  onPrevious: () => void
  onNext: () => void
  color?: BannerColor
}

export function BannerNavigation({
  currentIndex,
  count,
  onPrevious,
  onNext,
  color = 'yellow',
  children,
}: BannerNavigationProps) {
  if (count <= 1) return null

  const buttonColor = BANNER_TO_BUTTON_COLOR[color]

  return (
    <div className="flex items-center md:absolute md:right-2 md:top-1/2 md:-translate-y-1/2">
      <Button
        type="button"
        className="flex h-7 w-7 items-center justify-center p-0"
        variant="plain"
        color={buttonColor}
        onClick={onPrevious}
        aria-label="Previous"
      >
        <Icon iconName="chevron-left" />
      </Button>
      <span className="min-w-[28px] text-center text-xs" aria-live="polite" aria-atomic="true">
        {currentIndex + 1}/{count}
      </span>
      <Button
        type="button"
        className="flex h-7 w-7 items-center justify-center p-0"
        variant="plain"
        color={buttonColor}
        onClick={onNext}
        aria-label="Next"
      >
        <Icon iconName="chevron-right" />
      </Button>
      {children}
    </div>
  )
}

export const Banner = forwardRef<HTMLDivElement, PropsWithChildren<BannerProps>>(function Banner(
  {
    children,
    navigation,
    stackOnMobile = Boolean(navigation),
    buttonLabel,
    buttonIconRight,
    onClickButton,
    color = 'yellow',
    dismissible = false,
    onDismiss,
    className,
    ...props
  },
  forwardedRef
) {
  const buttonColor = color ? BANNER_TO_BUTTON_COLOR[color] : 'brand'

  return (
    <div
      className={twMerge(
        bannerVariants({ color }),
        'relative',
        stackOnMobile && 'max-md:flex-wrap max-md:gap-2',
        dismissible && 'max-md:pr-12',
        className
      )}
      ref={forwardedRef}
      {...props}
    >
      {stackOnMobile ? <div className="min-w-0 basis-full text-center md:contents">{children}</div> : children}
      {buttonLabel && (
        <Button
          type="button"
          className={stackOnMobile ? 'md:ml-4' : 'ml-4'}
          variant="solid"
          color={buttonColor}
          onClick={onClickButton}
        >
          {buttonLabel}
          {buttonIconRight && <Icon iconName={buttonIconRight} />}
        </Button>
      )}
      {navigation}
      {dismissible && (
        <Button
          type="button"
          className={twMerge(
            'absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center p-0',
            stackOnMobile && 'max-md:top-2 max-md:translate-y-0'
          )}
          variant={stackOnMobile ? 'plain' : undefined}
          color={buttonColor}
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <Icon iconName="xmark" iconStyle="solid" />
        </Button>
      )}
    </div>
  )
})

export default Banner
