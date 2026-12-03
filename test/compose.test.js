import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MARKDOWN_LIMIT, compose, fit } from '../src/compose.js'

const bot = { kind: 'bot', id: 'session-a', name: 'PM' }
const room = { kind: 'group', id: 'session-r', name: 'Launch', botId: 'session-b', botName: 'Dev' }

test('a reply names the Bot, tags the kind, quotes the user line and the start of the reply', () => {
  const body = compose({ kind: 'reply', owner: bot, reply: 'The tests pass.', prompt: 'Are we green?' })
  assert.equal(body, '# PM <font color="comment">· 新回复</font>\n\n> Are we green?\n\nThe tests pass.')
})

test('a reply with no user line behind it still says who and what', () => {
  const body = compose({ kind: 'reply', owner: bot, reply: 'Done.', prompt: '' })
  assert.equal(body, '# PM <font color="comment">· 新回复</font>\n\nDone.')
})

test('a reply with no text says so instead of an empty message', () => {
  const body = compose({ kind: 'reply', owner: bot })
  assert.equal(body, '# PM <font color="comment">· 新回复</font>\n\nThe reply has no text.')
})

test('an approval names the tool, and a question its asker', () => {
  const approval = compose({ kind: 'approval', owner: bot, tool: 'Bash' })
  assert.equal(approval, '# PM <font color="comment">· 等你审批</font>\n\nA call to Bash is waiting for your approval.')
  const question = compose({ kind: 'question', owner: bot })
  assert.equal(question, '# PM <font color="comment">· 等你答复</font>\n\nPM asked you a question.')
})

test('an approval without a tool name keeps the general sentence', () => {
  const named = compose({ kind: 'approval', owner: bot })
  assert.equal(named, '# PM <font color="comment">· 等你审批</font>\n\nA tool call is waiting for your approval.')
  assert.equal(compose({ kind: 'approval', owner: bot, tool: '' }), named)
})

test('a group message names the member and the group, and says it is from the group', () => {
  const body = compose({ kind: 'approval', owner: room, tool: 'Write' })
  assert.equal(
    body,
    '# Dev · Launch <font color="comment">· 等你审批 · 在群里</font>\n\nA call to Write is waiting for your approval.',
  )
})

test('the body stays inside the WeCom markdown byte limit', () => {
  const body = compose({ kind: 'reply', owner: bot, reply: '好'.repeat(5000), prompt: '嗯'.repeat(2000) })
  assert.ok(Buffer.byteLength(body, 'utf8') <= MARKDOWN_LIMIT, `${Buffer.byteLength(body, 'utf8')} bytes`)
})

test('angle brackets in the text cannot open markup', () => {
  const body = compose({ kind: 'reply', owner: { ...bot, name: '<script>' }, reply: 'look: <font color="red">x</font>' })
  assert.equal(body.includes('<script>'), false)
  assert.equal(body.includes('<font color="red">'), false)
  assert.match(body, /‹font color="red"›/)
  assert.match(body, /<font color="comment">· 新回复<\/font>/)
})

test('a tool name is escaped like every other dynamic text', () => {
  const body = compose({ kind: 'approval', owner: bot, tool: '<b>' })
  assert.match(body, /A call to ‹b› is waiting for your approval\./)
})

test('text that looks like markdown stays text', () => {
  const reply = '# heading\n- one\n+ two\n> quote\n**bold** and _em_ and `code`'
  const body = compose({ kind: 'reply', owner: bot, reply, prompt: '# not a heading' })
  // Our own tag is a constant, so it renders.
  assert.match(body, /<font color="comment">· 新回复<\/font>/)
  // The user's line is one quote line, not a heading of its own.
  assert.match(body, /^> \u200B# not a heading$/m)
  // Nothing in the reply starts a heading, a list or a quote.
  assert.match(body, /\n\u200B# heading/)
  assert.equal(/^- one/m.test(body), false)
  assert.equal(/^\+ two/m.test(body), false)
  assert.equal(/^> quote/m.test(body), false)
  // Paired inline markers no longer pair.
  assert.equal(body.includes('**bold**'), false)
  assert.equal(body.includes('_em_'), false)
  assert.equal(body.includes('`code`'), false)
})

test('the lines start and end with content, never with a blank line', () => {
  for (const kind of ['reply', 'question', 'approval']) {
    const body = compose({ kind, owner: bot, reply: 'text', prompt: 'ask' })
    assert.equal(body.startsWith('# '), true, kind)
    assert.equal(body.endsWith('\n'), false, kind)
    assert.equal(body.includes('\n\n\n'), false, kind)
  }
})

test('fit cuts on a character boundary, never mid-character', () => {
  const cut = fit(`x${'好'.repeat(MARKDOWN_LIMIT)}`)
  assert.ok(Buffer.byteLength(cut, 'utf8') <= MARKDOWN_LIMIT)
  assert.equal(cut.endsWith('…'), true)
  assert.equal(cut.includes('\uFFFD'), false)
})

test('a body exactly at the limit is left alone', () => {
  const at = 'x'.repeat(MARKDOWN_LIMIT)
  assert.equal(fit(at), at)
})

test('a short body is left exactly as it is', () => {
  assert.equal(fit('short'), 'short')
})
