import { DeploymentTableSkeleton } from '@qovery/shared/ui'

export const serviceDeploymentColumns = {
  date: { header: 'Date', size: 420, sample: 'Dec 12, 2026 at 10:42 AM' },
  status: { header: 'Status', size: 196, sample: 'Deployed' },
  duration: { header: 'Duration', size: 120, sample: '2 min 35 s' },
  version: { header: 'Version', size: 170, sample: 'a1b2c3d' },
  triggerBy: { header: 'Trigger by', size: 250, sample: 'Console user' },
}

export function ServiceDeploymentListSkeleton() {
  return <DeploymentTableSkeleton columns={Object.values(serviceDeploymentColumns)} />
}
