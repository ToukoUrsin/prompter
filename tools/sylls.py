"""Build per-syllable cue times for Maestro mode.
Usage: uv run --no-project --with librosa --with numpy python tools/sylls.py RAW_DIR web/data numbers_out.json
RAW_DIR holds actN/orig_SEED_fa.json (ElevenLabs Forced Alignment, character timings) and actN/orig_SEED_vocals.mp3
(ElevenLabs stem separation). Steps per act:
 1. words of the Forced Alignment are assigned to libretto lines in order; each word is split into syllables (rough Italian rules);
    a syllable's time is the start of its first character.
 2. if a line's first syllable is more than 300 ms from the line's measured onset, the whole line is shifted to that onset.
 3. each syllable snaps to the nearest onset in the vocal stem within 90 ms (librosa onset detection), else keeps its alignment time.
 4. gates: cues at least GAP_MS apart, and nothing within GAP_MS of the next line's whisper cue.
Writes "sylls" into every line of web/data/actN.json and the stats to numbers_out.json."""
import json, sys, os, re
import numpy as np, librosa
RAW, DATA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ACTS = sys.argv[4:] or ['act1', 'act2', 'act3', 'act4', 'act5', 'act6']
GAP_MS, SNAP_MS, SHIFT_MS = 180, 90, 300
V = set('aeiouàèéìíòóùú')
CL = {'pr','tr','br','cr','gr','fr','dr','pl','cl','bl','gl','fl','ch','gh','gn','sc','sp','st','sm','sq','qu','gu','str','spr','scr'}
WRE = re.compile(r"[a-zàèéìíòóùú]+", re.I)
def syl_starts(w):
    w = w.lower(); n = len(w); groups = []; i = 0
    while i < n:
        if w[i] in V:
            j = i
            while j + 1 < n and w[j + 1] in V: j += 1
            groups.append((i, j)); i = j + 1
        else: i += 1
    starts = [0]
    for (a0, a1), (b0, b1) in zip(groups, groups[1:]):
        cons = w[a1 + 1:b0]
        if len(cons) <= 1: starts.append(b0 - len(cons))
        else:
            for L in (3, 2):
                if len(cons) >= L and cons[-L:] in CL: starts.append(b0 - L); break
            else: starts.append(b0 - 1)
    return starts
stats = {}
for act in ACTS:
    p = os.path.join(DATA, act + '.json'); d = json.load(open(p))
    fa = json.load(open(os.path.join(RAW, act, 'orig_%d_fa.json' % d['seed'])))
    y, sr = librosa.load(os.path.join(RAW, act, 'orig_%d_vocals.mp3' % d['seed']), sr=22050, mono=True)
    on = librosa.onset.onset_detect(y=y, sr=sr, units='time', backtrack=False, hop_length=256) * 1000
    # words with their characters, in order
    words = []; cur = []
    for c in fa['characters']:
        if WRE.fullmatch(c['text']): cur.append(c)
        else:
            if cur: words.append(cur); cur = []
    if cur: words.append(cur)
    k = 0; shifted = 0; snapped = 0; total = 0; errs = []
    for L in d['lines']:
        nw = len(WRE.findall(L['it']))
        ws = words[k:k + nw]; k += nw
        sy = []
        for wi, wc in enumerate(ws):
            txt = ''.join(c['text'] for c in wc); st = syl_starts(txt)
            for q, s0 in enumerate(st):
                sy.append({'t_ms': round(wc[s0]['start'] * 1000), 'x': txt[s0:st[q + 1] if q + 1 < len(st) else len(txt)], 'w': wi})
        if not sy: L['sylls'] = []; continue
        off = L['onset_ms'] - sy[0]['t_ms']
        if abs(off) > SHIFT_MS:
            shifted += 1
            for o in sy: o['t_ms'] += off
        sy[0]['t_ms'] = L['onset_ms']
        for o in sy[1:]:
            j = np.argmin(np.abs(on - o['t_ms'])); dt = on[j] - o['t_ms']
            errs.append(abs(dt))
            if abs(dt) <= SNAP_MS: o['t_ms'] = int(round(on[j])); snapped += 1
        out = []
        for o in sorted(sy, key=lambda o: o['t_ms']):
            if o['t_ms'] >= L['e_ms'] - 120: continue
            if out and o['t_ms'] - out[-1]['t_ms'] < GAP_MS: continue
            out.append(o)
        L['sylls'] = out
    assert k == len(words), (act, k, len(words))
    for a, b in zip(d['lines'], d['lines'][1:]):
        tau = b['onset_ms'] - d['flight_ms']
        a['sylls'] = [o for o in a['sylls'] if abs(o['t_ms'] - tau) >= GAP_MS]
    tot = sum(len(L['sylls']) for L in d['lines'])
    dur = (d['lines'][-1]['e_ms'] - d['lines'][0]['s_ms']) / 1000
    stats[act] = {'syllable_cues': tot, 'line_cues': len(d['lines']), 'maestro_cues_per_s': round((tot + len(d['lines'])) / dur, 2),
                  'lines_shifted_to_onset': shifted, 'snapped_to_vocal_onset': snapped, 'snappable': len(errs),
                  'align_vs_vocal_onset_median_ms': round(float(np.median(errs)), 1)}
    json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(act, stats[act])
old = json.load(open(OUT)) if os.path.exists(OUT) else {}; old.update(stats)
json.dump(old, open(OUT, 'w'), indent=1)
