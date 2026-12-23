# Entrenar la IA del balón

Código con el que se entrenó el detector del balón de la app (`src/core/vision/balon`). Corre
fuera de la app, en Python con CPU (sin tarjeta gráfica). **Aquí solo hay código:** los vídeos,
los recortes y las marcas de los partidos de Darío no se suben nunca (son de menores).

## Qué hace

1. `candidatos.py`: puntos claros y redondos sobre el césped. **Es la misma receta que
   `src/core/vision/balon/candidatos.ts`**: si se cambia uno, hay que cambiar el otro (las pruebas
   de `balon.test.ts` lo vigilan con una imagen inventada).
2. `parches.py`: el trozo de 24 × 24 de cada candidato a su escala (igual que `red.ts`).
3. `datos_balon.py`: ejemplos de entrenamiento. Balones de las imágenes públicas
   [Football Player Detection](https://huggingface.co/datasets/Naimur727/football-object-detection)
   (Roboflow, Augmented Startups, **CC BY 4.0**) y trozos de los partidos de Darío que no son el balón.
4. `ronda.py`: «ronda de enseñanza». Saca las 4 mejores apuestas de la red en momentos al azar de
   los partidos y las pone en hojas de recortes numerados. Se miran y se apunta en
   `etiquetas.json` cuáles son el balón (`balon`) y cuáles dudosas (`dudoso`); el resto cuenta
   como «no es el balón». `revisados.py` convierte esas rondas en ejemplos.
5. `red_balon.py`: entrena la red (JAX en CPU, ~2 min) y la examina con los momentos marcados a
   mano (`examen_balon.py`). `validar_rondas.py` hace el examen cruzado por rondas.
6. `exportar.py`: escribe los pesos en `src/core/vision/balon/pesos.ts`.

## Cómo se usa

```
python -m venv venv && venv/bin/pip install numpy opencv-python jax scikit-learn
export IA_DIR=/ruta/a/datos-ia     # carpeta de trabajo, fuera del repositorio
```

En `IA_DIR` hacen falta `videos.json` (`{"p1": ["ruta del vídeo", duración en s], "p2": …,
"p3": …}`), las imágenes públicas en `datos/naimur/{train,valid}` y, para el examen,
`verdad/muestras.json` y `verdad/verdad.json` (momentos con el balón marcado a mano).

Resultado de la versión 1 (23-dic-2026, partido vs Maracena, cámara XbotGo baja en la banda):
encuentra el balón en 10 de 13 momentos en que se ve; en el examen cruzado por rondas, de lo que
marca con seguridad > 0,8 acierta el 76 % y encuentra el 81 % de los balones.
