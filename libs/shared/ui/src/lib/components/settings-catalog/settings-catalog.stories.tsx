import { type Meta, type StoryObj } from '@storybook/react-webpack5'
import { useRef } from 'react'
import { scrollToElement } from '@qovery/shared/util-js'
import { Badge } from '../badge/badge'
import { Heading } from '../heading/heading'
import { Section } from '../section/section'
import * as SettingsCatalog from './settings-catalog'

interface StoryCategory {
  id: string
  title: string
  topics: { title?: string; description?: string; rows: SettingsCatalog.RowProps[] }[]
}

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
            value: 'lb-s',
          },
          {
            label: 'Allowed source ranges',
            settingKey: 'load_balancer.allowed_source_ranges',
            description: 'Address ranges allowed to reach the load balancer.',
            value: '10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 198.18.0.0/15, 203.0.113.0/24',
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
            value: 'On',
            badge: (
              <Badge size="sm" variant="surface" color="neutral" className="font-medium">
                Not supported
              </Badge>
            ),
            note: 'This cluster kind cannot isolate namespaces.',
          },
        ],
      },
      {
        rows: [
          {
            label: 'Audit logs retention',
            settingKey: 'audit.logs.retention_in_days',
            description: 'Days the audit logs are kept.',
            value: '30 days',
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
            value: '{"mode":"service","regions":["eu-west-3","us-east-1"]}',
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
                <SettingsCatalog.Row key={row.label} {...row} docsUrl="https://www.qovery.com/docs" />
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

export const Primary: Story = {
  render: () => <Page />,
}

export const PrimaryDark: Story = {
  ...Primary,
  globals: { theme: 'dark' },
}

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

export const HeaderAndNavDark: Story = {
  ...HeaderAndNav,
  globals: { theme: 'dark' },
}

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

export const CategoryAndTopicsDark: Story = {
  ...CategoryAndTopics,
  globals: { theme: 'dark' },
}

export const Rows: Story = {
  render: () => (
    <ul className="divide-y divide-neutral rounded-lg border border-neutral bg-surface-neutral">
      <SettingsCatalog.Row
        label="Load balancer size"
        settingKey="load_balancer.size"
        description="Size of the load balancer in front of the cluster."
        value="lb-s"
        docsUrl="https://www.qovery.com/docs"
      />
      <SettingsCatalog.Row
        label="Allowed source ranges"
        settingKey="load_balancer.allowed_source_ranges.with_a_very_long_key_that_has_to_wrap_somewhere"
        description="Address ranges allowed to reach the load balancer."
        value="10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 198.18.0.0/15, 203.0.113.0/24, 2001:db8::/32"
      />
      <SettingsCatalog.Row
        label="Isolate namespaces"
        settingKey="network.isolation.namespaces.enabled"
        description="Block traffic between namespaces unless a policy allows it."
        value="On"
        badge={
          <Badge size="sm" variant="surface" color="neutral" className="font-medium">
            Not supported
          </Badge>
        }
        note="This cluster kind cannot isolate namespaces."
      />
      <SettingsCatalog.Row label="registry.mirroring_mode" value='{"mode":"service","regions":["eu-west-3"]}' />
    </ul>
  ),
}

export const RowsDark: Story = {
  ...Rows,
  globals: { theme: 'dark' },
}

export const Loading: Story = {
  render: () => <SettingsCatalog.Skeleton />,
}

export const LoadingDark: Story = {
  ...Loading,
  globals: { theme: 'dark' },
}
