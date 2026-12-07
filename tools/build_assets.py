"""Cut the game's audio from the raw renders: originals + one clip per (line, tier) wrong take.
uv run --no-project --with soundfile --with numpy python tools/build_assets.py"""
import os, sys, json, numpy as np, soundfile as sf
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(D)
RAW = os.environ.get('PROMPTER_RAW', 'content-raw')
ACTS = json.load(open(os.path.join(D, 'acts.json'))); ON = json.load(open(os.path.join(RAW, 'onsets.json')))
OUT = os.path.join(ROOT, 'web', 'audio'); DATA = os.path.join(ROOT, 'web', 'data'); os.makedirs(DATA, exist_ok=True)
PAD = 0.2; MINREC = 0.6
EXC = {(x['act'], x['line'], x['tier']) for x in json.load(open(os.path.join(D, 'excluded_takes.json')))['takes']}
def wr(path, y, sr):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sf.write(path, y, sr, format='MP3', bitrate_mode='CONSTANT', compression_level=0.35)
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-9)
summary = {}
ONLY = sys.argv[1:]  # optional act ids; default all
def lms(a, i): return a['lines'][i].get('ms', a['line_ms'])
for a in ACTS['acts']:
    if ONLY and a['id'] not in ONLY: continue
    aid = a['id']; R = os.path.join(RAW, aid); name = ON['pick'][aid]
    y, sr = sf.read(os.path.join(R, name + '.mp3'), always_2d=True); y = y.astype(np.float32)
    wr(os.path.join(OUT, aid, 'orig.mp3'), y, sr)
    scores = json.load(open(os.path.join(R, 'wrong_scores.json')))
    n = len(a['lines']); lines = []
    for i, L in enumerate(a['lines']):
        s = (a['intro_ms'] + sum(lms(a, j) for j in range(i))) / 1000; e = s + lms(a, i) / 1000
        takes = []
        for t in range(3):
            wl = L['wrong'][t]['it']
            cands = sorted([(v['recall_wrong'], k, v) for k, v in scores.items() if v['line'] == i and v['tier'] == t + 1 and v['wrong'] == wl], key=lambda z: -z[0])
            if not cands or cands[0][0] < MINREC or (aid, i, t + 1) in EXC: takes.append(None); continue
            rec, k, v = cands[0]
            z, sr2 = sf.read(os.path.join(R, k + '.mp3'), always_2d=True); z = z.astype(np.float32); assert sr2 == sr
            a0, a1 = int((s - 1.0) * sr), int((s - 0.05) * sr)
            g = float(np.clip(rms(y[a0:a1]) / rms(z[a0:a1]), 10 ** (-4 / 20), 10 ** (4 / 20)))
            c0 = int((s - PAD) * sr); c1 = len(z) if i == n - 1 else int((e + PAD) * sr)
            clip = np.clip(z[c0:c1] * g, -1, 1)
            fn = f'w{i:02d}_t{t+1}.mp3'; wr(os.path.join(OUT, aid, fn), clip, sr)
            takes.append({'file': fn, 'it': wl, 'en': L['wrong'][t]['en'], 'start_ms': round((s - PAD) * 1000), 'end_ms': round(c1 / sr * 1000),
                          'to_end': i == n - 1, 'gain_db': round(20 * np.log10(g), 2), 'kind': v['kind'], 'scribe_recall': rec, 'scribe_heard': v['heard']})
        o = ON['onsets'][aid][i]
        lines.append({'i': i, 'it': L['it'], 'en': L['en'], 'who': L['who'], **({'lane': L['lane']} if 'lane' in L else {}), 's_ms': round(s * 1000), 'e_ms': round(e * 1000),
                      'onset_ms': o['onset_ms'], 'onset_src': o['src'], 'takes': takes})
    meta = {k: a[k] for k in ('id', 'title', 'source', 'intro_ms', 'line_ms', 'outro_ms', 'flight_ms', 'singers')}
    meta['source_ref'] = ACTS['sources'][a['source']]; meta['duration_ms'] = round(len(y) / sr * 1000); meta['orig'] = 'orig.mp3'; meta['lines'] = lines
    meta['seed'] = int(name.split('_')[1]); meta['song_id'] = json.load(open(os.path.join(R, name + '.json')))['song_id']
    json.dump(meta, open(os.path.join(DATA, aid + '.json'), 'w'), ensure_ascii=False, indent=1)
    summary[aid] = {'lines': n, 'takes': sum(1 for l in lines for t in l['takes'] if t), 'missing': [(l['i'], j + 1) for l in lines for j, t in enumerate(l['takes']) if not t]}
sp = os.path.join(RAW, 'build_summary.json'); old = json.load(open(sp)) if os.path.exists(sp) else {}; old.update(summary); json.dump(old, open(sp, 'w'), indent=1)
print(json.dumps(summary))
