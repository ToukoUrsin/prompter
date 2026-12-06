"""Every number in the README, the submission text and the film captions must come from numbers.json (or be a date/year/act label listed here).
usage: checknums.py numbers.json FILE... ; exit 1 on any unbacked number."""
import json, re, sys
ALLOW = {'1786', '1787', '1853', '1', '2', '3', '5', '0', '2026', '2027'}   # libretto years, act/step labels, MIT years
nums = json.load(open(sys.argv[1]))
have = set()
def walk(v):
    if isinstance(v, dict): [walk(x) for x in v.values()]
    elif isinstance(v, list): [walk(x) for x in v]
    elif isinstance(v, (int, float)) and not isinstance(v, bool): have.update({repr(v), str(v), ('%g' % v)}); have.update(re.findall(r'\d+(?:\.\d+)?', str(v)))
    elif isinstance(v, str): have.update(re.findall(r'\d+(?:\.\d+)?', v))
walk(nums)
for x in list(have):                    # 0.9745 also backs 0.974 / 0.97 (rounded)
    if '.' in x:
        for d in range(1, len(x.split('.')[1])): have.add(('%.' + str(d) + 'f') % float(x))
bad = []
for f in sys.argv[2:]:
    t = open(f).read()
    t = re.sub(r'https?://\S+', '', t); t = re.sub(r'hk-season-2', '', t)
    for m in re.finditer(r'(?<![\w.])\d+(?:\.\d+)?', t):
        n = m.group(0)
        if n not in have and n not in ALLOW and not ('.' in n and n.rstrip('0').rstrip('.') in have): bad.append((f, n, t[max(0, m.start() - 40):m.end() + 20].replace('\n', ' ')))
for b in bad: print('UNBACKED', *b, sep=' | ')
print('checknums:', 'FAIL' if bad else 'ok', len(bad), 'unbacked')
sys.exit(1 if bad else 0)
