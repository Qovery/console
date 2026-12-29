import clsx from 'clsx'
import NextJS from 'devicon/icons/nextjs/nextjs-original.svg'
import ReactLogo from 'devicon/icons/react/react-original.svg'
import Vue from 'devicon/icons/vuejs/vuejs-original.svg'

const STACKED_FRAMEWORKS = [
  { icon: ReactLogo, zIndex: 'z-30' },
  { icon: NextJS, zIndex: 'z-20' },
  { icon: Vue, zIndex: 'z-10' },
]

export interface FrontendFrameworksIconProps {
  /** Set by the service catalog card: 20 in the compact layout, 32 in the detailed one. */
  height?: number
}

export function FrontendFrameworksIcon({ height = 32 }: FrontendFrameworksIconProps) {
  const isCompact = height <= 20

  return (
    <span className="flex shrink-0 items-center" aria-hidden>
      {STACKED_FRAMEWORKS.map(({ icon, zIndex }, index) => {
        return (
          <span
            key={icon}
            className={clsx(
              'relative flex items-center justify-center rounded-full border border-neutral bg-surface-neutral',
              zIndex,
              isCompact ? 'h-5 w-5' : 'h-8 w-8',
              index > 0 && (isCompact ? '-ml-2.5' : '-ml-4')
            )}
          >
            <img src={icon} alt="" className={isCompact ? 'h-3 w-3' : 'h-[18px] w-[18px]'} />
          </span>
        )
      })}
    </span>
  )
}
