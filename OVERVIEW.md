# Results only

A results-first view of one agent. The chat stays as it is; this panel adds a tab that shows what
you usually want from a phone: your prompt, the agent's reply, and one line per tool call.

## What it does

- Groups the recent timeline into turns: prompt, reply, steps.
- Each tool call is one line — the command, the edited path, the search, the browser action — with
  its status and size. No output.
- Tapping a step fetches that step alone, capped at 128 KB, and shows it under the line.
- The header reports how much the digest saved over the full page.

## Why it is smaller

The plugin's server half runs beside the daemon, so it reads the timeline locally and sends only
the digest over the connection. Paseo's own timeline fetch carries every tool payload; this panel
does not. On a phone over the relay, opening the Results tab transfers the summary, not the
transcript.

This is a workaround, not a fix: the normal chat tab still loads the full timeline when you open
it. The real change belongs in Paseo's projection — see the issue referenced in the README.

## Requirements

Paseo 0.18.2 or later on both the daemon and the app.

## Screenshots

`assets/results.png` is the panel as rendered by the plugin's own `DigestView` component; the numbers
come from a real daemon run. `assets/results-step.png` shows a step expanded after its on-demand fetch.

## Limits

- Recent history only: the panel reads the last 60 projected items. Older turns appear when you
  refresh, not by infinite scroll.
- A reply is clipped at 4,000 characters and a prompt at 2,000; the full text stays in the chat.
- Step detail is capped at 128 KB. Larger outputs are truncated with a marker.
- Reads only. It never writes to an agent or its timeline.
