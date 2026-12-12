import { type ComponentProps, type PropsWithChildren } from 'react'
import { twMerge } from '@qovery/shared/util-js'
import { MeasuredSkeleton } from '../skeleton/skeleton-provider'
import { Table } from '../table-primitives/table-primitives'

export function DeploymentTable({ children }: PropsWithChildren) {
  return (
    <div className="flex grow flex-col justify-between">
      <Table.Root className="w-full min-w-[1080px] table-fixed overflow-x-scroll text-ssm">{children}</Table.Root>
    </div>
  )
}

export function DeploymentTableRow({ className, ...props }: ComponentProps<typeof Table.Row>) {
  return <Table.Row className={twMerge('h-[68px] divide-x divide-neutral', className)} {...props} />
}

interface DeploymentTableSampleProps {
  columns: readonly { header: string; size: number; sample: string }[]
}

export function DeploymentTableSkeleton({ columns }: DeploymentTableSampleProps) {
  return (
    <MeasuredSkeleton loading label="Loading deployments">
      <DeploymentTable>
        <Table.Header>
          <Table.Row className="divide-x divide-neutral">
            {columns.map(({ header, size }) => (
              <Table.ColumnHeaderCell key={header} style={{ width: size }}>
                {header}
              </Table.ColumnHeaderCell>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {Array.from({ length: 20 }, (_, row) => (
            <DeploymentTableRow key={row}>
              {columns.map(({ header, sample }) => (
                <Table.Cell key={header}>{sample}</Table.Cell>
              ))}
            </DeploymentTableRow>
          ))}
        </Table.Body>
      </DeploymentTable>
    </MeasuredSkeleton>
  )
}
