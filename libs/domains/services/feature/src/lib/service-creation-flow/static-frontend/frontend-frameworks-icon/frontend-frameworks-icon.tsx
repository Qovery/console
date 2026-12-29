import JavaScript from 'devicon/icons/javascript/javascript-original.svg'
import NextJS from 'devicon/icons/nextjs/nextjs-original.svg'
import ReactLogo from 'devicon/icons/react/react-original.svg'
import Vue from 'devicon/icons/vuejs/vuejs-original.svg'
import { twMerge } from '@qovery/shared/util-js'

const FRONTEND_LOGOS = [ReactLogo, NextJS, Vue, JavaScript]

export function FrontendFrameworksIcon({ className }: { className?: string }) {
  return (
    <span className={twMerge('grid h-8 w-8 grid-cols-2 gap-0.5', className)} aria-hidden>
      {FRONTEND_LOGOS.map((logo) => (
        <img key={logo} src={logo} alt="" className="h-[15px] w-[15px]" />
      ))}
    </span>
  )
}
