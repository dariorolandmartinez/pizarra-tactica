import { describe, expect, it } from "vitest";
import { accionDeTecla, empujonEnMetros } from "./teclado";

const t = (
  key: string,
  mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {},
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...mods,
});

describe("atajos de teclado", () => {
  it("Ctrl+Z deshace y Ctrl+Shift+Z o Ctrl+Y rehacen (también Cmd en Mac)", () => {
    expect(accionDeTecla(t("z", { ctrlKey: true }))).toEqual({ tipo: "deshacer" });
    expect(accionDeTecla(t("Z", { ctrlKey: true, shiftKey: true }))).toEqual({ tipo: "rehacer" });
    expect(accionDeTecla(t("y", { ctrlKey: true }))).toEqual({ tipo: "rehacer" });
    expect(accionDeTecla(t("z", { metaKey: true }))).toEqual({ tipo: "deshacer" });
  });

  it("Supr borra, Esc cancela, V vuelve a mover y Ctrl+D duplica", () => {
    expect(accionDeTecla(t("Delete"))).toEqual({ tipo: "borrar" });
    expect(accionDeTecla(t("Backspace"))).toEqual({ tipo: "borrar" });
    expect(accionDeTecla(t("Escape"))).toEqual({ tipo: "escape" });
    expect(accionDeTecla(t("v"))).toEqual({ tipo: "mover" });
    expect(accionDeTecla(t("d", { ctrlKey: true }))).toEqual({ tipo: "duplicar" });
  });

  it("las flechas empujan la selección (más con Mayúsculas)", () => {
    expect(accionDeTecla(t("ArrowLeft"))).toEqual({ tipo: "empujar", dx: -1, dy: 0 });
    expect(accionDeTecla(t("ArrowDown", { shiftKey: true }))).toEqual({
      tipo: "empujar",
      dx: 0,
      dy: 5,
    });
  });

  it("Espacio reproduce la animación", () => {
    expect(accionDeTecla(t(" "))).toEqual({ tipo: "reproducir" });
  });

  it("ignora teclas sin atajo", () => {
    expect(accionDeTecla(t("q"))).toBeNull();
    expect(accionDeTecla(t("v", { ctrlKey: true }))).toBeNull();
  });

  it("en vertical, arriba en pantalla es hacia la portería de arriba (+x)", () => {
    expect(empujonEnMetros(0, -1, true, 0.5)).toEqual({ x: 0.5, y: 0 });
    expect(empujonEnMetros(1, 0, true, 0.5)).toEqual({ x: -0, y: 0.5 });
    expect(empujonEnMetros(1, 0, false, 0.5)).toEqual({ x: 0.5, y: 0 });
  });
});
