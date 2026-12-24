import { type AllowedTrafficSourceRemovedResponse, type AllowedTrafficSourceResponse } from 'qovery-typescript-axios'
import {
  getAllowedTrafficSourceName,
  getAllowedTrafficSourceRefusal,
  getAllowedTrafficSourceStateCopy,
  getAllowedTrafficSourceSupportingText,
  getKeptListsLine,
  getProjectCandidateDescription,
  getRemoveAllowedTrafficSourceLabel,
  getRemovedSourcesDescription,
} from './allowed-traffic-sources-copy'

const FOLLOWS_STATUS = "Follows this environment's isolation status, above."

const environmentSource = (overrides: Partial<AllowedTrafficSourceResponse> = {}): AllowedTrafficSourceResponse => ({
  kind: 'ENVIRONMENT',
  id: 'env-2',
  name: 'api',
  visible: true,
  project_id: 'proj-2',
  project_name: 'payments',
  cluster_id: 'cluster-2',
  cluster_name: 'europe',
  environment_count_on_cluster: null,
  state: 'APPLIED',
  reason: null,
  ...overrides,
})

const projectSource = (overrides: Partial<AllowedTrafficSourceResponse> = {}) =>
  environmentSource({
    kind: 'PROJECT',
    id: 'proj-2',
    name: 'payments',
    project_id: null,
    project_name: null,
    cluster_id: null,
    cluster_name: null,
    environment_count_on_cluster: 2,
    ...overrides,
  })

const hidden = (source: AllowedTrafficSourceResponse) =>
  ({
    ...source,
    name: null,
    visible: false,
    project_id: null,
    project_name: null,
    cluster_id: null,
    cluster_name: null,
    environment_count_on_cluster: null,
  }) as AllowedTrafficSourceResponse

describe('getAllowedTrafficSourceStateCopy', () => {
  it.each<[string, Partial<AllowedTrafficSourceResponse>, ReturnType<typeof getAllowedTrafficSourceStateCopy>]>([
    ['APPLIED/null', { state: 'APPLIED', reason: null }, { badgeLabel: 'Applied', badgeColor: 'green' }],
    [
      'PENDING_REDEPLOY/CHANGED_SINCE_LAST_DEPLOY',
      { state: 'PENDING_REDEPLOY', reason: 'CHANGED_SINCE_LAST_DEPLOY' },
      {
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        sentence: 'Added or changed since the last deploy or restart. Applies at the next one.',
      },
    ],
    [
      'PENDING_REDEPLOY/ENVIRONMENT_STATUS',
      { state: 'PENDING_REDEPLOY', reason: 'ENVIRONMENT_STATUS' },
      { badgeLabel: 'Redeploy needed', badgeColor: 'yellow', sentence: FOLLOWS_STATUS },
    ],
    [
      'NOT_APPLIED/ENVIRONMENT_STATUS',
      { state: 'NOT_APPLIED', reason: 'ENVIRONMENT_STATUS' },
      { badgeLabel: 'Not applied', badgeColor: 'neutral', sentence: FOLLOWS_STATUS },
    ],
    [
      'UNKNOWN/ENVIRONMENT_STATUS',
      { state: 'UNKNOWN', reason: 'ENVIRONMENT_STATUS' },
      { badgeLabel: 'Unknown', badgeColor: 'neutral', sentence: FOLLOWS_STATUS },
    ],
    [
      'NOT_APPLIED/NOT_ON_CLUSTER for an environment',
      { state: 'NOT_APPLIED', reason: 'NOT_ON_CLUSTER' },
      {
        badgeLabel: 'Not applied',
        badgeColor: 'yellow',
        sentence: 'This environment runs on cluster europe, so it allows nothing here. Remove it.',
      },
    ],
  ])('gives %s its badge and sentence', (_, overrides, expected) => {
    expect(getAllowedTrafficSourceStateCopy(environmentSource(overrides))).toEqual(expected)
  })

  it('says a project with no environment on this cluster allows nothing yet', () => {
    expect(
      getAllowedTrafficSourceStateCopy(
        projectSource({ environment_count_on_cluster: 0, state: 'NOT_APPLIED', reason: 'NOT_ON_CLUSTER' })
      )
    ).toEqual({
      badgeLabel: 'Not applied',
      badgeColor: 'neutral',
      sentence:
        "This project has no environment on this cluster yet, so it allows nothing. One added later gets in at this environment's next deploy or restart.",
    })
  })

  it("never names the cluster of an entry the caller can't view", () => {
    expect(
      getAllowedTrafficSourceStateCopy(hidden(environmentSource({ state: 'NOT_APPLIED', reason: 'NOT_ON_CLUSTER' })))
    ).toEqual({
      badgeLabel: 'Not applied',
      badgeColor: 'neutral',
      sentence: "It isn't on this cluster, so it allows nothing.",
    })
  })

  it.each<Partial<AllowedTrafficSourceResponse>>([
    { state: 'SOMETHING_NEW' as AllowedTrafficSourceResponse['state'], reason: null },
    { state: 'APPLIED', reason: 'SOMETHING_NEW' as AllowedTrafficSourceResponse['reason'] },
  ])('reads an unknown state or reason as Unknown, without a sentence (%o)', (overrides) => {
    expect(getAllowedTrafficSourceStateCopy(environmentSource(overrides))).toEqual({
      badgeLabel: 'Unknown',
      badgeColor: 'neutral',
    })
  })

  it("keeps the state's badge for a pair the API doesn't document", () => {
    expect(
      getAllowedTrafficSourceStateCopy(environmentSource({ state: 'PENDING_REDEPLOY', reason: 'NOT_ON_CLUSTER' }))
    ).toEqual({ badgeLabel: 'Redeploy needed', badgeColor: 'yellow' })
  })
})

describe('names and supporting text', () => {
  it("names an entry the caller can't view by its kind, never by its id", () => {
    expect(getAllowedTrafficSourceName(hidden(environmentSource()))).toBe("Environment you can't view")
    expect(getAllowedTrafficSourceName(hidden(projectSource()))).toBe("Project you can't view")
    expect(getRemoveAllowedTrafficSourceLabel(hidden(projectSource()))).toBe("Remove this project you can't view")
    expect(getAllowedTrafficSourceSupportingText(hidden(projectSource()), {})).toBe('Kept when you save.')
  })

  it('says where an environment lives and how many environments a project brings', () => {
    expect(getAllowedTrafficSourceSupportingText(environmentSource(), {})).toBe('Environment in payments')
    expect(getAllowedTrafficSourceSupportingText(projectSource(), {})).toBe('Project, 2 environments on this cluster')
    expect(getAllowedTrafficSourceSupportingText(projectSource({ environment_count_on_cluster: 1 }), {})).toBe(
      'Project, 1 environment on this cluster'
    )
    expect(getAllowedTrafficSourceSupportingText(projectSource({ environment_count_on_cluster: 0 }), {})).toBe(
      'Project, no environment on this cluster yet'
    )
    expect(getAllowedTrafficSourceSupportingText(projectSource(), { ownProjectId: 'proj-2' })).toBe(
      "Project, this environment's own: its other environments on this cluster"
    )
    expect(getProjectCandidateDescription({ id: 'proj-3', name: 'billing', environment_count_on_cluster: 0 }, {})).toBe(
      'Project, no environment on this cluster yet'
    )
  })
})

describe('getAllowedTrafficSourceRefusal', () => {
  it.each([
    [
      'SOURCE_NOT_FOUND',
      "This environment or project doesn't exist, or you can't view it. Remove it and pick another.",
    ],
    ['DIFFERENT_CLUSTER', 'This environment runs on another cluster. Only environments on production can be sources.'],
    ['SELF_REFERENCE', 'This is this environment: its services already reach each other. Remove it.'],
    ['TOO_MANY_SOURCES', 'At most 50 sources per environment. Remove some, then save again.'],
    ['NOT_AVAILABLE_YET', "Adding sources isn't available yet. Nothing was saved. You can still remove sources."],
  ])('says %s in the page own words', (code, sentence) => {
    expect(
      getAllowedTrafficSourceRefusal(
        { code: code as Parameters<typeof getAllowedTrafficSourceRefusal>[0]['code'], message: 'API text' },
        { clusterName: 'production' }
      )
    ).toBe(sentence)
  })

  it("falls back to the API's message for a code it doesn't know", () => {
    expect(
      getAllowedTrafficSourceRefusal(
        { code: 'SOMETHING_NEW' as Parameters<typeof getAllowedTrafficSourceRefusal>[0]['code'], message: 'API text' },
        {}
      )
    ).toBe('API text')
  })
})

describe('getRemovedSourcesDescription', () => {
  const removed = (name: string): AllowedTrafficSourceRemovedResponse => ({
    kind: 'ENVIRONMENT',
    id: name,
    name,
    visible: true,
  })

  it('names one removed source', () => {
    expect(getRemovedSourcesDescription([removed('old-api')])).toBe(
      'old-api is no longer on the list, but the rules of the last deployment may still let it in. The next successful deploy or restart removes it. On some clusters, connections already open stay up until they close.'
    )
  })

  it("describes the ones the caller can't view or that were deleted", () => {
    expect(
      getRemovedSourcesDescription([
        { kind: 'ENVIRONMENT', id: 'env-9', name: null, visible: false },
        { kind: 'PROJECT', id: 'proj-9', name: null, visible: false },
      ])
    ).toMatch(
      /^an environment you can't view or that was deleted and a project you can't view or that was deleted are no longer on the list/
    )
  })

  it('names up to 5, then counts the others', () => {
    expect(getRemovedSourcesDescription(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(removed))).toMatch(
      /^a, b, c, d, e and 2 more are no longer on the list, but the rules of the last deployment may still let them in\./
    )
  })
})

describe('getKeptListsLine', () => {
  it.each([
    [
      { openPorts: 2, sources: 3 },
      '2 open ports and 3 allowed traffic sources are kept and apply again when isolation is turned on.',
    ],
    [{ openPorts: 1, sources: 0 }, '1 open port is kept and applies again when isolation is turned on.'],
    [{ openPorts: 0, sources: 1 }, '1 allowed traffic source is kept and applies again when isolation is turned on.'],
    [{ openPorts: 0, sources: 0 }, undefined],
  ])('counts %o', (counts, line) => {
    expect(getKeptListsLine(counts)).toBe(line)
  })
})
