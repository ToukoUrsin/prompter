"""Measured sung onset of every line: ElevenLabs Forced Alignment on the vocal stem, checked against Scribe.
Usage: python3 tools/onsets.py ACT=ORIG_NAME [ACT=ORIG_NAME ...]   (merges into $PROMPTER_RAW/onsets.json)
A line's onset is the start of its first aligned character; Scribe's first word in the line's slot is the check.
When the two disagree by more than a second, Scribe's time is used (src "scribe")."""
import os, sys, json, re
D = os.path.dirname(os.path.abspath(__file__)); RAW = os.environ.get('PROMPTER_RAW', 'content-raw')
ACTS = {a['id']: a for a in json.load(open(os.path.join(D, 'acts.json')))['acts']}
WRE = re.compile(r"[a-zàèéìíòóùú]+", re.I)
def lms(a, i): return a['lines'][i].get('ms', a['line_ms'])
def rng(a, i): s = a['intro_ms'] + sum(lms(a, j) for j in range(i)); return s, s + lms(a, i)
p = os.path.join(RAW, 'onsets.json'); ON = json.load(open(p)) if os.path.exists(p) else {'pick': {}, 'onsets': {}}
for arg in sys.argv[1:]:
    aid, name = arg.split('='); a = ACTS[aid]; R = os.path.join(RAW, aid)
    fa = json.load(open(os.path.join(R, name + '_fa.json'))); sc = json.load(open(os.path.join(R, name + '_scribe.json')))
    words = []; cur = []
    for c in fa['characters']:
        if WRE.fullmatch(c['text']): cur.append(c)
        elif cur: words.append(cur); cur = []
    if cur: words.append(cur)
    sw = [w for w in sc.get('words', []) if w.get('type', 'word') == 'word']
    k = 0; out = []
    for i, L in enumerate(a['lines']):
        nw = len(WRE.findall(L['it'])); first = words[k] if k < len(words) else None; k += nw
        fa_ms = round(first[0]['start'] * 1000) if first else None
        s, e = rng(a, i)
        cand = [w for w in sw if s / 1000 - 0.4 <= w['start'] <= e / 1000]
        scribe_ms = round(cand[0]['start'] * 1000) if cand else None
        if fa_ms is None or (scribe_ms is not None and abs(fa_ms - scribe_ms) > 1000): on, src = scribe_ms, 'scribe'
        else: on, src = fa_ms, 'fa'
        out.append({'onset_ms': on, 'src': src, 'fa_ms': fa_ms, 'scribe_ms': scribe_ms})
    agree = sum(1 for o in out if o['fa_ms'] is not None and o['scribe_ms'] is not None and abs(o['fa_ms'] - o['scribe_ms']) <= 40)
    ON['pick'][aid] = name; ON['onsets'][aid] = out
    print(aid, name, 'lines', len(out), 'agree<=40ms', agree, 'scribe used', sum(o['src'] == 'scribe' for o in out),
          'onset-slot offsets', [o['onset_ms'] - rng(a, i)[0] for i, o in enumerate(out)])
json.dump(ON, open(p, 'w'), indent=1)
