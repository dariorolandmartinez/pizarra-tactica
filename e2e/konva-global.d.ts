// Tipos mínimos del objeto global de Konva que usan las pruebas e2e.
interface NodoKonvaE2E {
  x: () => number;
  y: () => number;
  getAbsolutePosition: () => { x: number; y: number };
}

interface Window {
  Konva: {
    stages: Array<{
      find: (sel: string) => unknown[];
      findOne: (sel: string) => NodoKonvaE2E;
      getLayers: () => Array<{
        getChildren: () => Array<{
          getAbsoluteTransform: () => {
            point: (p: { x: number; y: number }) => { x: number; y: number };
          };
        }>;
      }>;
    }>;
  };
}
