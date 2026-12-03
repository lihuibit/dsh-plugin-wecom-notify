import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clip, endedTurn, summarise, textOf } from '../src/events.js'

const text = value => ({ type: 'text', text: value })

/** A Session stub whose surface holds the given events, in order. */
function sessionOf(events) {
  return { surface: { nodes: events.map((_, index) => index) }, eventAt: seq => events[seq] }
}

const userSaid = (value, kind = 'user') => ({ type: 'user/message', data: { role: 'user', content: [text(value)], source: { kind } } })
const botSaid = value => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [text(value)] } } })

test('the last reply and the last line the user typed are the summary', () => {
  const session = sessionOf([
    { type: 'turn/start', data: { turn: 1 } },
    userSaid('first question'),
    botSaid('first answer'),
    userSaid('are we green?'),
    { type: 'turn/end', data: { turn: 1, reason: 'completed' } },
    { type: 'turn/start', data: { turn: 2 } },
    botSaid('The tests pass.'),
    { type: 'turn/end', data: { turn: 2, reason: 'completed' } },
  ])
  assert.deepEqual(summarise(session), { reply: 'The tests pass.', prompt: 'are we green?' })
})

test('a line another Bot relayed, or injected context, is never quoted as the user', () => {
  for (const kind of ['bot', 'system-prompt', 'tool', 'model']) {
    const session = sessionOf([userSaid('Bot to Bot words', kind), botSaid('Noted.')])
    assert.deepEqual(summarise(session), { reply: 'Noted.', prompt: '' }, kind)
  }
})

test('a session with nothing on its surface summarises to nothing', () => {
  assert.deepEqual(summarise(sessionOf([])), { reply: '', prompt: '' })
  assert.deepEqual(summarise(undefined), { reply: '', prompt: '' })
})

test('only the text blocks of a message are read', () => {
  const message = { content: [text('one'), { type: 'image' }, text('two')] }
  assert.equal(textOf(message), 'one\ntwo')
  assert.equal(textOf(null), '')
  assert.equal(textOf({ content: 'nope' }), '')
})

test('a clip keeps one line and marks what it cut', () => {
  assert.equal(clip('  spaced\n\nout  ', 40), 'spaced out')
  assert.equal(clip('a'.repeat(50), 10), `${'a'.repeat(9)}…`)
  assert.equal(clip('exact', 5), 'exact')
  assert.equal(clip(undefined, 10), '')
})

test('a clip with no limit keeps the text whole', () => {
  const long = `${'a'.repeat(600)}\n\nsecond paragraph`
  assert.equal(clip(long, 0, true), long)
  assert.equal(clip('  one\n\n\n two  ', 0, true), 'one\n\ntwo')
  assert.equal(clip('first line\nsecond line', 0), 'first line second line')
  assert.equal(clip('  on three  ', -5), 'on three')
  assert.equal(clip('', 0), '')
  assert.equal(clip(undefined, 0), '')
})

test('a reply clip keeps its paragraphs and collapses the blank ones', () => {
  assert.equal(clip('  first\n\n\n second  \nthird ', 100, true), 'first\n\nsecond\nthird')
  assert.equal(clip('a\n\n\n\nb', 100, true), 'a\n\nb')
  assert.equal(clip(' one   two \n three ', 100, true), 'one two\nthree')
  assert.equal(clip('windows\r\nbreaks', 100, true), 'windows\nbreaks')
})

test('a multiline clip still counts characters and marks the cut', () => {
  assert.equal(clip(`${'a'.repeat(10)}\n\nmore`, 12, true), `${'a'.repeat(10)}…`)
  assert.equal(clip('a'.repeat(10), 10, true), 'a'.repeat(10))
})

test('a prompt clip stays one line however the user broke it', () => {
  assert.equal(clip('first line\nsecond line', 100), 'first line second line')
})

test('a turn ends only on turn/end', () => {
  assert.equal(endedTurn({ type: 'turn/end', data: { turn: 3 } }), 3)
  assert.equal(endedTurn({ type: 'turn/start', data: { turn: 3 } }), undefined)
  assert.equal(endedTurn({ type: 'turn/end', data: {} }), undefined)
  assert.equal(endedTurn(undefined), undefined)
})
