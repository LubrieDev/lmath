import { describe, test, igual, assert } from "../runner";
import { corpusExpansion, auditarCasoExpansion } from "../referencia/auditarExpansion";
describe("CAS expansion v1: referencias versionadas y huecos observados", () => {
  test("250 referencias y justificación matemática por familia", () => {
    igual(corpusExpansion.version, 1); igual(corpusExpansion.casos.length, 250);
    igual(new Set(corpusExpansion.casos.map(c => c.id)).size, 250);
    assert(corpusExpansion.casos.every(c => !!corpusExpansion.reglas[c.prueba]), "identidades independientes declaradas");
  });
  for (const c of corpusExpansion.casos) test(`${c.id}${c.ruta === "gap" ? " (inventario de hueco, no prueba de cobertura)" : ""}`, () => {
    auditarCasoExpansion(c, true, { reloj: () => 0 });
  });
});
