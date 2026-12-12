import { type PropsWithChildren } from 'react'
import { SkulletProvider } from 'skullet/react'

const colors = { base: 'var(--neutral-4)', highlight: 'var(--neutral-5)' }
const theme = { light: colors, dark: colors, animation: 'shimmer', speed: 'slow' } as const

export function SkeletonProvider({ children }: PropsWithChildren) {
  return (
    <SkulletProvider theme={theme} reveal="together">
      {children}
    </SkulletProvider>
  )
}

export { Skeleton as MeasuredSkeleton, SkeletonSuspense } from 'skullet/react'
