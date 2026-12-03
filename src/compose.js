// What the message says, in the markdown subset a WeCom group robot renders: a heading, inline
// `<font color>` and plain lines. Tables and lists do not render there, and the whole body may
// not exceed 4096 UTF-8 bytes. Anything the Bot or the user wrote is escaped, so text that
// looks like markdown stays text.

/** A WeCom markdown body may not exceed this many UTF-8 bytes. */
export const MARKDOWN_LIMIT = 4096

/** Zero-width space: breaks a markdown pattern without changing what the reader sees. */
const BLANK = '\u200B'

/**
 * One message for one event.
 * @param {object} notice
 * @param {'reply' | 'question' | 'approval'} notice.kind
 * @param {import('./team.js').Owner} notice.owner the conversation the event belongs to
 * @param {string} [notice.reply] the Bot's own words, already clipped
 * @param {string} [notice.prompt] the line the user typed, already clipped to one line
 * @param {string} [notice.tool] the tool an approval waits on
 * @returns {string} the markdown body
 */
export function compose({ kind, owner, reply, prompt, tool }) {
  const name = escape(nameOf(owner))
  const tags = [STATUS[kind]]
  // The name already holds the member and the group; this says why the message left the group.
  if (owner.kind === 'group' && owner.botName !== undefined) tags.push('在群里')
  const lines = [`# ${name} <font color="comment">· ${tags.join(' · ')}</font>`]
  if (kind === 'reply') {
    if (prompt !== undefined && prompt !== '') lines.push('', `> ${escape(prompt)}`)
    lines.push('', reply === undefined || reply === '' ? 'The reply has no text.' : escape(reply))
  } else if (kind === 'approval') {
    const what = tool === undefined || tool === '' ? 'A tool call' : `A call to ${escape(tool)}`
    lines.push('', `${what} is waiting for your approval.`)
  } else {
    lines.push('', `${name} asked you a question.`)
  }
  return fit(lines.join('\n'))
}

/** The gray tag after the name: what happened. */
const STATUS = { reply: '新回复', question: '等你答复', approval: '等你审批' }

/**
 * Which Bot — and in a group, which member and which group — this is about.
 * @param {import('./team.js').Owner} owner
 * @returns {string}
 */
function nameOf(owner) {
  return owner.kind === 'group' && owner.botName !== undefined ? `${owner.botName} · ${owner.name}` : owner.name
}

/**
 * Keep dynamic text literal: an angle bracket would open markup, a `#`, `>` or a list marker
 * at the start of a line would become structure, and `**`, `_` or a backtick would pair with
 * another one further down. `‹` `›` and a zero-width space are invisible in the pattern.
 * @param {string} text
 * @returns {string}
 */
function escape(text) {
  return String(text)
    .replace(/[<>]/g, character => (character === '<' ? '‹' : '›'))
    .replace(/[*_`]/g, character => `${character}${BLANK}`)
    .replace(/^([#>\-+])/gm, (_, marker) => `${BLANK}${marker}`)
}

/**
 * Cut a body to {@link MARKDOWN_LIMIT} bytes without splitting a character.
 * @param {string} body
 * @returns {string}
 */
export function fit(body) {
  if (Buffer.byteLength(body, 'utf8') <= MARKDOWN_LIMIT) return body
  const room = MARKDOWN_LIMIT - 3
  let text = ''
  for (const character of body) {
    if (Buffer.byteLength(text + character, 'utf8') > room) break
    text += character
  }
  return `${text.trimEnd()}…`
}
