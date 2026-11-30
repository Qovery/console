import { type IconName, type IconStyle } from '@fortawesome/fontawesome-common-types'
import { Link, useRouterState } from '@tanstack/react-router'
import { cva } from 'class-variance-authority'
import {
  type ComponentProps,
  type ComponentPropsWithoutRef,
  type ElementRef,
  type KeyboardEvent,
  type PropsWithChildren,
  type ReactNode,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { twMerge } from '@qovery/shared/util-js'
import { Button } from '../button/button'
import { Icon } from '../icon/icon'

const sidebarItemVariants = cva(
  [
    'flex',
    'gap-2',
    'items-center',
    'py-2',
    'px-4',
    'text-sm',
    'font-medium',
    'cursor-pointer',
    'truncate',
    'border-r',
    'border-r-transparent',
  ],
  {
    variants: {
      active: {
        true: ['text-brand', 'bg-surface-brand-component', 'border-r-surface-brand-solid'],
        false: ['text-neutral-subtle', 'hover:bg-surface-neutral-subtle'],
      },
    },
    defaultVariants: {
      active: false,
    },
  }
)

const sidebarSubItemVariants = cva(
  [
    'flex',
    'items-center',
    'py-2',
    'px-4',
    'text-sm',
    'font-medium',
    'cursor-pointer',
    'truncate',
    'pl-[41.5px]',
    'border-r',
    'border-r-transparent',
  ],
  {
    variants: {
      active: {
        true: ['text-brand', 'bg-surface-brand-component', 'border-r-surface-brand-solid'],
        false: ['text-neutral-subtle', 'hover:bg-surface-neutral-subtle'],
      },
    },
    defaultVariants: {
      active: false,
    },
  }
)

interface SidebarContextValue {
  pathname: string
}

const SidebarContext = createContext<SidebarContextValue | undefined>(undefined)

const useSidebarContext = () => {
  const context = useContext(SidebarContext)
  if (!context) {
    throw new Error('Sidebar components must be used within Sidebar.Root')
  }
  return context
}

interface SidebarRootProps extends ComponentPropsWithoutRef<'div'>, PropsWithChildren {
  mobileLabel?: string
}

function SidebarMobileToggle({ label, controls, pathname }: { label: string; controls: string; pathname: string }) {
  const [expanded, setExpanded] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const trigger = triggerRef.current
    const document = trigger?.ownerDocument
    // Restore focus before collapsing the previously visible navigation.
    if (document?.getElementById(controls)?.contains(document.activeElement)) {
      trigger?.focus({ preventScroll: true })
    }
    setExpanded(false)
  }, [controls, pathname])

  return (
    <Button
      ref={triggerRef}
      type="button"
      variant="plain"
      color="neutral"
      className="peer h-11 w-full justify-between rounded-none px-4 transition-colors focus-visible:-outline-offset-2 active:scale-100 md:hidden [@media(pointer:coarse)]:after:inset-y-0"
      aria-controls={controls}
      aria-expanded={expanded}
      onClick={() => setExpanded((open) => !open)}
    >
      {label}
      <Icon iconName={expanded ? 'chevron-up' : 'chevron-down'} />
    </Button>
  )
}

const SidebarRoot = forwardRef<ElementRef<'div'>, SidebarRootProps>(function SidebarRoot(
  { children, className, mobileLabel, ...props },
  ref
) {
  const { location } = useRouterState()
  const { pathname } = location
  const contentId = useId()

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    const focusableElements = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
    ).filter((element) => element.tabIndex >= 0)
    if (focusableElements.length === 0) return

    const currentIndex = focusableElements.findIndex((el) => el === document.activeElement)

    let nextIndex: number
    if (event.key === 'ArrowDown') {
      if (currentIndex === -1 || currentIndex === focusableElements.length - 1) {
        nextIndex = 0
      } else {
        nextIndex = currentIndex + 1
      }
    } else {
      if (currentIndex === -1 || currentIndex === 0) {
        nextIndex = focusableElements.length - 1
      } else {
        nextIndex = currentIndex - 1
      }
    }

    event.preventDefault()
    const nextElement = focusableElements[nextIndex]
    if (nextElement) {
      nextElement.focus()
    }
  }, [])

  return (
    <SidebarContext.Provider value={{ pathname }}>
      <div
        ref={ref}
        className={twMerge('flex flex-col', className)}
        role={mobileLabel ? 'navigation' : undefined}
        aria-label={mobileLabel}
        onKeyDown={mobileLabel ? undefined : handleKeyDown}
        {...props}
      >
        {mobileLabel ? (
          <>
            <SidebarMobileToggle label={mobileLabel} controls={contentId} pathname={pathname} />
            <div
              id={contentId}
              className="hidden flex-col max-md:max-h-[50dvh] max-md:overflow-y-auto max-md:peer-aria-expanded:flex md:contents max-md:[&_:focus-visible]:-outline-offset-2 max-md:[&_a]:min-h-11 max-md:[&_button]:min-h-11"
              onKeyDown={handleKeyDown}
            >
              {children}
            </div>
          </>
        ) : (
          children
        )}
      </div>
    </SidebarContext.Provider>
  )
})

const SidebarBadge = ({ children }: PropsWithChildren) => (
  <span
    data-testid="sidebar-badge"
    className="ml-auto rounded bg-surface-brand-solid px-1 text-3xs uppercase text-neutralInvert"
  >
    {children}
  </span>
)

type RouterLinkProps = ComponentProps<typeof Link>

interface SidebarItemProps extends Omit<RouterLinkProps, 'ref' | 'children'>, PropsWithChildren {
  icon?: IconName
  iconStyle?: IconStyle
  active?: boolean
  badge?: string
}

const SidebarItem = forwardRef<ElementRef<'a'>, SidebarItemProps>(function SidebarItem(
  { to, iconStyle, icon, active, badge, children, className, ...props },
  forwardedRef
) {
  const { pathname } = useSidebarContext()
  const isActive = active ?? pathname === to

  return (
    <Link
      to={to}
      ref={forwardedRef}
      className={twMerge(sidebarItemVariants({ active: isActive }), className)}
      data-active={isActive}
      aria-current={isActive ? 'page' : undefined}
      {...props}
    >
      {icon && <Icon iconName={icon} iconStyle={iconStyle} />}
      {children}
      {badge && <SidebarBadge>{badge}</SidebarBadge>}
    </Link>
  )
})

interface SidebarSubItemProps extends Omit<RouterLinkProps, 'ref' | 'children'>, PropsWithChildren {
  active?: boolean
  badge?: string
}

const SidebarSubItem = forwardRef<ElementRef<'a'>, SidebarSubItemProps>(function SidebarSubItem(
  { to, active, badge, children, className, ...props },
  forwardedRef
) {
  const { pathname } = useSidebarContext()
  const isActive = active ?? pathname === to

  return (
    <Link
      to={to}
      ref={forwardedRef}
      className={twMerge(sidebarSubItemVariants({ active: isActive }), className)}
      data-active={isActive}
      aria-current={isActive ? 'page' : undefined}
      {...props}
    >
      {children}
      {badge && <SidebarBadge>{badge}</SidebarBadge>}
    </Link>
  )
})

interface SidebarGroupProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'>, PropsWithChildren {
  title: ReactNode
  icon?: IconName
  iconStyle?: IconStyle
  defaultOpen?: boolean
}

const SidebarGroup = forwardRef<ElementRef<'div'>, SidebarGroupProps>(function SidebarGroup(
  { title, iconStyle, icon, defaultOpen, children, className, ...props },
  ref
) {
  const { pathname } = useSidebarContext()
  const [open, setOpen] = useState(defaultOpen ?? false)
  const contentId = useId()

  const childLinks = Array.isArray(children) ? children : [children]
  const hasActiveChild = childLinks.some((child) => {
    if (child && typeof child === 'object' && 'props' in child) {
      return child.props?.active ?? child.props?.to === pathname
    }
    return false
  })

  useEffect(() => {
    if (hasActiveChild) {
      setOpen(true)
    }
  }, [hasActiveChild])

  return (
    <div ref={ref} className={twMerge('flex flex-col', className)} {...props}>
      <button
        type="button"
        data-testid="sidebar-group-trigger"
        aria-controls={contentId}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={twMerge(sidebarItemVariants())}
      >
        {icon && <Icon iconName={icon} iconStyle={iconStyle} />}
        {title}
        <Icon
          iconName="chevron-down"
          className={`ml-auto transition-transform duration-200 ease-out ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div data-testid="sidebar-group-content" id={contentId} className="w-full" hidden={!open}>
        {open && children}
      </div>
    </div>
  )
})

const Sidebar = Object.assign(
  {},
  {
    Root: SidebarRoot,
    Item: SidebarItem,
    Group: SidebarGroup,
    SubItem: SidebarSubItem,
  }
)

export { Sidebar, type SidebarItemProps, type SidebarSubItemProps }
