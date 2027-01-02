import { type Meta, type StoryObj } from '@storybook/react-webpack5'
import { type ReactNode, useEffect, useRef, useState } from 'react'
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

export const HeaderAndNarrowingNav: Story = {
  render: () => (
    <SettingsCatalog.Header>
      <SettingsCatalog.Nav
        ariaLabel="Setting categories"
        currentId="all"
        itemAriaCurrent="true"
        items={[
          { id: 'all', label: 'All', count: 3 },
          ...CATEGORIES.slice(0, 2).map(({ id, title }, index) => ({ id, label: title, count: index + 1 })),
        ]}
      />
    </SettingsCatalog.Header>
  ),
}

export const HeaderAndNarrowingNavDark = dark(HeaderAndNarrowingNav)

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

const STATIC_IP_ROW: SettingsCatalog.RowProps = {
  id: 'setting-aws.vpc.enable_static_ip',
  label: 'Static IP',
  settingKey: 'aws.vpc.enable_static_ip',
  description: 'Send the cluster traffic out through fixed addresses.',
  docsUrl: DOCS_URL,
  badge: UNSAVED_BADGE,
  field: <ToggleField label="Static IP" on />,
  fieldNote: <FieldLine text="Was: Off" action="Undo" />,
}

const CUSTOM_VPC_ID = 'setting-network.vpc.custom'

const NEEDS_NOTE: SettingsCatalog.RowNote = {
  id: 'note-needs',
  tone: 'warning',
  text: (
    <>
      Needs <strong className="font-medium">Custom VPC</strong> turned on. The save is refused until it is.
    </>
  ),
  action: { label: 'Go to setting', onClick: () => undefined },
}

const CONFLICT_NOTE: SettingsCatalog.RowNote = {
  id: 'note-conflict',
  tone: 'warning',
  text: (
    <>
      Use one of the two: remove <strong className="font-medium">Existing VPC subnets</strong> first.
    </>
  ),
  action: { label: 'Go to setting', onClick: () => undefined },
}

const TERRAFORM_NOTE: SettingsCatalog.RowNote = {
  id: 'note-terraform',
  tone: 'warning',
  text: 'Last set with Terraform. Update your code too, or the next terraform apply reverts this change.',
}

const DOWNTIME_NOTE: SettingsCatalog.RowNote = {
  id: 'note-downtime',
  tone: 'warning',
  text: 'The nodes are replaced: services are unavailable for a few minutes.',
}

const REDEPLOY_NOTE: SettingsCatalog.RowNote = {
  id: 'note-redeploy',
  tone: 'info',
  text: 'Services use this value after their next deployment.',
}

const UNSUPPORTED_NOTE: SettingsCatalog.RowNote = {
  id: 'note-unsupported',
  tone: 'info',
  text: 'Clusters on Karpenter place their nodes themselves.',
}

function notesStory(notes: SettingsCatalog.RowNote[], row: Partial<SettingsCatalog.RowProps> = {}): Story {
  return rowStory({ ...STATIC_IP_ROW, ...row, notes: <SettingsCatalog.RowNotes notes={notes} /> })
}

export const RowNotesNone = notesStory([], { badge: undefined, fieldNote: undefined })

export const RowNotesNoneDark = dark(RowNotesNone)

export const RowNotesOneOfEachTone = notesStory([REDEPLOY_NOTE, TERRAFORM_NOTE])

export const RowNotesOneOfEachToneDark = dark(RowNotesOneOfEachTone)

// q-core's own texts (cluster advanced settings definitions), to show real API lengths
const DOWNTIME_API_TEXT =
  'Changing this setting may require Service and cloud Load Balancer re-creation before new IPs are effectively used. Plan a maintenance window: this operation can cause downtime, typically from tens of seconds to a few minutes (commonly around 1-3 minutes, sometimes longer depending on cloud LB provisioning and health checks).'

const CLOUD_COST_API_TEXT =
  'Enabling this setting creates 3 additional Elastic IPs in your AWS account. Each EIP incurs standard AWS charges. This setting only takes effect when the cluster uses NAT Gateways. Before enabling, verify that your AWS account has sufficient EIP quota (default is 5 per region). You can check and request an increase in the AWS Service Quotas console.'

export const RowNotesEachKind: Story = {
  render: () => (
    <RowList>
      <SettingsCatalog.Row
        {...STATIC_IP_ROW}
        notes={
          <SettingsCatalog.RowNotes
            max={Infinity}
            notes={[
              NEEDS_NOTE,
              CONFLICT_NOTE,
              TERRAFORM_NOTE,
              { id: 'note-each-downtime', tone: 'warning', text: DOWNTIME_API_TEXT },
              { id: 'note-each-cost', tone: 'warning', text: CLOUD_COST_API_TEXT },
              { id: 'note-each-pending', tone: 'warning', text: 'Instances that cannot be placed stay pending.' },
              REDEPLOY_NOTE,
              UNSUPPORTED_NOTE,
              { id: 'note-each-unknown', tone: 'info', text: 'The node pool labels change on the next deployment.' },
            ]}
          />
        }
      />
    </RowList>
  ),
}

export const RowNotesEachKindDark = dark(RowNotesEachKind)

export const RowNotesWithAction = notesStory([NEEDS_NOTE])

export const RowNotesWithActionDark = dark(RowNotesWithAction)

export const RowNotesOverflow = notesStory([
  REDEPLOY_NOTE,
  NEEDS_NOTE,
  UNSUPPORTED_NOTE,
  CONFLICT_NOTE,
  TERRAFORM_NOTE,
  DOWNTIME_NOTE,
])

export const RowNotesOverflowDark = dark(RowNotesOverflow)

export const RowNotesOverflowOpen: Story = {
  ...RowNotesOverflow,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Show 3 more notes' }))
  },
}

export const RowNotesOverflowOpenDark = dark(RowNotesOverflowOpen)

export const RowNotesNarrowWidth: Story = {
  ...notesStory([NEEDS_NOTE, TERRAFORM_NOTE, REDEPLOY_NOTE]),
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}

export const RowNotesNarrowWidthDark = dark(RowNotesNarrowWidth)

function HighlightedRows() {
  const [highlighted, setHighlighted] = useState<string | undefined>(CUSTOM_VPC_ID)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    timerRef.current = setTimeout(() => setHighlighted(undefined), 2000)
    return () => clearTimeout(timerRef.current)
  }, [])

  const goTo = (id: string) => {
    scrollToElement(document.getElementById(id), 'center')
    setHighlighted(id)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setHighlighted(undefined), 2000)
  }

  return (
    <RowList>
      <SettingsCatalog.Row
        id={CUSTOM_VPC_ID}
        label="Custom VPC"
        settingKey="network.vpc.custom"
        description="Run the cluster in a VPC you manage."
        field={<ToggleField label="Custom VPC" on={false} />}
        highlighted={highlighted === CUSTOM_VPC_ID}
      />
      <SettingsCatalog.Row
        {...STATIC_IP_ROW}
        highlighted={highlighted === STATIC_IP_ROW.id}
        notes={
          <SettingsCatalog.RowNotes
            notes={[{ ...NEEDS_NOTE, action: { label: 'Go to setting', onClick: () => goTo(CUSTOM_VPC_ID) } }]}
          />
        }
      />
    </RowList>
  )
}

export const RowHighlighted: Story = {
  render: () => <HighlightedRows />,
}

export const RowHighlightedDark = dark(RowHighlighted)

export const Loading: Story = {
  render: () => <SettingsCatalog.Skeleton />,
}

export const LoadingDark = dark(Loading)

const POPULAR_SETTINGS: SettingsCatalog.PopularSetting[] = [
  { key: 'nginx.controller.proxy_read_timeout', label: 'Request timeout' },
  { key: 'load_balancer.size', label: 'Load balancer size' },
  { key: 'load_balancer.allowed_source_ranges', label: 'Allowed source ranges' },
  { key: 'audit.logs.retention_in_days', label: 'Audit logs retention' },
  {
    key: 'network.isolation.namespaces.enabled.with_a_very_long_key_that_does_not_fit',
    label: 'Isolate namespaces from each other unless a network policy allows the traffic',
  },
]

const COMMON_NEEDS: SettingsCatalog.CommonNeed[] = [
  { text: 'My requests time out (504)', search: '504' },
  { text: 'Uploads are refused (413)', search: '413' },
  { text: 'Only my office can reach the cluster', search: 'allowed source ranges' },
]

function SearchStory({
  initialValue = '',
  commonNeeds = COMMON_NEEDS,
}: {
  initialValue?: string
  commonNeeds?: SettingsCatalog.CommonNeed[]
}) {
  const [value, setValue] = useState(initialValue)
  const [picked, setPicked] = useState<string>()
  return (
    <div className="flex flex-col gap-4">
      <SettingsCatalog.Header>
        <div className="flex items-center gap-2 pb-2">
          <SettingsCatalog.Search
            className="flex-1"
            value={value}
            onValueChange={setValue}
            popularSettings={POPULAR_SETTINGS}
            commonNeeds={commonNeeds}
            onPopularSettingPick={setPicked}
          />
          <Button type="button" variant="outline" color="neutral" size="md" className="shrink-0">
            Customized
          </Button>
        </div>
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          currentId="all"
          items={[
            { id: 'all', label: 'All', count: 3 },
            { id: 'networking', label: 'Networking', count: 2 },
            { id: 'security-and-access', label: 'Security and access', count: 0, disabled: true },
            { id: 'other', label: 'Other', count: 1 },
          ]}
          onItemClick={(_id, event) => event.preventDefault()}
        />
      </SettingsCatalog.Header>
      <p className="text-sm text-neutral-subtle">{picked ? `Picked: ${picked}` : `Query: "${value}"`}</p>
    </div>
  )
}

export const Search: Story = {
  render: () => <SearchStory />,
}

export const SearchDark = dark(Search)

export const SearchSuggestionsOpen: Story = {
  render: () => <SearchStory />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Search settings' }))
    await userEvent.keyboard('{ArrowDown}')
  },
}

export const SearchSuggestionsOpenDark = dark(SearchSuggestionsOpen)

export const SearchSuggestionsOnFocus: Story = {
  render: () => <SearchStory />,
  play: async ({ userEvent }) => {
    await userEvent.keyboard('/')
  },
}

export const SearchSuggestionsOnFocusDark = dark(SearchSuggestionsOnFocus)

export const SearchWithoutCommonNeeds: Story = {
  render: () => <SearchStory commonNeeds={[]} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Search settings' }))
  },
}

export const SearchWithoutCommonNeedsDark = dark(SearchWithoutCommonNeeds)

export const SearchWithQuery: Story = {
  render: () => <SearchStory initialValue="idle timeout" />,
}

export const SearchWithQueryDark = dark(SearchWithQuery)

export const SearchNarrowWidth: Story = {
  ...Search,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}

export const SearchNarrowWidthDark = dark(SearchNarrowWidth)

const SIMILAR_POPULAR_SETTINGS: SettingsCatalog.PopularSetting[] = [
  { key: 'nginx.controller.proxy_read_timeout_seconds', label: 'Request timeout' },
  { key: 'load_balancer.aws.idle_connection_timeout_seconds', label: 'Idle connection timeout' },
  { key: 'load_balancer.aws.idle_connection_draining_seconds', label: 'Idle connection draining' },
]

export const SearchSuggestionsNarrowWidth: Story = {
  render: () => (
    <div className="w-[520px]">
      <SettingsCatalog.Search value="" onValueChange={() => undefined} popularSettings={SIMILAR_POPULAR_SETTINGS} />
    </div>
  ),
  play: async ({ userEvent }) => {
    await userEvent.keyboard('/')
  },
}

export const SearchSuggestionsNarrowWidthDark = dark(SearchSuggestionsNarrowWidth)

export const SearchSummary: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <SettingsCatalog.SearchSummary count={4} onClear={() => undefined} />
      <SettingsCatalog.SearchSummary count={1} onClear={() => undefined} />
      <SettingsCatalog.SearchSummary count={3} closest onClear={() => undefined} />
      <SettingsCatalog.SearchSummary count={1} closest onClear={() => undefined} />
    </div>
  ),
}

export const SearchSummaryDark = dark(SearchSummary)

const CLUSTER_DOCS_URL = 'https://www.qovery.com/docs/configuration/cluster-advanced-settings'

export const NoResults: Story = {
  render: () => <SettingsCatalog.NoResults docsUrl={CLUSTER_DOCS_URL} />,
}

export const NoResultsDark = dark(NoResults)

export const NoResultsWithFilter: Story = {
  render: () => <SettingsCatalog.NoResults docsUrl={CLUSTER_DOCS_URL} onTurnOffFilter={() => undefined} />,
}

export const NoResultsWithFilterDark = dark(NoResultsWithFilter)

export const HeaderAndNavDisabledTab: Story = {
  render: () => (
    <SettingsCatalog.Header>
      <SettingsCatalog.Nav
        ariaLabel="Setting categories"
        currentId="all"
        items={[
          { id: 'all', label: 'All', count: 2 },
          { id: 'networking', label: 'Networking', count: 2 },
          { id: 'security-and-access', label: 'Security and access', count: 0, disabled: true },
          { id: 'other', label: 'Other', count: 0, disabled: true },
        ]}
        onItemClick={(_id, event) => event.preventDefault()}
      />
    </SettingsCatalog.Header>
  ),
}

export const HeaderAndNavDisabledTabDark = dark(HeaderAndNavDisabledTab)

export const RowSearchHighlight = rowStory({
  ...TOGGLE_ROW,
  highlight: ['policy', 'logs'],
  detailsOpen: true,
  field: <ToggleField label={TOGGLE_ROW.label} on={false} />,
})

export const RowSearchHighlightDark = dark(RowSearchHighlight)

function FlashStory() {
  const [flash, setFlash] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="outline"
        color="neutral"
        size="md"
        className="self-start"
        onClick={() => {
          setFlash(false)
          requestAnimationFrame(() => setFlash(true))
        }}
      >
        Flash the first row
      </Button>
      <RowList>
        <SettingsCatalog.Row {...TOGGLE_ROW} flash={flash} field={<ToggleField label={TOGGLE_ROW.label} on />} />
        <SettingsCatalog.Row
          label="Load balancer size"
          settingKey="load_balancer.size"
          description="Size of the load balancer in front of the cluster."
          field="lb-s"
        />
      </RowList>
    </div>
  )
}

export const RowFlash: Story = {
  render: () => <FlashStory />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Flash the first row' }))
  },
}

export const RowFlashDark = dark(RowFlash)
