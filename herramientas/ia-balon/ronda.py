"""Ronda de enseñanza: las 4 mejores apuestas de la red en N momentos nuevos, en hojas de recortes."""
import os, sys, json, random, pickle, glob, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidatos import candidatos
from parches import parches
from red_balon import puntuar
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
VIDEOS = json.load(open(S + 'videos.json'))  # {"p1": [ruta, duración], ...}
P1, P2, P3 = (VIDEOS[k][0] for k in ('p1', 'p2', 'p3'))

def ronda(dir_salida, semilla, por_video=36, videos=((P1, 1790), (P2, 2280))):
    red = pickle.load(open(f'{S}ia/datos/red_balon.pkl', 'rb'))
    muestras = json.load(open(f'{S}ia/verdad/muestras.json'))
    usados = [(v, t) for v, t in muestras]
    for f in glob.glob(f'{S}ia/activo/**/registro.json', recursive=True):
        usados += [(r['video'], r['t']) for r in json.load(open(f))]
    random.seed(semilla); registro = []; recortes = []
    for v, dur in videos:
        cap = cv2.VideoCapture(v); n = 0
        while n < por_video:
            t = random.uniform(30, dur)
            if any(vv == v and abs(t - p) < 8 for vv, p in usados): continue
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, img = cap.read()
            if not ok: continue
            if img.shape[1] != 1280: img = cv2.resize(img, (1280, 720))
            c = candidatos(img, max_n=150)
            if not c: continue
            s = puntuar(red, parches(img, c))
            pad = cv2.copyMakeBorder(img, 48, 48, 48, 48, cv2.BORDER_REFLECT)
            for k in np.argsort(-s)[:4]:
                x, y, e = int(c[k]['x']), int(c[k]['y']), c[k]['escala']; r = int(24 * e)
                rec = cv2.resize(pad[y + 48 - r:y + 48 + r, x + 48 - r:x + 48 + r], (120, 120), interpolation=cv2.INTER_CUBIC)
                cv2.circle(rec, (60, 60), 22, (0, 255, 255), 1)
                cv2.putText(rec, f'{len(recortes)}', (3, 15), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
                cv2.putText(rec, f'{s[k]:.2f}', (80, 115), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (255, 255, 255), 1)
                recortes.append(rec); registro.append(dict(video=v, t=t, x=x, y=y, escala=e, puntuacion=float(s[k])))
            n += 1
    json.dump(registro, open(f'{S}{dir_salida}/registro.json', 'w'))
    for h in range(0, len(recortes), 48):
        filas = [np.hstack(recortes[h + r * 8:h + r * 8 + 8]) for r in range(6) if h + r * 8 + 8 <= len(recortes)]
        cv2.imwrite(f'{S}{dir_salida}/hoja_{h // 48}.jpg', np.vstack(filas), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(len(recortes), 'recortes')

if __name__ == '__main__':
    ronda(sys.argv[1], int(sys.argv[2]))
