import { type Meta, type StoryObj } from '@storybook/react-webpack5'
import { type ReactNode, useRef } from 'react'
import { scrollToElement } from '@qovery/shared/util-js'
import { Badge } from '../badge/badge'
import { Button } from '../button/button'
import { Heading } from '../heading/heading'
import { InputTextSmall } from '../inputs/input-text-small/input-text-small'
import { InputToggle } from '../inputs/input-toggle/input-toggle'
import { Section } from '../section/section'
import * as SettingsCatalog from './settings-catalog'

interface StoryCategory {
  id: string
  title: string
  topics: { title?: string; description?: string; rows: SettingsCatalog.RowProps[] }[]
}

const DOCS_URL = 'https://www.qovery.com/docs'

const DETAILS =
  'The load balancer drops requests from addresses outside these ranges before they reach the cluster.\n\nRanges are written in CIDR notation.'

const USE_CASE = 'Restrict access to your office or VPN ranges while the cluster is not public yet.'

const CATEGORIES: StoryCategory[] = [
  {
    id: 'networking',
    title: 'Networking',
    topics: [
      {
        title: 'Load balancer',
        description: 'How traffic reaches the cluster.',
        rows: [
          {
            label: 'Load balancer size',
            settingKey: 'load_balancer.size',
            description: 'Size of the load balancer in front of the cluster.',
            field: 'lb-s',
          },
          {
            label: 'Allowed source ranges',
            settingKey: 'load_balancer.allowed_source_ranges',
            description: 'Address ranges allowed to reach the load balancer.',
            details: DETAILS,
            useCase: USE_CASE,
            field: '10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 198.18.0.0/15, 203.0.113.0/24',
          },
        ],
      },
    ],
  },
  {
    id: 'security-and-access',
    title: 'Security and access',
    topics: [
      {
        title: 'Network isolation',
        description: 'Limit which workloads can talk to each other.',
        rows: [
          {
            label: 'Isolate namespaces',
            settingKey: 'network.isolation.namespaces.enabled',
            description: 'Block traffic between namespaces unless a policy allows it.',
            field: 'On',
            badge: (
              <Badge size="sm" variant="surface" color="neutral" className="font-medium">
                Not supported
              </Badge>
            ),
            fieldNote: 'This cluster kind cannot isolate namespaces.',
          },
        ],
      },
      {
        rows: [
          {
            label: 'Audit logs retention',
            settingKey: 'audit.logs.retention_in_days',
            description: 'Days the audit logs are kept.',
            field: '30 days',
          },
        ],
      },
    ],
  },
  {
    id: 'other',
    title: 'Other',
    topics: [
      {
        description: 'No description yet. Each one is listed by its key.',
        rows: [
          {
            label: 'registry.mirroring_mode',
            field: '{"mode":"service","regions":["eu-west-3","us-east-1"]}',
          },
        ],
      },
    ],
  },
]

function Page() {
  const headerRef = useRef<HTMLDivElement>(null)
  const { currentId, setCurrentId } = SettingsCatalog.useSettingsScrollSpy({
    ids: CATEGORIES.map(({ id }) => id),
    headerRef,
  })

  return (
    <Section className="gap-8">
      <Heading className="sr-only">Advanced settings</Heading>
      <SettingsCatalog.Header ref={headerRef}>
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          currentId={currentId}
          items={CATEGORIES.map(({ id, title, topics }) => ({
            id,
            label: title,
            count: topics.reduce((count, topic) => count + topic.rows.length, 0),
          }))}
          onItemClick={(id, event) => {
            event.preventDefault()
            setCurrentId(id)
            scrollToElement(document.getElementById(id), 'start')
          }}
        />
      </SettingsCatalog.Header>
      {CATEGORIES.map(({ id, title, topics }) => (
        <SettingsCatalog.Category key={id} id={id} title={title}>
          {topics.map((topic, index) => (
            <SettingsCatalog.Topic key={index} title={topic.title} description={topic.description}>
              {topic.rows.map((row) => (
                <SettingsCatalog.Row key={row.label} {...row} docsUrl={DOCS_URL} />
              ))}
            </SettingsCatalog.Topic>
          ))}
        </SettingsCatalog.Category>
      ))}
    </Section>
  )
}

const meta: Meta = {
  title: 'Settings catalog',
  decorators: [
    (Story) => (
      <div className="h-[600px] overflow-y-auto overflow-x-hidden bg-background">
        <div className="sticky top-0 z-header h-[calc(2.75rem+1px)] border-b border-neutral bg-background-secondary" />
        <div className="px-4 py-8 md:p-8">
          <Story />
        </div>
      </div>
    ),
  ],
}

export default meta

type Story = StoryObj

function dark(story: Story): Story {
  return { ...story, globals: { ...story.globals, theme: 'dark' } }
}

export const Primary: Story = {
  render: () => <Page />,
}

export const PrimaryDark = dark(Primary)

export const HeaderAndNav: Story = {
  render: () => (
    <SettingsCatalog.Header>
      <SettingsCatalog.Nav
        ariaLabel="Setting categories"
        currentId="security-and-access"
        items={CATEGORIES.map(({ id, title }, index) => ({ id, label: title, count: index + 2 }))}
      />
    </SettingsCatalog.Header>
  ),
}

export const HeaderAndNavDark = dark(HeaderAndNav)

export const CategoryAndTopics: Story = {
  render: () => {
    const [, security] = CATEGORIES
    return (
      <Section>
        <Heading className="sr-only">Advanced settings</Heading>
        <SettingsCatalog.Category id={security.id} title={security.title}>
          {security.topics.map((topic, index) => (
            <SettingsCatalog.Topic key={index} title={topic.title} description={topic.description}>
              {topic.rows.map((row) => (
                <SettingsCatalog.Row key={row.label} {...row} />
              ))}
            </SettingsCatalog.Topic>
          ))}
        </SettingsCatalog.Category>
      </Section>
    )
  },
}

export const CategoryAndTopicsDark = dark(CategoryAndTopics)

const UNSAVED_BADGE = (
  <Badge size="sm" variant="surface" color="yellow" className="font-medium">
    Unsaved
  </Badge>
)

const CUSTOMIZED_BADGE = (
  <Badge size="sm" variant="surface" color="sky" className="font-medium">
    Customized
  </Badge>
)

const TOGGLE_ROW: SettingsCatalog.RowProps = {
  label: 'Policy event logs',
  settingKey: 'aws.eks.vpc_cni.enable_policy_event_logs',
  description: 'Log the network policy decisions of the VPC CNI.',
  details: 'Each allowed or denied connection is written to the node logs.\n\nLogs grow quickly on busy clusters.',
  useCase: 'Turn it on while you debug a network policy that blocks traffic.',
  docsUrl: DOCS_URL,
  field: null,
}

function ToggleField({ label, on }: { label: string; on: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <InputToggle small value={on} ariaLabel={label} />
      <span className="text-sm text-neutral" aria-hidden="true">
        {on ? 'On' : 'Off'}
      </span>
    </div>
  )
}

function FieldLine({ text, action }: { text: string; action?: string }) {
  return (
    <>
      <span>{text}</span>
      {action && (
        <Button type="button" variant="plain" color="brand" size="xs" className="px-0">
          {action}
        </Button>
      )}
    </>
  )
}

function RowList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-neutral rounded-lg border border-neutral bg-surface-neutral">{children}</ul>
}

function rowStory(row: SettingsCatalog.RowProps): Story {
  return {
    render: () => (
      <RowList>
        <SettingsCatalog.Row {...row} />
      </RowList>
    ),
  }
}

export const RowNormal = rowStory({
  ...TOGGLE_ROW,
  field: <ToggleField label={TOGGLE_ROW.label} on={false} />,
})

export const RowNormalDark = dark(RowNormal)

export const RowUnsaved = rowStory({
  ...TOGGLE_ROW,
  badge: UNSAVED_BADGE,
  field: <ToggleField label={TOGGLE_ROW.label} on />,
  fieldNote: <FieldLine text="Was: Off" action="Undo" />,
})

export const RowUnsavedDark = dark(RowUnsaved)

export const RowCustomized = rowStory({
  ...TOGGLE_ROW,
  badge: CUSTOMIZED_BADGE,
  field: <ToggleField label={TOGGLE_ROW.label} on />,
  fieldNote: <FieldLine text="Default: Off" action="Reset" />,
})

export const RowCustomizedDark = dark(RowCustomized)

export const RowCustomizedAndUnsaved = rowStory({
  ...TOGGLE_ROW,
  badge: UNSAVED_BADGE,
  field: <ToggleField label={TOGGLE_ROW.label} on={false} />,
  fieldNote: <FieldLine text="Was: On" action="Undo" />,
})

export const RowCustomizedAndUnsavedDark = dark(RowCustomizedAndUnsaved)

export const RowDefaultForNewClusters = rowStory({
  ...TOGGLE_ROW,
  field: <ToggleField label={TOGGLE_ROW.label} on={false} />,
  fieldNote: <FieldLine text="Default for new clusters: On" />,
})

export const RowDefaultForNewClustersDark = dark(RowDefaultForNewClusters)

export const RowUnknownToggleValue = rowStory({
  ...TOGGLE_ROW,
  field: (
    <div className="flex items-center gap-2">
      <InputToggle small value={false} ariaLabel={TOGGLE_ROW.label} ariaDescribedBy="unknown-value" />
      <span id="unknown-value" className="text-sm text-neutral">
        enabled
      </span>
    </div>
  ),
})

export const RowUnknownToggleValueDark = dark(RowUnknownToggleValue)

export const RowReadOnly = rowStory({
  ...TOGGLE_ROW,
  field: 'Off',
  fieldNote: 'Managed by Qovery on this cluster.',
})

export const RowReadOnlyDark = dark(RowReadOnly)

export const RowLongKey = rowStory({
  label: 'Allowed source ranges',
  settingKey: 'load_balancer.allowed_source_ranges.with_a_very_long_key_that_has_to_wrap_somewhere_in_the_column',
  description: 'Address ranges allowed to reach the load balancer.',
  docsUrl: DOCS_URL,
  field: '10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 198.18.0.0/15, 203.0.113.0/24, 2001:db8::/32',
})

export const RowLongKeyDark = dark(RowLongKey)

export const RowDetailsOpen: Story = {
  ...rowStory({
    label: 'Allowed source ranges',
    settingKey: 'load_balancer.allowed_source_ranges',
    description: 'Address ranges allowed to reach the load balancer.',
    details: DETAILS,
    useCase: USE_CASE,
    docsUrl: DOCS_URL,
    field: '10.0.0.0/8, 172.16.0.0/12',
  }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Details' }))
  },
}

export const RowDetailsOpenDark = dark(RowDetailsOpen)

export const RowLinkOnly = rowStory({
  label: 'Load balancer size',
  settingKey: 'load_balancer.size',
  description: 'Size of the load balancer in front of the cluster.',
  docsUrl: DOCS_URL,
  field: 'lb-s',
})

export const RowLinkOnlyDark = dark(RowLinkOnly)

export const RowErrorUnderField = rowStory({
  label: 'Request timeout',
  settingKey: 'nginx.controller.proxy_read_timeout',
  description: 'Seconds the ingress waits for the service to answer.',
  docsUrl: DOCS_URL,
  badge: UNSAVED_BADGE,
  field: (
    <InputTextSmall
      name="timeout"
      label="Request timeout"
      value="60s"
      onChange={() => undefined}
      errorMessagePosition="none"
      error="Enter a number"
    />
  ),
  fieldNote: (
    <>
      <p className="w-full text-xs text-negative">Enter a number</p>
      <FieldLine text="Was: 60" action="Undo" />
    </>
  ),
})

export const RowErrorUnderFieldDark = dark(RowErrorUnderField)

export const RowNarrowWidth: Story = {
  ...RowUnsaved,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}

export const RowNarrowWidthDark = dark(RowNarrowWidth)

export const Loading: Story = {
  render: () => <SettingsCatalog.Skeleton />,
}

export const LoadingDark = dark(Loading)
