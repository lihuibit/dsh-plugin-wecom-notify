# dsh-plugin-wecom-notify

Tell me in a WeCom group when a [DS Bot](https://github.com/Fei2411/DS-Bot) has replied or a
card is waiting on me — even when I am not looking at the browser.

DS Bot's own notifications run in the page: they need the tab open and the system's
permission, so a `dsh web` session viewed from a browser often raises nothing. This plugin
lives on the Host instead and pushes over a WeCom (企业微信) group-robot webhook, where the
message waits for you.

It is a DS Bot companion: it reads the Bot team's own state file to know which conversation a
Session is, and DSH's forwarded-event queue to know which cards are waiting. It never writes
to either.

## What it sends

A message names the Bot, tags what happened, quotes the line you typed and the Bot's reply,
in the markdown subset a WeCom group robot renders — a heading, `<font color>` and
plain lines, no tables, no lists, at most 4096 UTF-8 bytes:

```
# PM <font color="comment">· 新回复</font>

> Are we green?

All green: 43 tests, lint and the client check.
```

The gray tag after the name says which kind it is: `新回复` for a reply, `等你答复` for a
question card, `等你审批` for an approval card. Markdown in the reply, in your own line or in
a name is escaped, so a `#` or `**` in the text stays text.

Three kinds of event, each with its own switch:

| Kind | When | The message |
|---|---|---|
| `reply` | a turn ended in a Bot's own chat | the Bot's name tagged `新回复`, your line, the whole reply with its paragraphs (cut only when the message would outgrow the 4096 bytes) |
| `question` | a question card started waiting | the Bot's name tagged `等你答复`, "asked you a question" |
| `approval` | an approval card started waiting | the Bot's name tagged `等你审批`, the tool waiting on you when its name is known |

**A group chat's ordinary reply is never sent.** A card in a group is: that is the one waiting
on you. When a member speaks in a group, the message names both (`Dev · Launch`) and its tag
adds `在群里`.

There is no quiet-hours schedule and no per-conversation mute. The switches above are all.

## Install

```sh
dsh plugin --profile web add dsh-plugin-wecom-notify
```

Then save the webhook URL in the credential store, under the name the plugin reads:

```sh
dsh --profile web   # open Settings → Credentials, or write the key where your store keeps it
```

The URL looks like `https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…` and comes from
the group robot's own page in WeCom. **It is never written in a config file**: the plugin
reads it through DSH's credential store by the reference name below.

## Configuration

Put the switches in the profile's `cordis.patch.yml`:

```yaml
- id: wecom-notify
  config:
    webhookEnv: WECOM_WEBHOOK   # the credential reference holding the webhook URL
    enabled: true               # the master switch
    events:
      reply: true
      question: true
      approval: true
    pollMs: 3000                # how often the waiting cards are read
    timeoutMs: 5000             # one webhook request may take this long
    textChars: 0                # how much of the Bot's reply is quoted; 0 quotes all of it
    promptChars: 100            # how much of your line is quoted
    keepPushed: 2000            # how many sent ids survive a restart
    presenceWindowMs: 60000     # stay quiet this long after you last acted; 0 always sends
```

`textChars: 0` leaves the reply whole: the message carries every paragraph the Bot wrote, and
only WeCom's own limit cuts it. A markdown body may not exceed 4096 UTF-8 bytes — roughly
1300 Chinese characters or 4000 Latin ones, minus the heading and your line — so a reply longer
than that is cut at the limit and ends with `…`. Your own line is still quoted with at most
`promptChars` (100) characters, which leaves the rest of the room to the reply.

**With no webhook stored, the plugin loads and sends nothing.** It never fails a Bot's turn:
a missing credential, a store that throws, a webhook that times out (retried once, then given
up) or one that refuses the message is logged and forgotten. Set `WECOM_NOTIFY_DEBUG=1` to see
those lines on stderr.

## How it decides

- **Which conversation** — from DS Bot's `bot/state.json` under the harness home. A Bot's id
  is the Session id of its first chat; when a chat grows into a new Session the id moves to
  `bot.sessionId` and the older ones to `bot.segments`. A group keeps one identity the same
  way (`room.sessionId`, `room.parts`), and each member speaks in the group from a hidden
  Session of its own (`room.sessions[botId]`, earlier ones in `room.segments[botId]`). Every
  one of those ids resolves, so a long conversation is still recognized.
- **Your line, not a relayed one** — a user message counts as yours only when its
  `source.kind` is `user`. A line another Bot sent, or context the Host injected, is never
  quoted as you.
- **A finished turn** — `session/event` with `turn/end`.
- **Whether you are at the computer** — see below.
- **A waiting card** — DSH's forwarded-event queue, entries of `approval/request` or
  `user-questions/request`. A Host listener cannot use those two events directly, because an
  open browser answers the waterfall first and the Host never sees it. The first reading is a
  baseline: a card already waiting when the plugin starts is not news.
- **The tool an approval waits on** — the queue names only the event and the Session, so the
  tool comes from the `approval/asked` audit event that precedes it and is forgotten once
  decided. Without it the message says `A tool call is waiting for your approval.`

## When you are already looking at it

A message you would see on screen anyway is noise. The plugin keeps the time of your last
action in a Session and skips the notice while you are still at the computer:

- **A line you typed**, an **answered approval** or an **answered question card** counts.
- Anything within `presenceWindowMs` (60 seconds by default) after that is not sent, and the
  log says which notice was skipped. After that the notice goes out as usual.
- A further action starts the window again. `presenceWindowMs: 0` turns this off.

The Host cannot see your browser's focus or which conversation is on screen, so switching
conversations does not count as being present — only acting does. Someone who only switches
between conversations, without typing or answering, therefore still receives the notice 60
seconds after their last action. That is the deliberate direction: one extra message costs
less than a missed approval.

## Messages are sent at most once

A sent event is remembered in `state/wecom-notify/pushed.txt` under the harness home — one id
per line, trimmed to the newest `keepPushed` on every write — so a restart does not repeat a
card. A reply is keyed `reply:<session>:<turn>`; a card is keyed `<kind>:<session>`.

## Bounds you should know about

- **It does not know whether you are looking at the conversation.** That is browser state, and
  a pushed message is asynchronous: one extra message costs less than a missed approval.
- **A card is told apart by kind and Session**, not by a per-request identity, so two cards of
  the same kind waiting at once in one Session are one message.
- **It reads the team file at each turn boundary**, so a Bot created since the last turn is
  recognized on the next one.

## Development

The package installs the DeepSeek Harness packages its tests need, so `npm install` is enough:

```sh
npm install     # the @deepseek-ai packages the tests run against, and oxlint
npm test        # unit tests
npm run lint    # oxlint
```

`DSH_HARNESS` points the tests and the linter at another DeepSeek Harness install or a
checkout, for testing against a different DSH version.

Nothing here writes to your harness home outside the plugin's own `state/wecom-notify/`
directory, and no test touches a real profile.

## Layout

```
plugin.js            the entry DSH loads: name, inject, Config, apply
src/config.js        the switches and their defaults
src/team.js          bot/state.json → which conversation a Session is
src/events.js        a finished turn's two lines, from the model-visible surface
src/pending.js       the cards waiting, from the forwarded-event queue
src/dedupe.js        the ids already sent, kept across restarts
src/presence.js      whether the user has acted recently enough to skip a notice
src/compose.js       the WeCom markdown body
src/webhook.js       one POST, one retry, silence on failure
src/install.js       the wiring the entry applies
test/                unit tests, one file per module
```

## License

Apache-2.0. See [LICENSE](LICENSE).
