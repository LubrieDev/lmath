// Cambia la letra del texto (interfaz, ejes, `_trig`); las matemáticas y el código no. La variable
// `--lmath-fuente-elegida` la antepone styles.css a cada letra de fábrica, y `lmath-con-fuente` la
// extiende al texto que heredaba la de Obsidian. Con la opción por defecto no se pone nada.

export const FUENTES = ["lora", "interface", "text", "monospace", "custom"] as const;
export type PreferenciaFuente = (typeof FUENTES)[number];

export function normalizarFuente(valor: unknown): PreferenciaFuente {
  return (FUENTES as readonly unknown[]).includes(valor) ? (valor as PreferenciaFuente) : "lora";
}

/** La pila de familias CSS que pide la preferencia, o null para dejar las de fábrica. */
export function familiaElegida(preferencia: PreferenciaFuente, personalizada: string): string | null {
  switch (preferencia) {
    case "interface": return "var(--font-interface)";
    case "text": return "var(--font-text)";
    case "monospace": return "var(--font-monospace)";
    case "custom": {
      // Es UN nombre de familia: fuera lo que podría romper las comillas o colar otra cosa.
      const nombre = personalizada.replace(/["'\\;,{}<>]/g, "").trim();
      return nombre ? `"${nombre}", var(--font-interface)` : null;
    }
    default: return null;
  }
}

/** La pone en la raíz de un bloque o de una ventana: sus descendientes la heredan. */
export function aplicarFuente(
  raiz: HTMLElement,
  ajustes: { readonly fuente: PreferenciaFuente; readonly fuentePersonalizada: string },
): void {
  const familia = familiaElegida(ajustes.fuente, ajustes.fuentePersonalizada);
  if (!familia) return;
  raiz.setCssProps({ "--lmath-fuente-elegida": familia });
  raiz.addClass("lmath-con-fuente");
}
