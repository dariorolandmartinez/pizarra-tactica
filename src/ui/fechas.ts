/** «hace 5 minutos», «ayer», «hace 3 días»… en español. */
export function haceCuanto(ms: number, ahora: number = Date.now()): string {
  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  const s = Math.round((ms - ahora) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return "ahora mismo";
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), "day");
  return new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
}
