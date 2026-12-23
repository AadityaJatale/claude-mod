# Decisions and open items

Why the mods work the way they do. Read this before changing one of these behaviours: most were tried another way first.

## Across all mods

| Decision | Why |
| --- | --- |
| One switch for a simple feature, no option lists | The owner prefers plain On/Off. Settings that only repeated the On/Off switch were removed. |
| Nothing is sent or saved without a press | Automatic sending and saving were tried and removed (see below). |
| Every hook fails open | A broken mod must not stop the user's work. |
| Settings stay in each mod; Mod Panel only runs commands | A mod keeps working without Mod Panel. |
| No build step, no dependencies, no web requests | What is in the repo is exactly what runs. |

## By mod

**Chat Handoff writes into the current chat only.** Versions 1.1 to 1.4 tried to carry the note into a new chat. Mods
cannot open a separate chat: clearing replaced the chat the user was in, and filling a later chat's box was unreliable.
Since 1.5.0 the note goes into this chat's box and nothing is kept for another chat.

**Chat Handoff's bar follows its switch at once.** Switching through `hooks.json` waits for a reload, which felt broken.
Since 1.6.0 the mod stays loaded and reads the switch file every half second.

**Prompt Shaper never sends.** The automatic mode was removed in 1.2.0. The brief goes in the box to be read first. It
starts at 150 words so ordinary prompts are left alone.

**Saved Corrections asks first.** Since 1.2.0 a rule is kept only after **Save**, because a rule affects every later chat.

**Privacy Mask draws a blur.** Labels such as `[email]` were replaced in 1.2.0. It has no settings beyond on and off.

**Privacy Mask and Chat Handoff start off.** They change the screen in ways not everyone wants. The user switches them on.

**Model & Effort's band is slim.** The context percentage was removed in 2.2.0 at the owner's request, and the band is held
to one line so it takes little room above the prompt. Do not add the percentage back.

**Model & Effort never picks Fable.** The owner asked for this in 2.3.0. Older model versions are left out too, as
they cost as much as the current ones or more per token (pricing page, December 2026).

**Every level mixes models and efforts.** The owner wants each job on the model and effort that suits it, in all three
levels, so the levels are ranges of one ladder of pairs (`LADDER`), not one model each. Whether Opus 5.6 uses more
tokens per task than 5.5 has not been measured.

**Finished progress bars stay.** They show how long a prompt took and what it used. `autoclose` brings back the other way.

**Mod Panel switches by swapping `hooks.json`.** Refusing a mod at load only works for mods that load after Mod Panel.
Emptying the installed file works whatever the order.

**Company-branded themes stay out of the repo,** because it is public. Such a theme belongs in a local copy.

**File Tree keeps its upstream file layout,** so updates from the original project can be merged.

## Open items

Not yet confirmed in the running app (tests or validation pass):

- Privacy Mask 1.2.2 drawing the blur in the transcript.
- Chat Handoff's bar appearing and disappearing with its switch.
- Mod Panel's ▤ button and Files page.
- The Vestirix theme's backdrop and spinner.
- The height of Model & Effort's slimmer band (2.2.0), and the effort shown in it (2.2.1).

Known gaps:

- File Tree and Theme Studio have no tests; Model & Effort's cover its band, levels and cost rule, not its hooks.
- The Switchboard says "Every mod is on until you switch it off", which is not true of Privacy Mask and Chat Handoff.
- Token Guard's validation shows type warnings.

Remove an item here once it is confirmed or fixed.
