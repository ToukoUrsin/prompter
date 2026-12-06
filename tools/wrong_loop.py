"""Screen wrong takes until Scribe hears each wrong line (recall >= 0.6) or 5 takes are spent.
Run: ELEVENLABS_API_KEY=... PROMPTER_RAW=... python3 tools/wrong_loop.py ACT ORIG_NAME
Take 1 inpaints (the last line re-renders); a line:tier that Eleven Music refused to inpaint is re-rendered with the same seed (RR=1)."""
import os, sys, json, subprocess
D = os.path.dirname(os.path.abspath(__file__)); RAW = os.environ.get('PROMPTER_RAW', 'content-raw')
aid, name = sys.argv[1], sys.argv[2]
A = next(a for a in json.load(open(os.path.join(D, 'acts.json')))['acts'] if a['id'] == aid); n = len(A['lines'])
sp = os.path.join(RAW, aid, 'wrong_scores.json')
def scores(): return json.load(open(sp)) if os.path.exists(sp) else {}
def best():
    b = {}
    for k, v in scores().items():
        key = (v['line'], v['tier'])
        if v['wrong'] != A['lines'][v['line']]['wrong'][v['tier'] - 1]['it']: continue
        b[key] = max(b.get(key, 0), v['recall_wrong'])
    return b
def run(take, todo, rr=False):
    if not todo: return
    env = dict(os.environ); env.pop('RR', None)
    if rr: env['RR'] = '1'
    subprocess.run([sys.executable, os.path.join(D, 'gen.py'), 'wrong', aid, name, str(take)] + [f'{i}:{t}' for i, t in todo], env=env, check=False)
allj = [(i, t) for i in range(n) for t in (1, 2, 3)]
for take in range(1, 6):
    b = best(); done = {k for k, v in scores().items() if v.get('take') == take}
    todo = [j for j in allj if b.get(j, -1) < 0.6]
    print('take', take, 'todo', len(todo), flush=True)
    if not todo: break
    run(take, todo)
    if take == 1:
        b = best(); refused = [j for j in todo if j not in b]
        print('refused or failed on take 1:', len(refused), flush=True)
        run(1, refused, rr=True)
b = best(); print(json.dumps({'kept': sum(1 for j in allj if b.get(j, 0) >= 0.6), 'of': len(allj), 'missing': [j for j in allj if b.get(j, 0) < 0.6]}))
