import { useState } from 'react'
import { Banner, BannerNavigation, Button, Icon, Tooltip } from '@qovery/shared/ui'
import { useLocalStorage } from '@qovery/shared/util-hooks'
import { twMerge } from '@qovery/shared/util-js'
import {
  type AnnouncementBannerPayload,
  useAnnouncementBanner,
} from '../hooks/use-announcement-banner/use-announcement-banner'

const VARIANT_TO_COLOR_MAP: Record<AnnouncementBannerPayload['variant'], 'brand' | 'yellow' | 'red'> = {
  info: 'brand',
  warning: 'yellow',
  error: 'red',
}

const VARIANT_PRIORITY: Record<AnnouncementBannerPayload['variant'], number> = {
  error: 0,
  warning: 1,
  info: 2,
}

const BANNER_ICON_BUTTON_CLASSNAME = 'flex h-7 w-7 items-center justify-center p-0'

const LEGACY_DISMISSED_KEY = 'announcement_banner_dismissed'
const DISMISSED_MESSAGES_KEY = 'announcement_banners_dismissed'

function isLegacyDismissed(message: string): boolean {
  if (typeof window === 'undefined') return false

  const raw = localStorage.getItem(LEGACY_DISMISSED_KEY)
  if (!raw) return false
  try {
    return JSON.parse(raw) === message
  } catch {
    return false
  }
}

function getBannerKey(banner: AnnouncementBannerPayload): string {
  return banner.id ?? banner.message
}

export function AnnouncementBanner() {
  const banners = useAnnouncementBanner()
  const [dismissedMessages, setDismissedMessages] = useLocalStorage<string[]>(DISMISSED_MESSAGES_KEY, [])
  const [selectedBannerKey, setSelectedBannerKey] = useState<string>()

  function isBannerDismissed(banner: AnnouncementBannerPayload): boolean {
    const key = getBannerKey(banner)
    if (dismissedMessages?.includes(key)) return true
    return isLegacyDismissed(banner.message)
  }

  const visibleBanners = banners
    .filter((b) => !b.dismissible || !isBannerDismissed(b))
    .sort((a, b) => VARIANT_PRIORITY[a.variant] - VARIANT_PRIORITY[b.variant])

  if (visibleBanners.length === 0) return null

  const selectedBannerIndex =
    selectedBannerKey === undefined
      ? -1
      : visibleBanners.findIndex((visibleBanner) => getBannerKey(visibleBanner) === selectedBannerKey)
  const currentIndex = selectedBannerIndex === -1 ? 0 : selectedBannerIndex
  const banner = visibleBanners[currentIndex]
  const { title, message, variant, dismissible, buttonLabel, buttonUrl } = banner
  const currentBannerKey = getBannerKey(banner)
  const color = VARIANT_TO_COLOR_MAP[variant]
  const hasActionButton = Boolean(buttonLabel && buttonUrl)
  const hasMultiple = visibleBanners.length > 1
  const usesBannerDismissButton = dismissible && !hasMultiple
  const bannerText = title ? `${title} ${message}` : message

  const handlePrev = () => {
    const previousIndex = (currentIndex - 1 + visibleBanners.length) % visibleBanners.length
    setSelectedBannerKey(getBannerKey(visibleBanners[previousIndex]))
  }

  const handleNext = () => {
    const nextIndex = (currentIndex + 1) % visibleBanners.length
    setSelectedBannerKey(getBannerKey(visibleBanners[nextIndex]))
  }

  const handleDismiss = () => {
    if (visibleBanners.length === 1) {
      setSelectedBannerKey(undefined)
    } else if (currentIndex >= visibleBanners.length - 1) {
      setSelectedBannerKey(getBannerKey(visibleBanners[currentIndex - 1]))
    } else {
      setSelectedBannerKey(getBannerKey(visibleBanners[currentIndex + 1]))
    }

    if (!dismissedMessages?.includes(currentBannerKey)) {
      setDismissedMessages([...(dismissedMessages ?? []), currentBannerKey])
    }
  }

  const dismissButton = dismissible && (
    <Button
      type="button"
      className={twMerge(BANNER_ICON_BUTTON_CLASSNAME, !hasMultiple && 'md:absolute md:right-2')}
      variant="plain"
      color={color}
      onClick={handleDismiss}
      aria-label="Dismiss"
    >
      <Icon iconName="xmark" />
    </Button>
  )

  return (
    <Banner
      color={color}
      className={twMerge(
        'gap-2 max-md:h-10 max-md:py-0 md:gap-4',
        usesBannerDismissButton && 'md:px-12',
        hasMultiple && 'md:px-[170px]'
      )}
    >
      <Tooltip content={bannerText} side="bottom" classNameContent="max-w-[480px] text-center whitespace-normal">
        <span
          key={currentBannerKey}
          tabIndex={0}
          className="no-scrollbar group min-w-0 overflow-x-auto whitespace-nowrap max-md:flex-1 max-md:[container-type:inline-size] md:truncate"
        >
          <span className="group-hover:[animation-play-state:paused] group-focus:!animate-none max-md:block max-md:w-max motion-safe:max-md:animate-announcement-scroll">
            {title && <strong>{title} </strong>}
            {message}
          </span>
        </span>
      </Tooltip>
      {hasActionButton && (
        <Button
          type="button"
          color={color}
          variant="solid"
          onClick={() => window.open(buttonUrl, '_blank', 'noopener,noreferrer')}
          aria-label={buttonLabel}
          title={buttonLabel}
        >
          <span className="max-md:hidden">{buttonLabel}</span>
          <Icon iconName="arrow-up-right-from-square" />
        </Button>
      )}
      {hasMultiple ? (
        <BannerNavigation
          currentIndex={currentIndex}
          count={visibleBanners.length}
          color={color}
          onPrevious={handlePrev}
          onNext={handleNext}
        >
          {dismissible && <div className="mx-1 h-4 w-px bg-current opacity-20 md:mx-3" />}
          {dismissButton}
        </BannerNavigation>
      ) : (
        dismissButton
      )}
    </Banner>
  )
}

export default AnnouncementBanner
