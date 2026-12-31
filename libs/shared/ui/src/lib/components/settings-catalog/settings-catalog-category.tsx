import { type ReactNode, forwardRef } from 'react'
import { Heading } from '../heading/heading'
import { Section } from '../section/section'

export interface CategoryProps {
  id: string
  title: ReactNode
  children: ReactNode
}

export const SCROLL_MARGIN_CLASS_NAME = 'scroll-mt-[calc(2.75rem+1px+var(--header-h,0px)+1.5rem)]'

// The same margin for the controls a caller passes in a row's field, which can't all take a class name.
export const FIELD_SCROLL_MARGIN_CLASS_NAME =
  '[&_a]:scroll-mt-[calc(2.75rem+1px+var(--header-h,0px)+1.5rem)] [&_button]:scroll-mt-[calc(2.75rem+1px+var(--header-h,0px)+1.5rem)] [&_input]:scroll-mt-[calc(2.75rem+1px+var(--header-h,0px)+1.5rem)]'

export const Category = forwardRef<HTMLElement, CategoryProps>(function Category({ id, title, children }, ref) {
  return (
    <Section ref={ref} id={id} aria-labelledby={`${id}-heading`} className={`gap-4 ${SCROLL_MARGIN_CLASS_NAME}`}>
      <Heading id={`${id}-heading`} tabIndex={-1} className="focus:outline-none">
        {title}
      </Heading>
      <div className="flex flex-col gap-6">{children}</div>
    </Section>
  )
})
