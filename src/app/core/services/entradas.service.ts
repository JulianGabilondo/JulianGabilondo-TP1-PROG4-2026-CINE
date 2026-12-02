import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { ButacasService } from './butacas.service'; // para filtrar las reservas por sesión
import { ButacaConEstado } from '../../models/butaca.model';
import { ItemCombo } from '../../models/candy.model';
import * as QRCode from 'qrcode';
import jsPDF from 'jspdf';

export interface ItemCandyCarrito {
  producto_id: number;
  nombre: string;
  precio: number;
  cantidad: number;
  puntos_canje: number | null; // null = el producto no se puede canjear por puntos
}

// SPRINT: un combo elegido en el checkout, con todo lo necesario para cobrarlo y registrarlo
export interface ComboComprado {
  combo_id: number;
  nombre: string;
  cantidad: number; // cuántos combos de este tipo
  precio_fijo: number;
  cantidad_entradas: number; // entradas que cubre CADA combo
  items: ItemCombo[]; // productos que incluye CADA combo
}

export interface DatosCompra {
  funcionId: number;
  peliculaTitulo: string;
  salaNombre: string;
  fecha: string;
  horaInicio: string;
  butacas: ButacaConEstado[];
  precioBase: number; // precio vigente de las butacas comunes (ya considera la preventa)
  precioVip: number;
    restriccionEdad: number | null; // SPRINT: 13 o 18 si la película tiene restricción; sale en el PDF
  candyCarrito: ItemCandyCarrito[];
  cuponId: number | null;
  cuponTipo: string | null; // bienvenida / edad_mayor_50 / promocional
  porcentajeDescuento: number;
  creditoAUsar: number;
  // Canje de puntos
  valorCanjeado: number; // $ que quedan cubiertos por puntos (no se cobran)
  entradasConPuntos: number; // butacas comunes que se pagan con puntos
  productosConPuntos: { producto_id: number; cantidad: number }[];
  // SPRINT: combos
  combos: ComboComprado[];
  entradasEnCombos: number; // butacas comunes cubiertas por combos
  valorEntradasEnCombos: number; // lo que costarían esas butacas a precio normal (se reemplaza por el precio del combo)
}

@Injectable({
  providedIn: 'root'
})
export class EntradasService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
    private butacasService: ButacasService
  ) {}

  calcularTotal(datos: DatosCompra): number {
    const totalButacas = datos.butacas.reduce(
      (suma, b) => suma + (b.tipo === 'vip' ? datos.precioVip : datos.precioBase),
      0
    );
    const totalCandy = datos.candyCarrito.reduce((suma, i) => suma + i.precio * i.cantidad, 0);
    const totalCombos = datos.combos.reduce((suma, c) => suma + c.precio_fijo * c.cantidad, 0);

    // SPRINT: las butacas cubiertas por combos se cobran al precio del combo, no al normal.
    // Lo canjeado con puntos no se cobra, y sobre eso no aplican cupón ni crédito.
    const subtotal = Math.max(
      0,
      totalButacas - datos.valorEntradasEnCombos + totalCombos + totalCandy - datos.valorCanjeado
    );
    const conDescuento = subtotal * (1 - datos.porcentajeDescuento / 100);
    return Math.max(0, conDescuento - datos.creditoAUsar);
  }

  // Confirma la compra: crea la entrada, las butacas asociadas y los productos,
  // genera el QR y el PDF, y libera las reservas temporales.
  async confirmarCompra(datos: DatosCompra): Promise<{ pdfBlob: Blob | null; error: string | null }> {
    const usuarioId = this.authService.perfil()?.id ?? null;
    const hayCanje = datos.entradasConPuntos > 0 || datos.productosConPuntos.length > 0;

    // Los puntos son de usuarios registrados; un anónimo no puede canjear
    if (hayCanje && !usuarioId) {
      return { pdfBlob: null, error: 'Para canjear puntos tenés que iniciar sesión.' };
    }

    const total = this.calcularTotal(datos);
    const qrCodigo = crypto.randomUUID();

    // 1. Crear la entrada (cabecera de la compra)
    const { data: entrada, error: errorEntrada } = await this.supabaseService.client
      .from('entradas')
      .insert({
        usuario_id: usuarioId,
        funcion_id: datos.funcionId,
        cupon_id: datos.cuponId,
        credito_usado: datos.creditoAUsar,
        total,
        qr_codigo: qrCodigo
      })
      .select()
      .single();

    if (errorEntrada || !entrada) {
      return { pdfBlob: null, error: 'No se pudo generar la compra. Puede que alguna butaca ya no esté disponible.' };
    }

    // 2. Insertar las butacas de esta entrada.
    // El UNIQUE(funcion_id, butaca_id) es la última línea de defensa contra doble venta:
    // si algo falla acá, ya perdimos la carrera contra otro comprador.
    // Las butacas comunes pagadas con puntos o cubiertas por un combo se guardan con precio 0
    // (el combo queda registrado aparte, en entrada_combos).
    let sinCostoRestantes = datos.entradasConPuntos + datos.entradasEnCombos;
    const filasButacas = datos.butacas.map(b => {
      const esVip = b.tipo === 'vip';
      let precio = esVip ? datos.precioVip : datos.precioBase;

      if (!esVip && sinCostoRestantes > 0) {
        precio = 0;
        sinCostoRestantes--;
      }

      return { entrada_id: entrada.id, funcion_id: datos.funcionId, butaca_id: b.id, precio };
    });

    const { error: errorButacas } = await this.supabaseService.client
      .from('entrada_butacas')
      .insert(filasButacas);

    if (errorButacas) {
      // Rollback manual
      await this.supabaseService.client.from('entradas').delete().eq('id', entrada.id);
      return { pdfBlob: null, error: 'Una de las butacas seleccionadas ya fue vendida. Volvé a intentar.' };
    }

    // 2b. Canje de puntos. La función de la base valida el saldo y los costos reales
    // y descuenta los puntos de forma atómica. Si falla, se deshace la compra completa.
    if (hayCanje) {
      const { error: errorCanje } = await this.supabaseService.client.rpc('canjear_puntos', {
        p_entrada_id: entrada.id,
        p_entradas: datos.entradasConPuntos,
        p_productos: datos.productosConPuntos
      });

      if (errorCanje) {
        await this.supabaseService.client.from('entrada_butacas').delete().eq('entrada_id', entrada.id);
        await this.supabaseService.client.from('entradas').delete().eq('id', entrada.id);
        return { pdfBlob: null, error: errorCanje.message };
      }

      // Releemos el perfil: los puntos ya cambiaron en la base y el paso 4 suma sobre ese valor
      await this.authService.recargarPerfil();
    }

    // 3. Insertar los productos del candy bar: los del carrito MÁS los que incluyen los combos.
    // Todo va a entrada_productos, así que se retira con el mismo QR de la entrada.
    // Se juntan por producto: si el cliente pidió un pochoclo suelto y otro viene en un combo,
    // es una sola fila con cantidad 2.
    const cantidadPorProducto = new Map<number, number>();
    const sumarProducto = (productoId: number, cantidad: number) =>
      cantidadPorProducto.set(productoId, (cantidadPorProducto.get(productoId) ?? 0) + cantidad);

    datos.candyCarrito.forEach(i => sumarProducto(i.producto_id, i.cantidad));
    datos.combos.forEach(c => c.items.forEach(it => sumarProducto(it.producto_id, it.cantidad * c.cantidad)));

    if (cantidadPorProducto.size > 0) {
      const filasProductos = [...cantidadPorProducto.entries()].map(([productoId, cantidad]) => ({
        entrada_id: entrada.id,
        candy_producto_id: productoId,
        cantidad
      }));

      await this.supabaseService.client.from('entrada_productos').insert(filasProductos);
    }

    // 3b. SPRINT: dejar registrado qué combos se vendieron y a qué precio
    if (datos.combos.length > 0) {
      const { error: errorCombos } = await this.supabaseService.client.from('entrada_combos').insert(
        datos.combos.map(c => ({
          entrada_id: entrada.id,
          combo_id: c.combo_id,
          cantidad: c.cantidad,
          precio_unitario: c.precio_fijo
        }))
      );
      if (errorCombos) console.error('No se pudo registrar el combo vendido:', errorCombos.message);
    }

    // 4. Descontar el crédito usado, sumar los puntos ganados y marcar el cupón de bienvenida, si aplica
    if (usuarioId) {
      await this.aplicarEfectosEnPerfil(usuarioId, datos, total);
      await this.authService.recargarPerfil(); // que el perfil muestre los puntos y el crédito actualizados
    }

    // 5. Liberar las reservas temporales de ESTA sesión para esta función
    await this.supabaseService.client
      .from('reservas_temporales')
      .delete()
      .eq('funcion_id', datos.funcionId)
      .eq('session_id', this.butacasService.getSessionId());

    // 5b. Si estaba en la lista de espera de esta función, se cierra su turno y avanza la fila
    if (usuarioId) {
      await this.supabaseService.client.rpc('marcar_espera_comprada', {
        p_funcion_id: datos.funcionId
      });
    }

    // 6. Generar el PDF con QR
    const pdfBlob = await this.generarPdf(qrCodigo, datos, total);

    return { pdfBlob, error: null };
  }

  private async aplicarEfectosEnPerfil(usuarioId: string, datos: DatosCompra, total: number) {
    const perfil = this.authService.perfil();
    if (!perfil) return;

    // 1 punto por peso PAGADO: lo canjeado con puntos no suma
    const puntosGanados = Math.floor(total);

    const actualizaciones: Record<string, unknown> = {
      credito_disponible: Math.max(0, perfil.credito_disponible - datos.creditoAUsar),
      puntos_acumulados: perfil.puntos_acumulados + puntosGanados
    };

    // Solo el cupón de bienvenida se "consume"; los demás se pueden volver a usar
    if (datos.cuponTipo === 'bienvenida') {
      actualizaciones['cupon_bienvenida_usado'] = true;
    }

    await this.supabaseService.client
      .from('perfiles')
      .update(actualizaciones)
      .eq('id', usuarioId);
  }

   // Genera un PDF con los datos de la entrada + el QR como imagen embebida.
  // SPRINT: cada texto baja el cursor "y" según cuántas líneas ocupa, así nada se pisa
  private async generarPdf(qrCodigo: string, datos: DatosCompra, total: number): Promise<Blob> {
    const qrDataUrl = await QRCode.toDataURL(qrCodigo, { width: 300 });

    const doc = new jsPDF();
    const margen = 20;
    const anchoUtil = 170;
    let y = 20;

    // Escribe un texto (que puede ocupar varias líneas) y baja el cursor
    const escribir = (texto: string, tamano = 11, negrita = false) => {
      doc.setFontSize(tamano);
      doc.setFont('helvetica', negrita ? 'bold' : 'normal');
      const lineas = doc.splitTextToSize(texto, anchoUtil);
      doc.text(lineas, margen, y);
      y += lineas.length * tamano * 0.42 + 2;
    };

    escribir(datos.peliculaTitulo, 18, true);
    escribir(`Sala: ${datos.salaNombre}`);
    escribir(`Fecha: ${datos.fecha}  —  Hora: ${datos.horaInicio}`);

    const butacasTexto = datos.butacas.map(b => `${b.fila}${b.numero}${b.tipo === 'vip' ? ' (VIP)' : ''}`).join(', ');
    escribir(`Butacas: ${butacasTexto}`);

    if (datos.candyCarrito.length > 0) {
      escribir(`Candy bar: ${datos.candyCarrito.map(i => `${i.cantidad}x ${i.nombre}`).join(', ')}`);
    }

    // Combos comprados, con lo que incluye cada uno (se retira con este mismo QR)
    if (datos.combos.length > 0) {
      const comboTexto = datos.combos
        .map(c => `${c.cantidad}x ${c.nombre} (${c.items.map(it => `${it.cantidad}x ${it.nombre}`).join(', ')})`)
        .join('; ');
      escribir(`Combos: ${comboTexto}`);
    }

    // SPRINT: el cliente pidió que TODA entrada de una película con restricción lo aclare
    if (datos.restriccionEdad) {
      y += 2;
      escribir(`ATENCIÓN: película con restricción de edad (+${datos.restriccionEdad}). Debe asistir un adulto.`, 12, true);
    }

    y += 2;
    escribir(`Total: $${total.toFixed(2)}`, 13, true);

    // QR centrado abajo, es lo que se escanea en la puerta
    y += 6;
    doc.addImage(qrDataUrl, 'PNG', 65, y, 80, 80);
    y += 88;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Código: ${qrCodigo}`, 65, y);

    return doc.output('blob');
  }
}