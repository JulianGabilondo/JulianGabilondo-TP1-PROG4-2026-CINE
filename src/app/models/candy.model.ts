export interface CandyProducto {
  id: number;
  categoria_id: number;
  nombre: string;
  precio: number;
  puntos_canje: number | null;
  activo: boolean;
}

// SPRINT: un producto del candy bar incluido en un combo
export interface ItemCombo {
  producto_id: number;
  nombre: string;
  cantidad: number;
}

export interface Combo {
  id: number;
  nombre: string;
  precio_fijo: number;
  destacado: boolean;
  activo: boolean;
  cantidad_entradas: number; // SPRINT: cuántas entradas (butacas comunes) cubre el combo
  items: ItemCombo[];        // SPRINT: productos incluidos
}

export interface Cupon {
  id: number;
  codigo: string | null;
  porcentaje_descuento: number;
  tipo: 'bienvenida' | 'edad_mayor_50' | 'promocional';
}

// SPRINT: qué columnas pedir de `combos`, trayendo también su contenido (combo_productos → candy_productos)
export const SELECT_COMBO =
  'id, nombre, precio_fijo, cantidad_entradas, destacado, activo, ' +
  'combo_productos ( candy_producto_id, cantidad, candy_productos ( id, nombre ) )';

// SPRINT: convierte una fila de `combos` (con su contenido embebido) en un Combo
export function mapearCombo(fila: any): Combo {
  return {
    id: fila.id,
    nombre: fila.nombre,
    precio_fijo: Number(fila.precio_fijo),
    destacado: !!fila.destacado,
    activo: !!fila.activo,
    cantidad_entradas: fila.cantidad_entradas ?? 1,
    items: (fila.combo_productos ?? []).map((cp: any) => ({
      producto_id: cp.candy_productos?.id ?? cp.candy_producto_id,
      nombre: cp.candy_productos?.nombre ?? 'Producto',
      cantidad: cp.cantidad
    }))
  };
}