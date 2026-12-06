import json, glob, os, subprocess, numpy as np, librosa
SR = 22050
def load(p):
    if p.endswith('.webm'):
        w = p[:-5] + '.wav'
        if not os.path.exists(w): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', p, '-ac', '1', '-ar', str(SR), w], check=True)
        p = w
    y, _ = librosa.load(p, sr=SR, mono=True); return y
def mel(y): return librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=SR, n_fft=2048, hop_length=256, n_mels=96) + 1e-10)
def corr(a, b):
    n = min(a.shape[1], b.shape[1]); a, b = a[:, :n].ravel(), b[:, :n].ravel(); return float(np.corrcoef(a, b)[0, 1])
out = []
for mp in sorted(glob.glob('rec/act*_*.json')):
    m = json.load(open(mp)); d = json.load(open(m['act'] + '.json'))
    rec = load(mp[:-5] + '.webm'); orig = load('audio/%s/orig.mp3' % m['act'])
    # rec time = song time - offset + lag; find lag by onset-envelope cross-correlation over the intro
    e1 = librosa.onset.onset_strength(y=rec[:int(SR * 12)], sr=SR, hop_length=64)
    e0 = librosa.onset.onset_strength(y=orig[:int(SR * 10)], sr=SR, hop_length=64)
    base = -m['offset']; best = None
    for lag in np.arange(-0.25, 0.25, 64 / SR):
        k = int(round((base + lag) * SR / 64))
        if k < 0: continue
        seg = e1[k:k + len(e0)]
        if len(seg) < len(e0): continue
        c = float(np.corrcoef(seg, e0)[0, 1])
        if best is None or c > best[0]: best = (c, lag)
    shift = base + best[1]
    for L in m['lines']:
        Ld = d['lines'][L['i']]; s, e = Ld['s_ms'] / 1000, Ld['e_ms'] / 1000; on = Ld['onset_ms'] / 1000
        a0, a1 = max(on, s + 0.25), e - 0.1
        r = rec[int((a0 + shift) * SR):int((a1 + shift) * SR)]; o = orig[int(a0 * SR):int(a1 * SR)]
        row = {'act': m['act'], 'line': L['i'], 'state': L['state'], 'corr_orig': round(corr(mel(r), mel(o)), 3)}
        tk = L['take'] or next((t['file'] for t in Ld['takes'] if t), None)
        if tk:
            t = next(t for t in Ld['takes'] if t and t['file'] == tk); z = load('audio/%s/%s' % (m['act'], tk)); st = t['start_ms'] / 1000
            zz = z[int((a0 - st) * SR):int((a1 - st) * SR)]; row['corr_take'] = round(corr(mel(r), mel(zz)), 3); row['take'] = tk
        row['ok'] = (row.get('corr_take', -1) > row['corr_orig']) if L['state'] == 'miss' else (row['corr_orig'] > row.get('corr_take', -1))
        out.append(row)
    print(m['act'], 'lag', round(best[1] * 1000, 1), 'ms, env corr', round(best[0], 3))
json.dump(out, open('path_check.json', 'w'), indent=1)
for k in ('hit', 'miss'):
    xs = [o for o in out if o['state'] == k]; print(k, sum(o['ok'] for o in xs), '/', len(xs), 'mean corr orig', round(np.mean([o['corr_orig'] for o in xs]), 3), 'take', round(np.mean([o.get('corr_take', np.nan) for o in xs if 'corr_take' in o]), 3))
for o in out:
    if not o['ok']: print('FAIL', o)
