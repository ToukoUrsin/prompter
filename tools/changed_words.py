"""Changed-word check on the chosen wrong takes: flags a take when Scribe heard the original word(s) closer than the changed word(s), or the changed words weakly (similarity < 0.5).
Run: PROMPTER_RAW=... python3 tools/changed_words.py"""
import json, os, sys, re, unicodedata
RAW=os.environ.get('PROMPTER_RAW', 'content-raw')
def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.findall(r"[a-z]+", s)
def match(a, b):
    if a == b: return True
    if min(len(a), len(b)) >= 4 and (a.startswith(b) or b.startswith(a)): return True
    return False
def changed(orig, wrong):
    o = norm(orig); out = []
    for w in norm(wrong):
        if w in o: o.remove(w)
        else: out.append(w)
    return out
def crec(orig, wrong, heard):
    c = changed(orig, wrong); h = heard.split()
    if not c: return None
    return sum(1 for w in c if any(match(w, x) for x in h)) / len(c)

from difflib import SequenceMatcher as SM
def r(a,b): return SM(None,a,b).ratio()
FILL = {'ehm','e','uhm','mm'}
def onlyorig(orig, wrong):
    w = norm(wrong); out=[]
    for x in norm(orig):
        if x in w: w.remove(x)
        else: out.append(x)
    return out
def flag(orig, wrong, heard):
    c = [x for x in changed(orig, wrong) if x not in FILL]; h = heard.split(); o = onlyorig(orig, wrong)
    if not c or not h: return False, None
    cs = sum(max(r(x, y) for y in h) for x in c)/len(c)
    os_ = sum(max(r(x, y) for y in h) for x in o)/len(o) if o else 0
    return (os_ > cs and os_ >= 0.75) or cs < 0.5, (round(cs,2), round(os_,2))
ACTS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'acts.json')))['acts']
out = {'flag':[], 'swap':[], 'drop':[]}
for a in ACTS:
    sc = json.load(open(os.path.join(RAW, a['id'], 'wrong_scores.json')))
    for i, L in enumerate(a['lines']):
        for t in range(3):
            wl = L['wrong'][t]['it']
            c = sorted([(v['recall_wrong'], k, v) for k, v in sc.items() if v['line']==i and v['tier']==t+1 and v['wrong']==wl], key=lambda z:-z[0])
            if not c or c[0][0] < 0.6: continue
            f, s = flag(L['it'], wl, c[0][2]['heard'])
            if not f: continue
            alt = [k for rw,k,v in c[1:] if rw >= 0.6 and not flag(L['it'], wl, v['heard'])[0]]
            row = (a['id'], i, t+1, wl, c[0][2]['heard'], s, alt[:1])
            out['flag'].append(row); (out['swap'] if alt else out['drop']).append(row)
print(len(out['flag']), len(out['swap']), len(out['drop']))
for r_ in out['flag']: print(r_)
