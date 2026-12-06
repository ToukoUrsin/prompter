"""Content pipeline for The Prompter (Eleven Music v2.5).
Run: ELEVENLABS_API_KEY=... python3 tools/gen.py STEP ACT [args]
Steps: sub | orig ACT SEED.. | stems ACT NAME | scribe ACT NAME.. | align ACT NAME | wrong ACT NAME [take] [lines..]
Raw renders go to $PROMPTER_RAW/<act>/ (outside the repo)."""
import os, sys, json, email, time, io, zipfile, requests, threading, unicodedata, re
from concurrent.futures import ThreadPoolExecutor
K = os.environ['ELEVENLABS_API_KEY']; H = {'xi-api-key': K}; API = 'https://api.elevenlabs.io'
D = os.path.dirname(os.path.abspath(__file__))
RAW = os.environ.get('PROMPTER_RAW', 'content-raw')
ACTS = json.load(open(os.path.join(D, 'acts.json')))
LOCK = threading.Lock()
def log(rec):
    with LOCK:
        os.makedirs(RAW, exist_ok=True)
        with open(os.path.join(RAW, 'calls.jsonl'), 'a') as f: f.write(json.dumps(rec, ensure_ascii=False) + '\n')

def post(*a, **k):
    for i in range(10):
        for f in (k.get('files') or {}).values():
            if hasattr(f, 'seek'): f.seek(0)
        r = requests.post(*a, **k)
        if r.status_code not in (429, 500, 502, 503, 504): return r
        time.sleep(10 + 10 * i)
    return r

BASE_NEG = ['pop', 'drums', 'synth', 'rap', 'electronic', 'musical theatre belting', 'autotune']
VOICE = {
 'soprano': (['solo operatic soprano', 'female voice', 'bel canto', 'Italian diction', 'classical orchestra accompaniment'], ['male voice', 'choir']),
 'baritone': (['solo operatic baritone', 'male voice', 'bel canto', 'Italian diction', 'classical orchestra accompaniment'], ['female voice', 'soprano', 'choir']),
 'mezzo': (['solo operatic mezzo-soprano', 'female voice', 'bel canto coloratura', 'Italian diction', 'classical orchestra accompaniment'], ['male voice', 'choir']),
 'bass': (['solo operatic bass-baritone', 'male voice', 'basso buffo, quick comic patter', 'Italian diction', 'classical orchestra accompaniment'], ['female voice', 'soprano', 'choir']),
 'tenor': (['solo operatic tenor', 'male voice', 'bel canto', 'Italian diction', 'classical orchestra accompaniment'], ['female voice', 'soprano', 'choir']),
 'duet': (['baritone and soprano singing together', 'opera duet in harmony', 'Italian diction', 'classical orchestra accompaniment'], ['choir']),
 'tutti': (['tenor and soprano with opera chorus singing together', 'festive ensemble', 'Italian diction', 'full orchestra'], []),
}
def act(aid): return next(a for a in ACTS['acts'] if a['id'] == aid)
def lms(a, i): return a['lines'][i].get('ms', a['line_ms'])
def total(a): return a['intro_ms'] + sum(lms(a, j) for j in range(len(a['lines']))) + a['outro_ms']
def rng(a, i): s = a['intro_ms'] + sum(lms(a, j) for j in range(i)); return s, s + lms(a, i)
def line_chunk(a, i, text, improvised=False):
    L = a['lines'][i]; sg = a['singers'][L['who']]; pos, neg = VOICE[sg['voice']]
    hdr = f"[Line {i+1}, {sg['name']}{', forgetting the words' if improvised else ''}]"
    return {'text': f'{hdr}\n{text}', 'duration_ms': lms(a, i), 'positive_styles': pos + a['style'][:2],
            'negative_styles': BASE_NEG + neg, 'context_adherence': 'high'}
def plan(a, lines):
    ch = [{'text': '[Instrumental Intro]\n{orchestra only, nobody sings}', 'duration_ms': a['intro_ms'],
           'positive_styles': a['style'] + ['instrumental'], 'negative_styles': BASE_NEG + ['vocals', 'singing', 'humming', 'vocalise', 'choir']}]
    ch += [line_chunk(a, i, l) for i, l in enumerate(lines)]
    ch.append({'text': '[Outro]\n{orchestra closes, final cadence}', 'duration_ms': a['outro_ms'], 'positive_styles': a['style'][:3] + ['final cadence', 'instrumental'], 'negative_styles': BASE_NEG + ['vocals']})
    return {'chunks': ch}

def parse_multipart(r, out_audio):
    msg = email.message_from_bytes(b'Content-Type: ' + r.headers['content-type'].encode() + b'\r\n\r\n' + r.content)
    meta = {}
    for part in msg.walk():
        t = part.get_content_type()
        if t == 'application/json': meta = json.loads(part.get_payload(decode=True))
        elif t.startswith('audio/'): open(out_audio, 'wb').write(part.get_payload(decode=True))
    return meta

def compose(R, pl, name, store=False, seed=None):
    jp = os.path.join(R, name + '.json')
    if os.path.exists(jp): return json.load(open(jp))
    body = {'composition_plan': pl, 'model_id': 'music_v2_5', 'with_timestamps': True}
    if store: body['store_for_inpainting'] = True
    if seed is not None: body['seed'] = seed
    json.dump(pl, open(os.path.join(R, 'plan_' + name + '.json'), 'w'), ensure_ascii=False, indent=1)
    t = time.time()
    r = post(API + '/v1/music/detailed?output_format=mp3_44100_192', headers=H, json=body, timeout=900)
    log({'t': time.time(), 'kind': 'compose', 'name': name, 'status': r.status_code, 'secs': round(time.time() - t, 1), 'store': store, 'seed': seed})
    if r.status_code != 200:
        print('FAIL', name, r.status_code, r.text[:600], flush=True); return None
    m = parse_multipart(r, os.path.join(R, name + '.mp3'))
    m['song_id'] = r.headers.get('song-id'); m['_secs'] = round(time.time() - t, 1); m['_seed'] = seed
    json.dump(m, open(jp, 'w'), ensure_ascii=False, indent=1)
    print(name, 'ok', m['_secs'], 's', m['song_id'], flush=True); return m

def sub():
    d = requests.get(API + '/v1/user/subscription', headers=H, timeout=60).json()
    out = {k: d.get(k) for k in ('tier', 'character_count', 'character_limit', 'status')}
    out['left_pct'] = round(100 * (1 - out['character_count'] / out['character_limit']), 2)
    out['t'] = time.time(); log({'kind': 'sub', **out}); print(json.dumps(out)); return out

def stems(R, name):
    if os.path.exists(os.path.join(R, name + '_vocals.mp3')): return
    with open(os.path.join(R, name + '.mp3'), 'rb') as f:
        r = post(API + '/v1/music/stem-separation', headers=H, files={'file': f}, data={'stem_variation_id': 'two_stems_v1'}, timeout=900)
    log({'t': time.time(), 'kind': 'stems', 'name': name, 'status': r.status_code})
    if r.status_code != 200: raise SystemExit(f'stems {r.status_code}: {r.text[:800]}')
    z = zipfile.ZipFile(io.BytesIO(r.content))
    for n in z.namelist():
        b = os.path.basename(n).lower(); kind = 'vocals' if 'vocal' in b else 'instrumental'
        open(os.path.join(R, f'{name}_{kind}.mp3'), 'wb').write(z.read(n))
    print('stems', name, z.namelist(), flush=True)

def scribe(path, outname):
    if os.path.exists(outname): return json.load(open(outname))
    with open(path, 'rb') as f:
        r = post(API + '/v1/speech-to-text', headers=H, files={'file': f}, data={'model_id': 'scribe_v2', 'language_code': 'it', 'timestamps_granularity': 'word', 'tag_audio_events': 'false'}, timeout=900)
    log({'t': time.time(), 'kind': 'scribe', 'name': os.path.basename(path), 'status': r.status_code})
    if r.status_code != 200: print('scribe fail', path, r.status_code, r.text[:300], flush=True); return None
    d = r.json(); json.dump(d, open(outname, 'w'), ensure_ascii=False); return d

def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.findall(r"[a-z]+", s)
def recall(ref, words):
    """in-order word recall (LCS / len(ref))"""
    r, h = norm(ref), words
    dp = [[0] * (len(h) + 1) for _ in range(len(r) + 1)]
    for i in range(len(r)):
        for j in range(len(h)): dp[i+1][j+1] = dp[i][j] + 1 if r[i] == h[j] else max(dp[i][j+1], dp[i+1][j])
    return dp[len(r)][len(h)] / max(1, len(r))
def words_in(sc, s, e):
    out = []
    for w in sc.get('words', []):
        if w.get('type', 'word') != 'word': continue
        if s / 1000 - 0.25 <= w['start'] <= e / 1000 + 0.25: out += norm(w['text'])
    return out

def align(R, a, name):
    out = os.path.join(R, name + '_fa.json')
    if os.path.exists(out): return json.load(open(out))
    text = '\n'.join(L['it'] for L in a['lines'])
    with open(os.path.join(R, name + '_vocals.mp3'), 'rb') as f:
        r = post(API + '/v1/forced-alignment', headers=H, files={'file': f}, data={'text': text}, timeout=900)
    log({'t': time.time(), 'kind': 'align', 'name': name, 'status': r.status_code})
    if r.status_code != 200: raise SystemExit(f'align {r.status_code}: {r.text[:800]}')
    d = r.json(); json.dump(d, open(out, 'w'), ensure_ascii=False); print('align loss', d.get('loss')); return d

if __name__ == '__main__':
    step = sys.argv[1]
    if step == 'sub': sub(); sys.exit()
    a = act(sys.argv[2]); R = os.path.join(RAW, a['id']); os.makedirs(R, exist_ok=True); args = sys.argv[3:]
    if step == 'orig':
        with ThreadPoolExecutor(4) as ex:
            list(ex.map(lambda sd: compose(R, plan(a, [L['it'] for L in a['lines']]), f'orig_{sd}', store=True, seed=int(sd)), args))
    elif step == 'stems':
        with ThreadPoolExecutor(4) as ex: list(ex.map(lambda n: stems(R, n), args))
    elif step == 'scribe':
        # scribe the vocal stem (if any) else the mix, then per-line recall of the real lines
        res = {}
        def go(n):
            src = os.path.join(R, n + '_vocals.mp3')
            if not os.path.exists(src): src = os.path.join(R, n + '.mp3')
            return n, scribe(src, os.path.join(R, n + '_scribe.json'))
        with ThreadPoolExecutor(4) as ex:
            for n, sc in ex.map(go, args):
                rec = [round(recall(L['it'], words_in(sc, *rng(a, i))), 2) for i, L in enumerate(a['lines'])]
                res[n] = {'per_line': rec, 'mean': round(sum(rec) / len(rec), 3)}
                print(n, res[n], flush=True)
        json.dump(res, open(os.path.join(R, 'orig_scores.json'), 'w'), indent=1)
    elif step == 'align': align(R, a, args[0])
    elif step == 'wrong':
        name = args[0]; take = int(args[1]) if len(args) > 1 else 1
        only = args[2:]  # line numbers (all three tiers) or line:tier pairs, 0-based line, 1-based tier
        om = json.load(open(os.path.join(R, name + '.json'))); src = om['song_id']; T = total(a); n = len(a['lines'])
        jobs = [(i, t) for i in range(n) for t in range(3) if not only or str(i) in only or f'{i}:{t+1}' in only]
        def go(job):
            i, t = job; L = a['lines'][i]; wl = L['wrong'][t]['it']; s, e = rng(a, i); nm = f'w{i:02d}_t{t+1}_k{take}'
            if (i == n - 1 and take == 1) or os.environ.get('RR'):
                lines = [x['it'] for x in a['lines']]; lines[i] = wl
                pl = plan(a, lines)
                if take == 3: pl['chunks'][1 + i] = line_chunk(a, i, wl, True)
                m = compose(R, pl, nm, seed=om['_seed']); kind = 'rerender'
            else:
                pl = {'chunks': [{'song_id': src, 'range': {'start_ms': 0, 'end_ms': s}}, line_chunk(a, i, wl, take != 3),
                                 {'song_id': src, 'range': {'start_ms': e, 'end_ms': T}}]}
                m = compose(R, pl, nm); kind = 'inpaint'
            if not m: return nm, None
            sc = scribe(os.path.join(R, nm + '.mp3'), os.path.join(R, nm + '_scribe.json'))
            hw = words_in(sc, s, e) if sc else []
            return nm, {'line': i, 'tier': t + 1, 'take': take, 'kind': kind, 'wrong': wl, 'recall_wrong': round(recall(wl, hw), 2),
                        'recall_orig': round(recall(L['it'], hw), 2), 'heard': ' '.join(hw), 'secs': m.get('_secs')}
        sp = os.path.join(R, 'wrong_scores.json'); res = json.load(open(sp)) if os.path.exists(sp) else {}
        with ThreadPoolExecutor(4) as ex:
            for nm, v in ex.map(go, jobs):
                if v: res[nm] = v; print(nm, v['recall_wrong'], v['heard'], flush=True)
                json.dump(res, open(sp, 'w'), ensure_ascii=False, indent=1)
