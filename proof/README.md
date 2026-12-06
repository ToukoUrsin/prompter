# Proof

The measurements behind the numbers in the README, the game's "How it's made" screen and numbers.json. The content pipeline's own numbers (takes kept, onsets) come from tools/ and are summarised in numbers.json.

| Folder | What it measured | Main result |
|---|---|---|
| inpaint-vs-rerender/ | Does Eleven Music inpainting of one line keep the music around it better than a same-seed full re-render with that line changed? 30 cases picked and fixed before any render (pick_cases.py, seed 20261206); el.py made the renders, analyze.py computed log-mel correlations against the original. RESULT.md has the full write-up and its caveats. | Kept region 0.9745 vs 0.9595 (95% CI of the difference [0.0061, 0.0242]); after the edited line, inpainting closer in 27 of 30. Before the line the re-render is closer (0 of 30 for inpainting). |
| recording-check/ | The game's own audio output, recorded in Chrome while a scripted player hit some lines and missed others; ana.py compared each line (log-mel correlation) with the original and with the chosen wrong take; acts4-6/ is the same check on Acts IV to VI (verify_rec.py is a stricter Scribe readback, results in numbers.json). | On-time lines matched the original 52 of 52; missed lines matched the wrong take 35 of 36. |
| inputs-test/ | 30 real-user inputs written by a fresh agent (18 encore lines, 12 play patterns), each run against the game or the encore server. | 29 of 30 passed; the one fail (a one-word line not clearly sung) is in results.jsonl. |
| cues/ | Maestro charts: syllable cue times from ElevenLabs Forced Alignment (character timings), moved to note starts in the Eleven Music vocal stem (tools/sylls.py). | 591 syllable cues over six acts; 540 of 645 moved onto a vocal-stem note start within 90 ms. |

Nobody has listened to every take by ear. The checks above are automatic (Scribe transcripts, log-mel correlation, onset detection).
