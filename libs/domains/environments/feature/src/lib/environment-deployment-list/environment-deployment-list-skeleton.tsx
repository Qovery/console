import { DeploymentTableSkeleton } from '@qovery/shared/ui'

export const environmentDeploymentColumns = {
  date: { header: 'Date', size: 420, sample: 'Dec 12, 2026 at 10:42 AM' },
  status: { header: 'Status', size: 196, sample: 'Deployed' },
  pipeline: { header: 'Pipeline', size: 180, sample: 'Production' },
  duration: { header: 'Duration', size: 140, sample: '2 min 35 s' },
  triggerBy: { header: 'Trigger by', size: 280, sample: 'Console user' },
}

export function EnvironmentDeploymentListSkeleton() {
  return <DeploymentTableSkeleton columns={Object.values(environmentDeploymentColumns)} />
}
