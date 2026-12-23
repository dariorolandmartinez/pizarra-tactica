"""Escribe los pesos de la red entrenada (IA_DIR/datos/red_balon.pkl) en src/core/vision/balon/pesos.ts."""
import os, sys, base64, pickle, datetime, numpy as np
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
version = int(sys.argv[1]) if len(sys.argv) > 1 else 1
p = pickle.load(open(f'{S}datos/red_balon.pkl', 'rb'))
orden = ['c1', 'b1', 'c2', 'b2', 'c3', 'b3', 'd1', 'e1', 'd2', 'e2']
formas = ', '.join(f"{k} {'×'.join(map(str, np.asarray(p[k]).shape))}" for k in orden)
lineas = ['/**',
          f' * Pesos de la red del balón (versión {version}, {datetime.date.today():%d-%m-%Y}), en Float32 little-endian y base64.',
          ' * Generado con herramientas/ia-balon/exportar.py; no se edita a mano.',
          f' * Formas: {formas}.', ' */',
          f'export const VERSION_RED_BALON = {version};', '', 'export const PESOS_BALON_BASE64 = {']
for k in orden:
    lineas += [f'  {k}:', f'    "{base64.b64encode(np.asarray(p[k], dtype="<f4").tobytes()).decode()}",']
lineas.append('} as const;')
open(os.path.join(RAIZ, 'src/core/vision/balon/pesos.ts'), 'w').write('\n'.join(lineas) + '\n')
print('pesos.ts escrito')
