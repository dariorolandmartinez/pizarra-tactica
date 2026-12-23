"""Red pequeña que mira el parche 24×24 y dice si es el balón (JAX en CPU)."""
import os, sys, pickle, numpy as np, jax, jax.numpy as jnp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
CANALES = (12, 24, 24); OCULTA = 32

def iniciar(semilla=0):
    k = jax.random.split(jax.random.PRNGKey(semilla), 5)
    def conv(k, cin, cout): return jax.random.normal(k, (3, 3, cin, cout)) * np.sqrt(2 / (9 * cin))
    c1, c2, c3 = CANALES
    return {
        'c1': conv(k[0], 3, c1), 'b1': jnp.zeros(c1),
        'c2': conv(k[1], c1, c2), 'b2': jnp.zeros(c2),
        'c3': conv(k[2], c2, c3), 'b3': jnp.zeros(c3),
        'd1': jax.random.normal(k[3], (3 * 3 * c3, OCULTA)) * np.sqrt(2 / (9 * c3)), 'e1': jnp.zeros(OCULTA),
        'd2': jax.random.normal(k[4], (OCULTA, 1)) * np.sqrt(1 / OCULTA), 'e2': jnp.zeros(1),
    }

def _conv(x, w, b):
    y = jax.lax.conv_general_dilated(x, w, (1, 1), 'SAME', dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
    return jax.nn.relu(y + b)

def _pool(x):
    return jax.lax.reduce_window(x, -jnp.inf, jax.lax.max, (1, 2, 2, 1), (1, 2, 2, 1), 'VALID')

def logit(p, x):
    """x: (N, 24, 24, 3) float en [0, 1] (BGR)."""
    x = x - 0.5
    x = _pool(_conv(x, p['c1'], p['b1']))
    x = _pool(_conv(x, p['c2'], p['b2']))
    x = _pool(_conv(x, p['c3'], p['b3']))
    x = x.reshape(x.shape[0], -1)
    x = jax.nn.relu(x @ p['d1'] + p['e1'])
    return (x @ p['d2'] + p['e2'])[:, 0]

logit_jit = jax.jit(logit)

def puntuar(p, parches_u8):
    """parches en [0, 1] (float) — v3."""
    if len(parches_u8) == 0: return np.zeros(0)
    return np.asarray(jax.nn.sigmoid(logit_jit(p, jnp.asarray(parches_u8, jnp.float32))))

def perdida(p, x, y, w):
    z = logit(p, x)
    l = jnp.maximum(z, 0) - z * y + jnp.log1p(jnp.exp(-jnp.abs(z)))
    return (l * w).sum() / w.sum() + 1e-4 * sum((v ** 2).sum() for k, v in p.items() if k[0] in 'cd')

@jax.jit
def paso(p, m, v, t, x, y, w, lr):
    g = jax.grad(perdida)(p, x, y, w)
    m = jax.tree.map(lambda a, b: 0.9 * a + 0.1 * b, m, g)
    v = jax.tree.map(lambda a, b: 0.999 * a + 0.001 * b * b, v, g)
    p = jax.tree.map(lambda a, mm, vv: a - lr * (mm / (1 - 0.9 ** t)) / (jnp.sqrt(vv / (1 - 0.999 ** t)) + 1e-8), p, m, v)
    return p, m, v

def aumentar(P, rng):
    """Volteo horizontal, desplazamiento de ±2 px, brillo y contraste."""
    n = len(P)
    pad = np.pad(P, ((0, 0), (2, 2), (2, 2), (0, 0)), mode='reflect')
    dx, dy = rng.integers(0, 5, n), rng.integers(0, 5, n)
    out = np.stack([pad[i, dy[i]:dy[i] + 24, dx[i]:dx[i] + 24] for i in range(n)]).astype(np.float32)
    vol = rng.random(n) < 0.5
    out[vol] = out[vol, :, ::-1]
    out = out * rng.uniform(0.75, 1.25, (n, 1, 1, 1)) + rng.uniform(-0.08, 0.08, (n, 1, 1, 1))
    out = out * np.tile(rng.uniform(0.9, 1.1, (n, 1, 1, 3)), (1, 1, 1, out.shape[3] // 3))
    return np.clip(out, 0, 1)

def entrenar(P, Y, peso, epocas=12, lote=256, semilla=0, frac_pos=0.25, mostrar=None):
    rng = np.random.default_rng(semilla)
    p = iniciar(semilla); m = jax.tree.map(jnp.zeros_like, p); v = jax.tree.map(jnp.zeros_like, p)
    pos = np.where(Y == 1)[0]; neg = np.where(Y == 0)[0]
    pn = peso[neg] / peso[neg].sum(); pp = peso[pos] / peso[pos].sum()
    pasos = epocas * len(Y) // lote; t = 0
    npos = int(lote * frac_pos)
    for e in range(epocas):
        for _ in range(len(Y) // lote):
            idx = np.concatenate([rng.choice(pos, npos, p=pp), rng.choice(neg, lote - npos, p=pn)])
            x = aumentar(P[idx], rng); y = Y[idx].astype(np.float32)
            t += 1
            lr = 2e-3 * 0.5 * (1 + np.cos(np.pi * t / pasos))
            p, m, v = paso(p, m, v, t, jnp.asarray(x), jnp.asarray(y), jnp.ones(lote), lr)
        if mostrar: mostrar(e, p)
    return p

if __name__ == '__main__':
    from examen_balon import examinar
    d = np.load(f'{S}ia/datos/balon_entreno.npz'); r = np.load(f'{S}ia/datos/revisados.npz')
    P = np.concatenate([d['P'], r['P']]).astype(np.float32); Y = np.concatenate([d['Y'], r['Y']]).astype(np.int8)
    origen = np.concatenate([d['origen'], np.array(['revisado'] * len(r['Y']))])
    peso = np.where(origen == 'revisado', np.where(Y == 1, 6.0, 4.0), np.where(origen == 'dario', 2.0, 1.0))
    print('parches', P.shape, 'balones', int(Y.sum()))
    def mostrar(e, p):
        if e % 3 == 2 or e == 11:
            print('época', e + 1); examinar(lambda F, Pc: puntuar(p, Pc))
    p = entrenar(P, Y, peso, mostrar=mostrar)
    pickle.dump(jax.tree.map(np.asarray, p), open(f'{S}ia/datos/red_balon.pkl', 'wb'))
