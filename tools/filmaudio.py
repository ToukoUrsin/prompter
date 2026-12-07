"""Rebuild the sound of a film-mode capture (?film=1) from the game's sound log.

The page runs the real game silently on the capture's virtual clock and logs every sound it would play (web/game.js flog):
act starts, take switches (with the same 40 ms equal-power crossfades and merges as scheduleWrong), sound effects
(through the 0.55 effects bus) and encore clips. This script mixes the same files at the same times.

usage: filmaudio.py SHOT.json SITE_ROOT OUT.wav [ENCORE_BASE_URL]
  SHOT.json is the capture json (marks[label=go], dumps.film = {log, mark}); SITE_ROOT is web/ (audio/...).
"""
import json, sys, os, math, urllib.request, tempfile
import numpy as np, soundfile as sf

SR, XF, FX = 44100, 0.04, 0.55
shot = json.load(open(sys.argv[1])); site = sys.argv[2]; out = sys.argv[3]
enc_base = sys.argv[4] if len(sys.argv) > 4 else None
film = json.loads(shot['dumps']['film']); log, mark_perf = film['log'], film['mark']
go_t = [m['t'] for m in shot['marks'] if m['label'] == 'go'][0]
dur = shot['duration']
vt = lambda perf: go_t + (perf - mark_perf)          # virtual perf seconds -> video seconds
N = int(math.ceil(dur * SR)) + SR
mix = np.zeros((N, 2), np.float32)
cache = {}
def load(f):
    if f in cache: return cache[f]
    p = os.path.join(site, f)
    if not os.path.exists(p) and enc_base:
        p = os.path.join(tempfile.gettempdir(), os.path.basename(f)); urllib.request.urlretrieve(enc_base.rstrip('/') + '/' + f, p)
    a, sr = sf.read(p, dtype='float32', always_2d=True)
    if a.shape[1] == 1: a = np.repeat(a, 2, 1)
    if sr != SR:
        x = np.arange(0, len(a) * SR / sr) * sr / SR
        a = np.stack([np.interp(x, np.arange(len(a)), a[:, c]) for c in range(2)], 1).astype(np.float32)
    cache[f] = a; return a
def place(buf, t_video, gain=1.0, env=None):
    """add buf (already cut) at video time t_video; env optional per-sample gain"""
    i0 = int(round(t_video * SR)); b = buf
    if i0 < 0: b = b[-i0:]; env = env[-i0:] if env is not None else None; i0 = 0
    n = min(len(b), N - i0)
    if n <= 0: return
    seg = b[:n] * gain
    if env is not None: seg = seg * env[:n, None]
    mix[i0:i0 + n] += seg

# ---- acts: owners over time with equal-power crossfades ----
acts = [e for e in log if e['kind'] == 'act']
for k, A in enumerate(acts):
    nxt = acts[k + 1]['perf'] if k + 1 < len(acts) else None
    stops = [e['perf'] for e in log if e['kind'] == 'stop' and e['perf'] > A['perf'] and (nxt is None or e['perf'] <= nxt)]
    stop = stops[0] if stops else None
    takes = [e for e in log if e['kind'] == 'take' and e['perf'] >= A['perf'] and (stop is None or e['perf'] < stop)]
    sw_list = []          # (time_perf, owner) ; owner -1 = orig
    prev = None
    for j, tk in enumerate(takes):
        merged = prev is not None and prev['back'] is not None and tk['sw'] < prev['back'] + XF + 0.005
        if merged: sw_list = [s for s in sw_list if not (s[1] == -1 and abs(s[0] - prev['back']) < 1e-6)]
        sw_list.append((tk['sw'], j))
        if tk['back'] is not None: sw_list.append((tk['back'], -1))
        prev = tk
    sw_list.sort()
    start_perf = A['at'] + A['from']
    end_perf = stop if stop is not None else A['at'] + len(load(A['file'])) / SR
    t = np.arange(int(round(vt(start_perf) * SR)), int(round(vt(end_perf) * SR))) / SR   # video seconds
    if len(t) == 0: continue
    perf = t - go_t + mark_perf
    owners = [(-1e9, -1)] + sw_list
    gains = {o: np.zeros(len(t), np.float32) for o in [-1] + list(range(len(takes)))}
    for i, (ts, o) in enumerate(owners):
        te = owners[i + 1][0] if i + 1 < len(owners) else 1e9
        prev_o = owners[i - 1][1] if i > 0 else None
        m = (perf >= ts) & (perf < te)
        gains[o][m] = 1.0
        if prev_o is not None:
            x = np.clip((perf - ts) / XF, 0, 1); fm = (perf >= ts) & (perf < ts + XF)
            gains[o][fm] = np.sin(x[fm] * math.pi / 2)
            gains[prev_o][fm] = np.maximum(gains[prev_o][fm], np.cos(x[fm] * math.pi / 2))
    def src(f, buf_zero_perf):
        b = load(f); idx = np.round((perf - buf_zero_perf) * SR).astype(int); ok = (idx >= 0) & (idx < len(b))
        y = np.zeros((len(t), 2), np.float32); y[ok] = b[idx[ok]]; return y
    y = src(A['file'], A['at']) * gains[-1][:, None]
    for j, tk in enumerate(takes): y += src(tk['file'], tk['start']) * gains[j][:, None]
    i0 = int(round(vt(start_perf) * SR)); n = min(len(y), N - i0); mix[i0:i0 + n] += y[:n]

for e in log:
    if e['kind'] == 'sfx':
        b = load('audio/sfx/' + e['name'] + '.mp3')
        if abs(e.get('rate', 1) - 1) > 1e-3:
            x = np.arange(0, len(b) - 1, e['rate']); b = np.stack([np.interp(x, np.arange(len(b)), b[:, c]) for c in range(2)], 1).astype(np.float32)
        place(b, vt(e['at']), e['gain'] * FX)
    elif e['kind'] == 'clip':
        b = load(e['file']); a0 = int(e['from'] * SR); b = b[a0:a0 + int(e['dur'] * SR)]
        place(b, vt(e['at']))
# ---- syllable-miss dips (game.js dip(): master lowpass 20 kHz -> 600 Hz in 30 ms, back to 20 kHz by 420 ms) ----
for e in log:
    if e['kind'] != 'dip': continue
    i0 = int(round(vt(e['perf']) * SR)); n = int(0.45 * SR)
    if i0 < 0 or i0 >= N: continue
    seg = mix[i0:i0 + n]; tt = np.arange(len(seg)) / SR
    fc = np.where(tt < 0.03, 20000 * (600 / 20000) ** (tt / 0.03), 600 * (20000 / 600) ** (np.clip(tt - 0.03, 0, 0.39) / 0.39))
    a = 1 - np.exp(-2 * math.pi * fc / SR); y = np.zeros_like(seg); prev = seg[0].copy()
    for k in range(len(seg)):
        prev = prev + a[k] * (seg[k] - prev); y[k] = prev
    mix[i0:i0 + len(seg)] = y
mix = mix[:int(dur * SR)]
pk = float(np.abs(mix).max())
if pk > 0.99: mix *= 0.99 / pk
sf.write(out, mix, SR, subtype='PCM_16')
json.dump({'events': len(log), 'acts': len(acts), 'peak_before': pk, 'dur': dur}, open(out + '.json', 'w'))
print(out, len(log), 'events, peak', round(pk, 3))
