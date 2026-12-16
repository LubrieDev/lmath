/** Caché LRU de preparación: no guarda resultados de evaluaciones ni objetos del usuario. */
export class CacheAcotada<T> {
  private readonly entradas = new Map<string, T>();

  constructor(private readonly limite = 128, private readonly longitudMaxima = 4096) {}

  obtener(clave: string): T | undefined {
    const valor = this.entradas.get(clave);
    if (valor !== undefined) {
      this.entradas.delete(clave);
      this.entradas.set(clave, valor);
    }
    return valor;
  }

  guardar(clave: string, valor: T): void {
    if (this.limite <= 0 || clave.length > this.longitudMaxima) return;
    this.entradas.delete(clave);
    this.entradas.set(clave, valor);
    if (this.entradas.size > this.limite) this.entradas.delete(this.entradas.keys().next().value!);
  }
}
