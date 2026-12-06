"""ElevenLabs sound effects for The Prompter. ELEVENLABS_API_KEY=... python3 tools/sfx.py"""
import os, json, requests, time
from concurrent.futures import ThreadPoolExecutor
K = os.environ['ELEVENLABS_API_KEY']; D = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(D), 'web', 'audio', 'sfx'); os.makedirs(OUT, exist_ok=True)
SFX = {
 'whisper': ('a single soft quick theatrical whisper, a prompter hissing a cue word, close and dry, no music', 0.7),
 'laugh_small': ('small opera house audience chuckling briefly, warm indoor theatre, no music', 2.0),
 'laugh_big': ('opera house audience bursting into big warm laughter, indoor theatre, no music', 3.0),
 'gasp': ('theatre audience gasps in surprise, indoor, no music', 1.2),
 'applause': ('enthusiastic opera house applause with a few bravo shouts, indoor, no music', 6.0),
 'applause_polite': ('polite scattered applause in a theatre, indoor, no music', 4.0),
 'baton': ('conductor taps a wooden baton on a music stand three times, dry, no music', 1.6),
 'page': ('a single old paper page turning, close, dry', 0.6),
 'shh': ('one audience member hisses shhh in a quiet theatre', 0.8),
 'murmur': ('quiet opera house audience murmuring before the show, indoor, no music', 8.0),
}
def go(item):
    k, (text, dur) = item; p = os.path.join(OUT, k + '.mp3')
    if os.path.exists(p): return k, 'cached'
    for i in range(6):
        r = requests.post('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', headers={'xi-api-key': K}, json={'text': text, 'duration_seconds': dur, 'prompt_influence': 0.6}, timeout=300)
        if r.status_code == 200: open(p, 'wb').write(r.content); return k, len(r.content)
        if r.status_code in (429, 500, 502, 503): time.sleep(8 + 8 * i); continue
        return k, f'{r.status_code} {r.text[:200]}'
with ThreadPoolExecutor(4) as ex: print(json.dumps(dict(ex.map(go, SFX.items()))))
