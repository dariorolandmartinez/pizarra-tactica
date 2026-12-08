import { previsualizar } from "@/core/asistente/aplicar";
import { interpretar } from "@/core/asistente/interpretar";
import { planPorDefecto } from "@/core/asistente/plan";
import type { Recomendacion } from "@/core/analista/informe";
import { crearPizarraVacia } from "@/core/model/pizarra";
import { guardarEjercicio } from "@/storage/db";
import { navegar } from "../rutas";

/** Crea en la pizarra el ejercicio recomendado (con el asistente) y lo abre. */
export async function crearEjercicioRecomendado(
  rec: Recomendacion,
  campo: "f7" | "f11",
): Promise<void> {
  const doc = crearPizarraVacia(campo, {
    nombre: rec.titulo,
    tipo: "entrenamiento",
    descripcion: rec.texto,
  });
  const { plan } = interpretar(rec.frase, planPorDefecto("libre", doc.campo), doc.campo);
  const nuevo = previsualizar(doc, plan, true);
  await guardarEjercicio(nuevo);
  navegar({ vista: "ejercicio", id: nuevo.id });
}
