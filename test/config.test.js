import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Config, DEFAULTS, resolveConfig } from '../src/config.js'

test('the reply quote has no limit by default, and 0 is not fallen back from', () => {
  assert.equal(DEFAULTS.textChars, 0)
  assert.equal(resolveConfig({}).textChars, 0)
  assert.equal(resolveConfig({ textChars: 0 }).textChars, 0)
})

test('a positive textChars is kept, and a value that is not one falls back to no limit', () => {
  assert.equal(resolveConfig({ textChars: 300 }).textChars, 300)
  assert.equal(resolveConfig({ textChars: -1 }).textChars, 0)
  assert.equal(resolveConfig({ textChars: Number.NaN }).textChars, 0)
  assert.equal(resolveConfig({ textChars: 'many' }).textChars, 0)
})

test('the config schema accepts an unlimited reply quote', () => {
  assert.equal(Config({ textChars: 0 }).textChars, 0)
  assert.equal(Config({}).textChars, 0)
  assert.equal(Config({ textChars: 300 }).textChars, 300)
})

test('the line you typed is still quoted with at most 100 characters', () => {
  assert.equal(DEFAULTS.promptChars, 100)
  assert.equal(resolveConfig({}).promptChars, 100)
  assert.equal(Config({}).promptChars, 100)
})
