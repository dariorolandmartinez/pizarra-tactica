"""Parche 24×24 de un candidato a su escala (media de bloques de escala×escala), en [0, 1].
Bordes en espejo (como BORDER_REFLECT: …cba|abc…). Canales BGR. Igual que la app."""
import numpy as np
LADO = 24

def _espejo(i, n):
    i = np.where(i < 0, -i - 1, i)
    return np.where(i >= n, 2 * n - i - 1, i)

def parche(img, c):
    H, W = img.shape[:2]
    e = int(c.get('escala', 1)); r = LADO // 2 * e
    x0, y0 = int(c['x']) - r, int(c['y']) - r
    ys = _espejo(np.arange(y0, y0 + 2 * r), H); xs = _espejo(np.arange(x0, x0 + 2 * r), W)
    p = img[ys][:, xs].astype(np.float32)
    if e > 1: p = p.reshape(LADO, e, LADO, e, 3).mean(axis=(1, 3))
    return p / 255.0

def parches(img, cands):
    return np.stack([parche(img, c) for c in cands]).astype(np.float32) if cands else np.zeros((0, LADO, LADO, 3), np.float32)
