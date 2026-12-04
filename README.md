# Results only

A results-first panel for [Paseo](https://paseo.sh). Paseo's chat tab loads the whole transcript; this
plugin adds a **Results** tab that shows your prompt, the agent's reply, and one line per tool call.
Opening a step fetches only that step.

Useful on a phone over the relay, where the full timeline is expensive to load.

- Agent panel: **Results**
- Workspace panel: **Results**, with an agent picker

![The Results panel](assets/results.png)

## Why it exists

Paseo's timeline payload carries every tool call and its full output. Reading a chat on a phone
therefore downloads much more than the conversation. This plugin runs a small server half beside the
daemon, so the transcript is read locally and only the digest crosses the connection. Measured on
real agents, the panel transferred 2–28% of the full page (113 KB → 18 KB, 47 KB → 8 KB).

It is a workaround, not a fix: the normal chat tab still loads the full timeline when you open it.
The upstream change belongs to Paseo's projection — tracked in
[getpaseo/paseo#12009](https://github.com/getpaseo/paseo/issues/12009).

## Limits

- Reads the last 60 projected items; older turns need a refresh.
- Replies are clipped at 4,000 characters, prompts at 2,000. Step detail is capped at 128 KB.
- Read-only: it never writes to an agent or its timeline.
- Requires Paseo 0.18.2 or later.

## Develop

```bash
npm install
npx tsc --noEmit
paseo plugin add "$PWD"
paseo plugin reload paseo-digest
```

## License

MIT
