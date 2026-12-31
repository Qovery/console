import { twMerge } from '@qovery/shared/util-js'

const progressRing = 'M12 0A12 12 0 1 1 1.28 6.607l2.006 1.01A9.755 9.755 0 1 0 12 2.244V0Z'
const stop =
  'M16.088 7.5c.227 0 .412.185.412.412v8.175a.412.412 0 0 1-.412.413H7.913a.412.412 0 0 1-.413-.413V7.912c0-.227.185-.412.413-.412h8.175Z'
const cancel =
  'M17.183 8.721a.448.448 0 0 0 0-.633l-1.27-1.271a.448.448 0 0 0-.634 0l-.638.638-2.324 2.324a.448.448 0 0 1-.634 0L9.36 7.455l-.638-.638a.448.448 0 0 0-.634 0l-1.271 1.27a.448.448 0 0 0 0 .634l.638.639 2.324 2.323a.448.448 0 0 1 0 .634L7.455 14.64l-.638.639a.448.448 0 0 0 0 .633l1.27 1.271a.448.448 0 0 0 .635 0l.638-.638 2.323-2.324a.448.448 0 0 1 .634 0l2.324 2.324.638.638a.448.448 0 0 0 .634 0l1.27-1.27a.448.448 0 0 0 0-.634l-.638-.639-2.324-2.323a.448.448 0 0 1 0-.634l2.324-2.323.638-.639Z'
const remove =
  'M10.388 5.155h3.225c.324 0 .621.182.766.473l.193.382h2.57a.856.856 0 1 1 0 1.712H6.858a.855.855 0 1 1 0-1.712H9.43l.192-.382a.854.854 0 0 1 .767-.473Zm-3.53 3.422h10.285v8.557c0 .944-.769 1.711-1.714 1.711H8.572a1.714 1.714 0 0 1-1.715-1.711V8.577Zm2.972 2.968a.638.638 0 0 0 0 .907l1.26 1.257-1.26 1.256a.638.638 0 0 0 0 .907.643.643 0 0 0 .909 0l1.258-1.257 1.26 1.257a.641.641 0 1 0 .907-.907l-1.259-1.256 1.26-1.257a.639.639 0 0 0 0-.907.644.644 0 0 0-.909 0l-1.259 1.257-1.258-1.257a.641.641 0 0 0-.909 0Z'

const icons = {
  DeployingIcon: { ring: 'progress', color: 'text-neutral', path: 'M9 6.7 17.5 12 9 17.3Z' },
  BuildingIcon: {
    ring: 'progress',
    color: 'text-brand',
    path: 'm10.483 6.182-1.205.73 2.333 1.173V9.26L14.333 12l.584-.587.583.587-.583.587 1.166 1.175L19 10.825 17.833 9.65l-.583.588-.583-.588.583-.587-2.394-2.41a3.103 3.103 0 0 0-2.2-.917h-.57c-.565 0-1.119.154-1.603.445ZM5 15.914l2.333 2.35 5.705-6.46-1.621-1.632L5 15.914Z',
  },
  RestartingIcon: {
    ring: 'progress',
    color: 'text-brand',
    path: 'M6 11.172V6.207h1.655V8.36l.455-.455a5.792 5.792 0 0 1 8.193 0 5.792 5.792 0 0 1 0 8.192 5.792 5.792 0 0 1-8.193 0l1.172-1.171a4.138 4.138 0 1 0 0-5.852l-.445.444h2.128v1.655H6Z',
  },
  StoppingIcon: { ring: 'progress', color: 'text-brand', path: stop },
  CancelingIcon: { ring: 'progress', color: 'text-brand', path: cancel },
  DeletingIcon: { ring: 'progress', color: 'text-brand', path: remove },
  StoppedIcon: { ring: 'outline', color: 'text-neutral-subtle', path: stop },
  CanceledIcon: { ring: 'outline', color: 'text-neutral-disabled', path: cancel },
  DeletedIcon: { ring: 'outline', color: 'text-neutral-disabled', path: remove },
  SkipIcon: {
    ring: 'outline',
    color: 'text-neutral-disabled',
    path: 'M6 17.15a.44.44 0 0 0 .694.36l7.297-5.15a.44.44 0 0 0 0-.72L6.694 6.49A.44.44 0 0 0 6 6.85v10.3ZM16.44 6a.44.44 0 0 0-.44.44v11.12c0 .243.197.44.44.44h1.12a.44.44 0 0 0 .44-.44V6.44a.44.44 0 0 0-.44-.44h-1.12Z',
  },
  UnknownIcon: {
    ring: 'outline',
    color: 'text-neutral-disabled',
    path: 'M6.875 7.807c0-1.8 1.462-3.262 3.261-3.262h3.314a3.675 3.675 0 0 1 3.675 3.675 3.686 3.686 0 0 1-1.846 3.192l-1.881 1.077v1.84h-2.796V10.87l.705-.402 2.58-1.48a.88.88 0 0 0-.437-1.641h-3.313a.467.467 0 0 0-.466.465v.38H6.875v-.385Zm3.727 8.852h2.796v2.795h-2.796V16.66Z',
  },
  DeployedIcon: {
    ring: 'none',
    color: 'text-positive',
    path: 'M0 12C0 5.373 5.373 0 12 0s12 5.373 12 12-5.373 12-12 12S0 18.627 0 12Zm10.293 4.96 8.652-8.204-1.818-1.717-6.84 6.483-3.42-3.241-1.812 1.716 5.238 4.964Z',
  },
  RestartedIcon: {
    ring: 'none',
    color: 'text-positive',
    path: 'M0 12C0 5.373 5.373 0 12 0s12 5.373 12 12-5.373 12-12 12S0 18.627 0 12Zm6-.828V6.207h1.655V8.36l.455-.455a5.792 5.792 0 0 1 8.193 0 5.792 5.792 0 0 1 0 8.192 5.792 5.792 0 0 1-8.193 0l1.172-1.171a4.138 4.138 0 1 0 0-5.852l-.445.444h2.128v1.655H6Z',
  },
  ErrorIcon: {
    ring: 'none',
    color: 'text-negative',
    path: 'M12 .458C18.374.458 23.542 5.626 23.542 12S18.374 23.542 12 23.542.458 18.374.458 12 5.626.458 12 .458Zm.758 5.917h-1.516a.367.367 0 0 0-.367.367v6.766c0 .203.164.367.367.367h1.516a.367.367 0 0 0 .367-.367V6.742a.367.367 0 0 0-.367-.367Zm-1.883 9.367v1.516c0 .203.164.367.367.367h1.516a.367.367 0 0 0 .367-.367v-1.516a.367.367 0 0 0-.367-.367h-1.516a.367.367 0 0 0-.367.367Z',
  },
  BuildErrorIcon: {
    ring: 'none',
    color: 'text-negative',
    path: 'M12 .458C18.374.458 23.542 5.626 23.542 12S18.374 23.542 12 23.542.458 18.374.458 12 5.626.458 12 .458Zm-1.517 5.724-1.205.73 2.333 1.173V9.26L14.334 12l.583-.587.583.587-.583.587 1.167 1.174L19 10.826 17.834 9.65l-.584.587-.583-.587.583-.587-2.394-2.41a3.103 3.103 0 0 0-2.2-.917h-.57c-.565 0-1.119.154-1.603.445ZM5 15.914l2.333 2.35 5.705-6.46-1.621-1.632L5 15.914Z',
  },
  WarningIcon: {
    ring: 'none',
    color: 'text-warning',
    path: 'M0 12C0 5.373 5.373 0 12 0s12 5.373 12 12-5.373 12-12 12S0 18.627 0 12Zm12.758-5.625h-1.516a.367.367 0 0 0-.367.367v6.766c0 .203.164.367.367.367h1.516a.367.367 0 0 0 .367-.367V6.742a.367.367 0 0 0-.367-.367Zm-1.883 9.367v1.516c0 .203.164.367.367.367h1.516a.367.367 0 0 0 .367-.367v-1.516a.367.367 0 0 0-.367-.367h-1.516a.367.367 0 0 0-.367.367Z',
  },
} as const

interface DeploymentStatusIconProps {
  name: keyof typeof icons
  summary: boolean
  className: string
}

export function DeploymentStatusIcon({ name, summary, className }: DeploymentStatusIconProps) {
  const { color, path, ring } = icons[name]

  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={twMerge(color, className)}>
      {ring === 'progress' && !summary ? (
        <path
          d={progressRing}
          className="origin-center motion-safe:animate-spin motion-safe:[animation-duration:1.2s]"
        />
      ) : ring !== 'none' ? (
        <circle cx="12" cy="12" r="10.875" fill="none" stroke="currentColor" strokeWidth="2.25" />
      ) : null}
      <path fillRule="evenodd" d={path} />
    </svg>
  )
}
