import { Skeleton as SkeletonBlock } from '../skeleton/skeleton'
import { Header } from './settings-catalog-header'

const TAB_WIDTHS = [96, 128, 80, 112, 104]
const CATEGORY_COUNT = 2
const ROW_COUNT = 4

function SkeletonRow() {
  return (
    <li className="flex flex-col gap-3 px-4 py-3 text-sm lg:flex-row lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <SkeletonBlock width={192} height={20} />
        <SkeletonBlock className="max-w-full" width={224} height={24} />
        <SkeletonBlock className="max-w-full" width={360} height={20} />
        <SkeletonBlock width={64} height={24} />
      </div>
      <div className="w-full shrink-0 lg:w-72">
        <SkeletonBlock className="w-full" height={24} />
      </div>
    </li>
  )
}

function SkeletonCategory() {
  return (
    <div className="flex flex-col gap-4">
      <SkeletonBlock width={160} height={24} />
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <SkeletonBlock width={128} height={20} />
          <SkeletonBlock className="max-w-full" width={320} height={20} />
        </div>
        <ul className="divide-y divide-neutral rounded-lg border border-neutral bg-surface-neutral">
          {Array.from({ length: ROW_COUNT }, (_, index) => (
            <SkeletonRow key={index} />
          ))}
        </ul>
      </div>
    </div>
  )
}

export function Skeleton() {
  return (
    <div className="flex flex-col gap-8" data-testid="settings-catalog-skeleton">
      <span role="status" className="sr-only">
        Loading settings
      </span>
      <Header>
        <div className="pb-2" data-testid="settings-catalog-skeleton-search">
          <SkeletonBlock className="w-full" height={32} />
        </div>
        <div className="border-b border-neutral">
          <div className="flex h-11 items-center gap-6 overflow-x-auto">
            {TAB_WIDTHS.map((width, index) => (
              <SkeletonBlock key={index} className="shrink-0" width={width} height={16} />
            ))}
          </div>
        </div>
      </Header>
      {Array.from({ length: CATEGORY_COUNT }, (_, index) => (
        <SkeletonCategory key={index} />
      ))}
    </div>
  )
}
