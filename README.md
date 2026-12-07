# The Prompter

**Play:** https://hk-season-2.fly.dev

**Trailer** (28 s): https://youtu.be/3yI9y0tkOHc

**Gameplay video** (real play, the game's own sound): https://hk-season-2.fly.dev/video/gameplay.mp4

A rhythm game set in the prompter's box of an opera house. The singers have forgotten their words. Tap when each line card reaches the candle, one beat before the entrance: your whisper flies up to the singer and has to land as the line starts. Late, early or silent, and the singer sings a wrong line at full voice while the orchestra plays on. Miss twice in a row and the wrong lines get sillier; three times and the singer starts asking for you.

- **Act I, Dove sono** (Le nozze di Figaro): one lane, the Countess.
- **Act II, Là ci darem la mano** (Don Giovanni): two lanes, F for Don Giovanni, J for Zerlina, both for the lines they sing together.
- **Act III, Libiamo** (La traviata): two lanes, faster.
- **Act IV, Una furtiva lagrima** (L'elisir d'amore): one lane, Nemorino, slow and tender.
- **Act V, Una voce poco fa** (Il barbiere di Siviglia): one lane, Rosina, quick syllables.
- **Act VI, Il catalogo** (Don Giovanni): Leporello reads his list; F for the left page, J for the right.
- **Season:** each act earns up to three roses (60%, 80% or 95% of lines on time), 18 in all.
- **Encore:** write your own wrong line; the server asks Eleven Music to re-sing that one line of Act I live, keeping the orchestra around it, and Scribe reads back what it heard (a second take if it heard under half the words).
- **Gag reel:** every wrong line you have heard, 257 in all.

Two levels. **Prompter** has one cue per line. **Maestro** (the default) adds a cue on every sung syllable, 591 in all (1.56 to 2.4 cues a second): only the line cue decides whether the right line is sung, but a missed syllable breaks your combo, dulls the music for a moment and makes the singer glance down at the box. The singers move on every sung syllable and the footlights flare on each hit. Each act opens with a count-in on the conductor’s baton, and the timing windows can be Normal, Relaxed or Strict. Every 20 cues in a row (8 on Prompter) the house applauds and throws roses.

Keyboard (Space, F, J) or touch (left and right half of the screen; on a phone the two lanes stack, top and bottom). Sound check and relaxed timing windows are in the menu.

## How the music works

Each act is one original Eleven Music v2.5 recording sung to a public-domain libretto (Da Ponte 1786 and 1787, Sterbini 1816, Romani 1832, Piave 1853; sources in `numbers.json`). For every line we wrote three wrong lines with English subtitles and asked Eleven Music to re-sing only that line's range of the recording (inpainting, `store_for_inpainting`). The game plays the original and, when you miss, crossfades to the wrong take in 40 ms on the line's downbeat and back when the line ends.

Why inpainting and not just generating the song again with the changed lyric? We tested that before building, on 30 lines fixed in advance (`numbers.json`, `with_without`):

| kept music vs the original (log-mel correlation) | inpainting | same-seed re-render |
|---|---|---|
| all kept regions (primary) | **0.9745** | 0.9595 (+0.0150, 95% CI [0.0061, 0.0242], 21/30) |
| after the edited line | **0.9743** | 0.9187 (27/30) |
| before the edited line | 0.9755 | **0.9960** (0/30) |

So the game inpaints every line except the last line of an act, where the same-seed re-render matched better. Before the edited line the re-render is closer, so the win is in what follows the change. Inpainting did not make the wrong line easier to hear (Scribe heard the full wrong line in 7/30 takes either way), so the pipeline screens 1 to 5 takes per wrong line with ElevenLabs Scribe and keeps a take only if Scribe hears at least 60% of its words: 261 of 264 wrong lines passed (eight lines in Acts V and VI were rewritten once after failing five takes). A later check on the changed words alone dropped 4 more, where Scribe heard the original word instead (tools/excluded_takes.json), so 257 of 264 are in the game. Eleven Music refused most inpainting requests on the Act III recording as "copyrighted material" (the Verdi melody and Piave text are public domain); those lines use same-seed re-renders, switched the same way.

The cue times are the measured sung onsets: ElevenLabs Forced Alignment on the separated vocal stem, checked against Scribe (agree within 40 ms on 73 of 88 lines; Scribe's time is used on the 2 lines where the two disagreed by more than a second). Recordings of the game's own output with scripted taps, one per act, matched the original on 52/52 on-time lines and the wrong take on 35/36 missed lines.

Maestro's syllable cues come from the same Forced Alignment (character timings, split into Italian syllables); each one moves to the nearest note start in the vocal stem when one is within 90 ms (540 of 645), and cues stay at least 180 ms apart (`tools/sylls.py`).

All test data and scripts are in [`proof/`](proof/README.md): the inpainting vs re-render test, the recording check, the 30-input test and the Maestro cue stats.

Nobody has listened to every take with human ears yet; all quality numbers above are measurements, not listening tests.

## Run it

```
node server.mjs            # http://localhost:8080
```

The live encore needs `ELEVENLABS_API_KEY` and an OpenAI-compatible endpoint for moderation (`OPENAI_API_KEY`, `OPENAI_BASE_URL`). Rate-limited per visitor and capped per day.

Content pipeline (`tools/`): `acts.json` (lines, subtitles, wrong lines) → `gen.py` (originals, stems, alignment, Scribe, wrong takes) → `wrong_loop.py` (up to five takes per wrong line) → `onsets.py` → `build_assets.py` (cut, loudness-match, write `web/data`) → `sylls.py` (Maestro cues) → `verify_rec.py`.

## Credits

Made by Touko Ursin. Built by AI agents (Claude) run by Touko Ursin. Music, voices and sound effects: ElevenLabs (Eleven Music v2.5, Sound Effects, Scribe, Forced Alignment). Libretti: Lorenzo Da Ponte, Cesare Sterbini, Felice Romani, Francesco Maria Piave (public domain). Art: original SVG paper cut-outs.

MIT licence.
