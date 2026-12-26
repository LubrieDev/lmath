import type { LimitesVista } from "../../engine/contracts";
import type { Punto } from "../../solver/ajusteTrazo";

const PASO_MINIMO_PX = 1.5;

/** Una lámina sobre el plano donde se dibuja a mano; guarda el trazo en coordenadas del plano. */
export class LienzoDibujo {
  private readonly canvas: HTMLCanvasElement;
  private readonly observador: ResizeObserver;
  private trazo: Punto[] = [];
  private estimada: readonly Punto[] = [];
  private dibujando = false;

  constructor(plano: HTMLElement, private readonly vista: () => LimitesVista, rotulo: string, alTerminar: (trazo: readonly Punto[]) => void) {
    const canvas = this.canvas = plano.createEl("canvas", { cls: "lmath-lienzo-dibujo", attr: { role: "img", "aria-label": rotulo } });
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      this.dibujando = true;
      this.trazo = [this.aMundo(e)];
      this.estimada = [];
      this.pintar();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.dibujando) return;
      for (const parcial of e.getCoalescedEvents?.() ?? [e]) {
        const p = this.aMundo(parcial), [x, y] = this.aPixel(p), [u, v] = this.aPixel(this.trazo[this.trazo.length - 1]);
        if (Math.hypot(x - u, y - v) >= PASO_MINIMO_PX) this.trazo.push(p);
      }
      this.pintar();
    });
    const soltar = () => {
      if (!this.dibujando) return;
      this.dibujando = false;
      alTerminar(this.trazo);
    };
    canvas.addEventListener("pointerup", soltar);
    canvas.addEventListener("pointercancel", soltar);
    this.observador = new ResizeObserver(() => this.pintar());
    this.observador.observe(canvas);
  }

  estimar(muestras: readonly Punto[]): void { this.estimada = muestras; this.pintar(); }
  limpiar(): void { this.trazo = []; this.estimada = []; this.pintar(); }
  destruir(): void { this.observador.disconnect(); this.canvas.remove(); }

  private aMundo(e: PointerEvent): Punto {
    const { domX, domY } = this.vista(), r = this.canvas.getBoundingClientRect();
    return [domX[0] + (e.clientX - r.left) / r.width * (domX[1] - domX[0]), domY[1] - (e.clientY - r.top) / r.height * (domY[1] - domY[0])];
  }

  private aPixel([x, y]: Punto): Punto {
    const { domX, domY } = this.vista();
    return [(x - domX[0]) / (domX[1] - domX[0]) * this.canvas.clientWidth, (domY[1] - y) / (domY[1] - domY[0]) * this.canvas.clientHeight];
  }

  private pintar(): void {
    const { canvas } = this, dpr = window.devicePixelRatio || 1, ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.scale(dpr, dpr);
    ctx.lineCap = ctx.lineJoin = "round";
    const estilo = getComputedStyle(canvas);
    const linea = (puntos: readonly Punto[], color: string, grosor: number) => {
      if (puntos.length < 2) return;
      ctx.beginPath();
      let previo: Punto | null = null;
      for (const p of puntos) {
        const q = this.aPixel(p);
        if (!q.every(Number.isFinite)) { previo = null; continue; }
        const cruza = previo !== null && Math.min(q[1], previo[1]) < 0 && Math.max(q[1], previo[1]) > canvas.clientHeight;
        if (previo && !cruza) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
        previo = q;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = grosor;
      ctx.stroke();
    };
    linea(this.trazo, estilo.getPropertyValue("--lmath-trazo-mano"), this.estimada.length > 0 ? 5 : 2.5);
    linea(this.estimada, estilo.getPropertyValue("--lmath-acento"), 2.5);
  }
}
