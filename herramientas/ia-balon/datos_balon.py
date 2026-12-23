"""Conjunto de entrenamiento: candidatos de las imágenes CC BY (con balón marcado) y de tu partido."""
import os, sys, json, glob, random, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidatos import candidatos, respuesta
from parches import parches
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
random.seed(1)
X, Y, ORIGEN, P = [], [], [], []

def añadir(img, cands, etiquetas, origen):
    if not cands: return
    P.append(parches(img, cands)); Y.extend(etiquetas); ORIGEN.extend([origen] * len(cands))

# 1) Imágenes CC BY (tele): positivos = candidato a ≤ 6 px del centro de un balón marcado.
for parte in ('train', 'valid'):
    d = json.load(open(f'{S}ia/datos/naimur/{parte}/_annotations.coco.json'))
    cats = {c['id']: c['name'] for c in d['categories']}
    balones = {}
    for a in d['annotations']:
        if cats[a['category_id']] == 'football':
            x, y, w, h = a['bbox']; balones.setdefault(a['image_id'], []).append((x + w / 2, y + h / 2))
    for im in d['images']:
        img = cv2.imread(f"{S}ia/datos/naimur/{parte}/{im['file_name']}")
        if img is None: continue
        c = candidatos(img, max_n=400)
        bs = balones.get(im['id'], [])
        et = [int(any(abs(k['x'] - bx) <= 6 and abs(k['y'] - by) <= 6 for bx, by in bs)) for k in c]
        neg = [i for i, e in enumerate(et) if not e]; pos = [i for i, e in enumerate(et) if e]
        sel = pos + random.sample(neg, min(len(neg), 40))
        añadir(img, [c[i] for i in sel], [et[i] for i in sel], 'tele')

# 2) Tu partido: imágenes al azar lejos de los 32 momentos del examen; todos sus candidatos como
#    negativos (alguno será el balón: ruido pequeño, ~1 de cada 150).
muestras = json.load(open(f'{S}ia/verdad/muestras.json'))
VIDEOS = json.load(open(S + 'videos.json'))
P1, P2 = VIDEOS['p1'][0], VIDEOS['p2'][0]
for v, dur in ((P1, 1790), (P2, 2280)):
    prohib = [t for vv, t in muestras if vv == v]
    cap = cv2.VideoCapture(v); n = 0
    while n < 150:
        t = random.uniform(30, dur)
        if any(abs(t - p) < 15 for p in prohib): continue
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, img = cap.read()
        if not ok: continue
        if img.shape[1] != 1280: img = cv2.resize(img, (1280, 720), interpolation=cv2.INTER_AREA)
        c = candidatos(img)
        sel = random.sample(c, min(len(c), 40))
        añadir(img, sel, [0] * len(sel), 'dario'); n += 1

Y = np.array(Y, dtype=np.int8)
np.savez_compressed(f'{S}ia/datos/balon_entreno.npz', Y=Y, origen=np.array(ORIGEN), P=np.concatenate(P).astype(np.float16))
print('ejemplos', len(Y), 'positivos', int(Y.sum()), 'de tu partido', sum(o == 'dario' for o in ORIGEN))
