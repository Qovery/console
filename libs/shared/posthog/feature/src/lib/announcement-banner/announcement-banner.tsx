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

  return (
    <Banner
      color={color}
      stackOnMobile
      className={twMerge(
        'max-md:justify-start max-md:py-3',
        usesBannerDismissButton && 'md:px-12',
        hasMultiple && 'md:px-[170px]'
      )}
      buttonLabel={hasActionButton ? buttonLabel : undefined}
      buttonIconRight={hasActionButton ? 'arrow-up-right-from-square' : undefined}
      onClickButton={hasActionButton ? () => window.open(buttonUrl, '_blank', 'noopener,noreferrer') : undefined}
      dismissible={usesBannerDismissButton}
      onDismiss={usesBannerDismissButton ? handleDismiss : undefined}
      navigation={
        hasMultiple && (
          <BannerNavigation
            currentIndex={currentIndex}
            count={visibleBanners.length}
            color={color}
            onPrevious={handlePrev}
            onNext={handleNext}
          >
            {dismissible && <div className="mx-3 h-4 w-px bg-current opacity-20" />}
            {dismissible && (
              <Button
                type="button"
                className={BANNER_ICON_BUTTON_CLASSNAME}
                variant="plain"
                color={color}
                onClick={handleDismiss}
                aria-label="Dismiss"
              >
                <Icon iconName="xmark" />
              </Button>
            )}
          </BannerNavigation>
        )
      }
    >
      <Tooltip content={bannerText} side="bottom" classNameContent="max-w-[480px] text-center whitespace-normal">
        <span className="block min-w-0 break-words text-left md:truncate md:text-center" title={bannerText}>
          {title && <strong className="max-md:mb-1 max-md:block md:mr-2">{title}</strong>}
          {message}
        </span>
      </Tooltip>
    </Banner>
  )
}

export default AnnouncementBanner
