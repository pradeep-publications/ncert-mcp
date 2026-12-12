# Flag chapters whose extracted text is not readable English (broken font encodings,
# letter-shifted text, blank text layers). Prints the share of common English words.
# Usage: python3 -I scripts/local/textcheck.py [threshold]
import glob, json, re, sys, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
COMMON = set('the of and to in is a that for are as be by this with which on it from or an at'.split())
th = float(sys.argv[1]) if len(sys.argv) > 1 else 18.0
for f in sorted(glob.glob(os.path.join(ROOT, 'data/work/chunks/*.json'))):
    c = json.load(open(f))
    words = re.findall(r'[A-Za-z]+', ' '.join(c['chunks']).lower())
    common = sum(w in COMMON for w in words) / max(1, len(words)) * 100
    bad = [i for i, x in enumerate(c['chunks'])
           if (lambda ws: sum(w in COMMON for w in ws) / max(1, len(ws)) * 100)(re.findall(r'[A-Za-z]+', x.lower())) < 8]
    flag = 'BAD ' if common < th or len(bad) > len(c['chunks']) * 0.2 else 'ok  '
    if flag == 'BAD ' or '-v' in sys.argv: print(f'{flag}{os.path.basename(f)} common-word% {common:.1f}  low chunks {len(bad)}/{len(c["chunks"])}')
