import { useParams } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { useEffect, useRef } from 'react'
import { useOrganizationDomainsAccess } from '@qovery/domains/service-settings/feature'
import { Button, Heading, Icon, Link, Section } from '@qovery/shared/ui'
import { useLocalStorage } from '@qovery/shared/util-hooks'

// Project a meridian from one limb to the other without scaling its stroke through zero.
const LEFT_MERIDIAN = 'M80 4 C38 4 4 38 4 80 S38 156 80 156'
const RIGHT_MERIDIAN = 'M80 4 C122 4 156 38 156 80 S122 156 80 156'

const INTRO_DURATION_MS = 2000
const ROTATION_SECONDS = 48
const EXTRA_ROTATION_SECONDS = ROTATION_SECONDS / 3
const MERIDIAN_DURATION = ROTATION_SECONDS / 2

function DomainsGlobe() {
  const globeRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const globe = globeRef.current
    if (!globe || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const start = performance.now()
    const advance = (now: number) => {
      const elapsed = Math.max(0, now - start)
      const progress = Math.min(elapsed / INTRO_DURATION_MS, 1)
      // Ease only the extra rotation so the SVG continues at its native speed without a pause.
      const offset = EXTRA_ROTATION_SECONDS * (1 - (1 - progress) ** 3)
      globe.setCurrentTime(elapsed / 1000 + offset)
      if (progress < 1) frame = requestAnimationFrame(advance)
    }

    let frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <svg
      ref={globeRef}
      aria-hidden="true"
      viewBox="0 0 160 160"
      fill="none"
      stroke="currentColor"
      className="pointer-events-none absolute -bottom-16 left-[max(15.5rem,calc(100%_-_8.5rem))] size-48 -rotate-[24deg] text-neutral-subtle opacity-20 motion-safe:animate-globe-enter"
    >
      <circle cx="80" cy="80" r="76" />
      <g className="motion-safe:hidden">
        <ellipse cx="80" cy="80" rx="54" ry="76" />
        <ellipse cx="80" cy="80" rx="20" ry="76" />
      </g>
      <g className="motion-reduce:hidden">
        {[0, 1, 2, 3, 4, 5].map((index, _, meridians) => {
          const begin = `-${((index + 0.5) * MERIDIAN_DURATION) / meridians.length}s`
          return (
            <path key={index} d={LEFT_MERIDIAN}>
              <animate
                attributeName="d"
                from={LEFT_MERIDIAN}
                to={RIGHT_MERIDIAN}
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.3642 0 0.6358 1"
                begin={begin}
                dur={`${MERIDIAN_DURATION}s`}
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                keyTimes="0;0.12;0.88;1"
                begin={begin}
                dur={`${MERIDIAN_DURATION}s`}
                repeatCount="indefinite"
              />
            </path>
          )
        })}
      </g>
      <path d="M4 80h152M12 46q68 20 136 0M12 114q68-20 136 0M34.4 19.2q45.6 14 91.2 0M34.4 140.8q45.6-14 91.2 0" />
    </svg>
  )
}

export function SectionDomainsHighlight() {
  const { organizationId = '' } = useParams({ strict: false })
  const { isAdmin, loading } = useOrganizationDomainsAccess(organizationId)
  const [isVisible, setIsVisible] = useLocalStorage('domains-highlight-visible', true)

  if (loading || !isAdmin || !isVisible) return null

  return (
    <Section className="relative min-h-[162px] overflow-hidden rounded-lg border border-neutral bg-surface-neutral p-5">
      <Button
        variant="plain"
        color="neutral"
        size="xs"
        iconOnly
        aria-label="Dismiss Domains card"
        className="absolute right-2 top-2"
        onClick={() => setIsVisible(false)}
      >
        <Icon iconName="xmark" />
      </Button>
      <Heading className="pr-6">All your domains in one place</Heading>
      <p className="mb-4 mt-2 max-w-56 text-sm text-neutral-subtle">
        Check DNS status and see which service each domain points to.
      </p>
      <Link
        to="/organization/$organizationId/domains"
        params={{ organizationId }}
        color="brand"
        className="mt-auto gap-2 self-start"
        onClick={() => posthog.capture('discover-domains-clicked')}
      >
        View domains
        <Icon iconName="arrow-right" className="text-xs" />
      </Link>
      <DomainsGlobe />
    </Section>
  )
}
