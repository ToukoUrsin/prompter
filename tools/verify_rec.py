"""Check a recording of the game's own output: did the singer sing what the game says she sang?
ELEVENLABS_API_KEY=... python3 tools/verify_rec.py REC_DIR"""
import os, sys, json, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import scribe, norm, recall, ACTS, lms
D = sys.argv[1]; out = []
for mp in sorted(glob.glob(os.path.join(D, '*.json'))):
    if mp.endswith('_scribe.json') or mp.endswith('verify.json'): continue
    m = json.load(open(mp)); a = next(x for x in ACTS['acts'] if x['id'] == m['act'])
    sc = scribe(mp[:-5] + '.webm', mp[:-5] + '_scribe.json')
    words = [(w['start'] + m['offset'], norm(w['text'])) for w in sc['words'] if w.get('type', 'word') == 'word']
    for L in m['lines']:
        i = L['i']; s = (a['intro_ms'] + sum(lms(a, j) for j in range(i))) / 1000; e = s + lms(a, i) / 1000
        heard = [x for t, ws in words if s - 0.25 <= t <= e + 0.25 for x in ws]
        real = a['lines'][i]['it']; sung = L['sung']
        dist_sung = [w for w in norm(sung) if w not in set(norm(real))] if L['state'] == 'miss' else norm(sung)
        dist_real = [w for w in norm(real) if w not in set(norm(sung))] if L['state'] == 'miss' else []
        r_s = recall(' '.join(dist_sung), heard) if dist_sung else None
        r_r = recall(' '.join(dist_real), heard) if dist_real else None
        ok = (r_s is not None and r_s >= 0.5 and (r_r is None or r_r < r_s))
        out.append({'act': m['act'], 'line': i, 'state': L['state'], 'tier': L['tier'], 'sung': sung, 'heard': ' '.join(heard), 'recall_sung_distinct': r_s, 'recall_real_distinct': r_r, 'ok': ok})
json.dump(out, open(os.path.join(D, 'verify.json'), 'w'), ensure_ascii=False, indent=1)
for k in ('hit', 'miss'):
    xs = [o for o in out if o['state'] == k]; print(k, sum(o['ok'] for o in xs), '/', len(xs))
for o in out:
    if not o['ok']: print('FAIL', o['act'], o['line'], o['state'], repr(o['sung']), '| heard:', o['heard'], o['recall_sung_distinct'], o['recall_real_distinct'])
