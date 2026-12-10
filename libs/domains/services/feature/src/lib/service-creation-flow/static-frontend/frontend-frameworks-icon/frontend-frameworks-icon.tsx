import clsx from 'clsx'
import {
  type StaticFrontendFrameworkId,
  getStaticFrontendFramework,
} from '../static-frontend-utils/static-frontend-utils'

// Leftmost logo sits on top.
const STACKED_FRAMEWORKS: { id: StaticFrontendFrameworkId; zIndex: string }[] = [
  { id: 'create-react-app', zIndex: 'z-30' },
  { id: 'nextjs', zIndex: 'z-20' },
  { id: 'vue', zIndex: 'z-10' },
]

export interface FrontendFrameworksIconProps {
  /** Set by the service catalog card: 20 in the compact layout, 32 in the detailed one. */
  height?: number
}

export function FrontendFrameworksIcon({ height = 32 }: FrontendFrameworksIconProps) {
  const isCompact = height <= 20

  return (
    <span className="flex shrink-0 items-center" aria-hidden>
      {STACKED_FRAMEWORKS.map(({ id, zIndex }, index) => {
        const framework = getStaticFrontendFramework(id)

        return (
          <span
            key={id}
            className={clsx(
              'relative flex items-center justify-center rounded-full border border-neutral bg-surface-neutral',
              zIndex,
              isCompact ? 'h-5 w-5' : 'h-8 w-8',
              index > 0 && (isCompact ? '-ml-2.5' : '-ml-4')
            )}
          >
            <img src={framework?.icon} alt="" className={isCompact ? 'h-3 w-3' : 'h-[18px] w-[18px]'} />
          </span>
        )
      })}
    </span>
  )
}
