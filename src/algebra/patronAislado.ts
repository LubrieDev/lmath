type Antes = RegExp | ((texto: string, i: number) => boolean);

/**
 * Sustituye a `(?<!…)`: en iOS anterior a 16.4 un solo lookbehind es un error de sintaxis que impide
 * cargar todo el plugin. `replace`, `matchAll`, `test` y `search` pasan por `exec`, así que basta con él.
 */
export class PatronAislado extends RegExp {
  private readonly antes: Antes;
  private readonly salvo: string;
  private readonly busca: RegExp;

  // `matchAll` y `split` clonan el patrón llamando a este constructor solo con (patrón, flags).
  constructor(patron: RegExp, flags: string = patron.flags, antes?: Antes, salvo = "") {
    super(patron.source, flags);
    const previo = patron instanceof PatronAislado ? patron : null;
    this.antes = antes ?? previo?.antes ?? (() => false);
    this.salvo = salvo || (previo?.salvo ?? "");
    this.busca = new RegExp(patron.source, flags.includes("g") ? flags : `${flags}g`);
  }

  override exec(texto: string): RegExpExecArray | null {
    const { busca } = this, recuerda = this.global || this.sticky;
    busca.lastIndex = recuerda ? this.lastIndex : 0;
    for (let m = busca.exec(texto); m; m = busca.exec(texto)) {
      if ((this.salvo && m[0].startsWith(this.salvo)) || !this.pegado(texto, m.index)) {
        if (recuerda) this.lastIndex = busca.lastIndex;
        return m;
      }
      if (this.sticky) break;
      busca.lastIndex = m.index + (this.unicode && (texto.codePointAt(m.index) ?? 0) > 0xffff ? 2 : 1);
    }
    if (recuerda) this.lastIndex = 0;
    return null;
  }

  private pegado(texto: string, i: number): boolean {
    if (typeof this.antes === "function") return this.antes(texto, i);
    if (i === 0) return false;
    const par = this.unicode && i > 1 && (texto.codePointAt(i - 2) ?? 0) > 0xffff;
    return this.antes.test(texto.slice(par ? i - 2 : i - 1, i));
  }
}

/** `patron`, salvo donde el carácter anterior cumpla `antes`. Lo que empiece por `salvo` vale siempre. */
export const noTras = (antes: Antes, patron: RegExp, salvo = ""): RegExp => new PatronAislado(patron, patron.flags, antes, salvo);

export const enComando = (texto: string, i: number): boolean => /\\[a-zA-Z]*$/.test(texto.slice(0, i));
