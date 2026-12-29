import assert from 'node:assert/strict'
import { test } from 'node:test'
import { splitTestProjects } from './ci-test-shard.mjs'

const projects = [
  { name: 'empty', files: 0 },
  { name: 'small', files: 2 },
  { name: 'large', files: 5 },
  { name: 'medium', files: 2 },
]

test('balances the largest suites first and assigns every project exactly once', () => {
  const expected = [
    ['large', 'empty'],
    ['medium', 'small'],
  ]
  assert.deepEqual(splitTestProjects(projects, 2), expected)
  assert.deepEqual(splitTestProjects(projects.toReversed(), 2), expected)
})

test('includes all projects on one runner', () => {
  assert.deepEqual(splitTestProjects(projects, 1), [['large', 'medium', 'small', 'empty']])
})

test('rejects invalid counts and empty shards', () => {
  for (const count of [0, -1, 1.5, 5]) {
    assert.throws(() => splitTestProjects(projects, count), /at least one test project/)
  }
})
