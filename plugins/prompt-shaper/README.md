# Prompt Shaper

When you send a prompt of **150 words or more**, Prompt Shaper looks at it first:

1. A small model lists any details that are missing, and you answer each with a tap (or Skip).
2. It writes a clear brief (goal, context, requirements, constraints, done when) from your prompt and your answers.
3. **Auto** sends the brief. **Ask** puts the brief in the prompt box so you can change it and send it yourself. **Off** does nothing.

Pick the mode in the Mod Panel (⚙ → Prompt Shaper → Configure), or with the command below. Prompts under 150 words, slash commands and mostly-code prompts go through untouched, and any failure sends your prompt as typed.

`/prompt-shaper auto|ask|off` sets the mode, and `/prompt-shaper undo` puts your last original back in the box.

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install prompt-shaper@aadit-mods
```

MIT licence, by aadit.
