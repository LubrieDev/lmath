import { completar } from "../../espacio/mallas";
import { componer, conObjetosDe, type Composicion3D, type Encargo3D } from "../../espacio/trabajo";
import { codigoWorker3D } from "./codigoWorker";
import type { AlWorker3D, DelWorker3D } from "./turnos";

type AlTerminar = (encargo: Encargo3D, composicion: Composicion3D) => void;

export interface HiloDeCalculo {
  postMessage(m: AlWorker3D): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<DelWorker3D>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

function lanzarHilo(): HiloDeCalculo | null {
  const codigo = codigoWorker3D();
  if (codigo === null || typeof Worker === "undefined") return null;
  const url = URL.createObjectURL(new Blob([codigo], { type: "text/javascript" }));
  try { return new Worker(url, { name: "lmath-3d" }); } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/** El sitio de un bloque en el taller: a lo sumo un encargo en marcha y otro esperando. */
export class Puesto3D {
  private enMarcha: { readonly id: number; readonly encargo: Encargo3D } | null = null;
  private espera: Encargo3D | null = null;
  constructor(private readonly taller: Taller3D, private readonly alTerminar: AlTerminar) {}

  get enOtroHilo(): boolean { return this.taller.hilo() !== null; }

  /** Un repaso fino se abandona en cuanto llega algo más nuevo; uno rápido se deja acabar, para que el dibujo siga al deslizador. */
  pedir(encargo: Encargo3D): void {
    if (this.enMarcha?.encargo.rapido) { this.espera = encargo; return; }
    if (this.enMarcha) this.taller.cancelar(this.enMarcha.id);
    this.empezar(encargo);
  }
  private empezar(encargo: Encargo3D): void {
    const id = this.taller.encargar(encargo, (composicion) => {
      this.enMarcha = null;
      this.alTerminar(encargo, composicion ? conObjetosDe(encargo.escena, composicion) : completar(componer(encargo)));
      const siguiente = this.espera;
      this.espera = null;
      if (siguiente) this.pedir(siguiente);
    });
    if (id !== null) { this.enMarcha = { id, encargo }; return; }
    this.alTerminar(encargo, completar(componer(encargo)));
  }
  cerrar(): void {
    if (this.enMarcha) this.taller.cancelar(this.enMarcha.id);
    this.enMarcha = this.espera = null;
  }
}

/** Un solo hilo para todos los bloques 3D. Si no arranca o se rompe, la escena se calcula donde siempre. */
export class Taller3D {
  private static actual: Taller3D | null = null;
  static obtener(): Taller3D { return Taller3D.actual ??= new Taller3D(); }
  static cerrar(): void { Taller3D.actual?.cerrar(); Taller3D.actual = null; }

  private activo: HiloDeCalculo | null | undefined;
  private numero = 0;
  /** Recibe `null` si el hilo no pudo hacer el cálculo. */
  private readonly esperas = new Map<number, (c: Composicion3D | null) => void>();
  constructor(private readonly lanzar: () => HiloDeCalculo | null = lanzarHilo) {}

  hilo(): HiloDeCalculo | null {
    if (this.activo !== undefined) return this.activo;
    const hilo = this.activo = this.lanzar();
    if (hilo) {
      hilo.onmessage = ({ data }) => {
        const avisar = this.esperas.get(data.id);
        this.esperas.delete(data.id);
        avisar?.(data.composicion ?? null);
      };
      hilo.onerror = () => {
        hilo.terminate();
        this.activo = null;
        const huerfanas = [...this.esperas.values()];
        this.esperas.clear();
        for (const avisar of huerfanas) avisar(null);
      };
    }
    return hilo;
  }
  puesto(alTerminar: AlTerminar): Puesto3D { return new Puesto3D(this, alTerminar); }
  encargar(encargo: Encargo3D, avisar: (c: Composicion3D | null) => void): number | null {
    const hilo = this.hilo();
    if (!hilo) return null;
    const id = ++this.numero;
    this.esperas.set(id, avisar);
    hilo.postMessage({ id, encargo });
    return id;
  }
  cancelar(id: number): void {
    if (this.esperas.delete(id)) this.activo?.postMessage({ cancelar: id });
  }
  cerrar(): void {
    this.activo?.terminate();
    this.activo = null;
    this.esperas.clear();
  }
}
