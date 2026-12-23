"""Candidatos a balón (v3: la misma receta que src/core/vision/balon/candidatos.ts).

- m = canal mínimo (el blanco es alto en los tres canales; el césped no).
- Escala 1 (balón de ~4–12 px): diferencia de gaussianas σ 1,6 − σ 4,0 a resolución entera.
- Escala 2 (~12–30 px): la misma diferencia sobre m reducida a la mitad (media de 2×2).
- Máximos locales en 9×9, respuesta > 22, dentro del césped.
- Césped: bloques de 8×8 con ≥ 50 % de píxeles verdes, cerrados con 5×5 (dilatar y erosionar).
- Si dos candidatos casi coinciden, se queda el más fuerte; como mucho 150.
La imagen debe tener 1280 px de ancho (se reescala antes).
"""
import cv2, numpy as np

UMBRAL = 22.0
MAX_N = 150

def minimo(img):
    return img.min(axis=2).astype(np.float32)

def dog(m):
    return cv2.GaussianBlur(m, (0, 0), 1.6) - cv2.GaussianBlur(m, (0, 0), 4.0)

def reducir(m):
    H, W = m.shape
    h, w = H // 2, W // 2
    return m[:2 * h, :2 * w].reshape(h, 2, w, 2).mean(axis=(1, 3)).astype(np.float32)

def maximo_local(d, n=9):
    return d >= cv2.dilate(d, np.ones((n, n), np.uint8))

def cesped_bloques(img):
    b, g, r = [img[:, :, i].astype(np.int16) for i in range(3)]
    verde = ((g > r + 8) & (g > b + 4) & (g > 50)).astype(np.float32)
    H, W = verde.shape; h, w = H // 8, W // 8
    frac = verde[:8 * h, :8 * w].reshape(h, 8, w, 8).mean(axis=(1, 3))
    m = (frac >= 0.5).astype(np.uint8)
    k = np.ones((5, 5), np.uint8)
    m = cv2.erode(cv2.dilate(m, k, borderType=cv2.BORDER_CONSTANT, borderValue=0), k,
                  borderType=cv2.BORDER_CONSTANT, borderValue=1)
    return m > 0

def candidatos(img, umbral=UMBRAL, max_n=MAX_N):
    H, W = img.shape[:2]
    zona = cesped_bloques(img)
    zh, zw = zona.shape
    m = minimo(img)
    out = []
    for esc, mm in ((1, m), (2, reducir(m))):
        d = dog(mm)
        ys, xs = np.where(maximo_local(d) & (d > umbral))
        for x, y in zip(xs, ys):
            X, Y = int(x) * esc, int(y) * esc
            if not zona[min(Y // 8, zh - 1), min(X // 8, zw - 1)]: continue
            out.append(dict(x=float(X), y=float(Y), fuerza=float(d[y, x]), escala=float(esc)))
    out.sort(key=lambda c: -c['fuerza'])
    elegidos = []
    for c in out:
        if all(abs(c['x'] - e['x']) + abs(c['y'] - e['y']) > 6 * max(c['escala'], e['escala']) for e in elegidos):
            elegidos.append(c)
            if len(elegidos) >= max_n: break
    return elegidos

def respuesta(img):  # compatibilidad con scripts viejos
    return dog(minimo(img))
