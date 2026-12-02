// SPRINT: lógica de preventa en un solo lugar, para que checkout, detalle y admin
// usen exactamente las mismas reglas.

export type FasePreventa =
  | 'sin_preventa' // la película no tiene precio de preventa configurado
  | 'cerrada'      // todavía no abrió la venta (falta para la preventa)
  | 'preventa'     // se vende con precio especial
  | 'normal';      // ya se estrenó: precio normal

export interface InfoPreventa {
  fase: FasePreventa;
  fechaApertura: string | null; // yyyy-mm-dd: primer día de venta
  fechaEstreno: string | null;
  precioPreventa: number | null;
}

// Fecha en formato yyyy-mm-dd usando la hora LOCAL.
// OJO: toISOString() usa UTC, y en Argentina (UTC-3) después de las 21hs ya devuelve el día siguiente.
function aISO(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export function hoyLocal(): string {
  return aISO(new Date());
}

// Suma (o resta, con negativos) días a una fecha yyyy-mm-dd.
// No se usa new Date('yyyy-mm-dd') porque lo interpreta como UTC y corre el día.
export function sumarDias(fechaISO: string, dias: number): string {
  const [anio, mes, dia] = fechaISO.split('-').map(Number);
  return aISO(new Date(anio, mes - 1, dia + dias));
}

// yyyy-mm-dd → dd/mm/yyyy
export function formatearFecha(fechaISO: string): string {
  const [anio, mes, dia] = fechaISO.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

export function calcularPreventa(
  pelicula: {
    fecha_estreno?: string | null;
    precio_preventa?: number | null;
    dias_preventa?: number | null;
  },
  hoy: string = hoyLocal()
): InfoPreventa {
  const estreno = pelicula.fecha_estreno?.slice(0, 10) ?? null;
  const precio = pelicula.precio_preventa ?? null;

  // Sin precio de preventa (o sin fecha de estreno) la película se vende normalmente
  if (!estreno || precio === null) {
    return { fase: 'sin_preventa', fechaApertura: null, fechaEstreno: estreno, precioPreventa: null };
  }

  const apertura = sumarDias(estreno, -(pelicula.dias_preventa ?? 0));

  // Las fechas yyyy-mm-dd se pueden comparar directamente como texto
  let fase: FasePreventa;
  if (hoy < apertura) fase = 'cerrada';
  else if (hoy < estreno) fase = 'preventa';
  else fase = 'normal';

  return { fase, fechaApertura: apertura, fechaEstreno: estreno, precioPreventa: precio };
}

// Precio de las butacas comunes/accesibles que corresponde HOY.
// Las VIP no se tocan: siguen con precio_vip de la función.
export function precioBaseVigente(precioBase: number, info: InfoPreventa | null): number {
  return info?.fase === 'preventa' && info.precioPreventa !== null ? info.precioPreventa : precioBase;
}