import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { CandyProducto } from '../../models/candy.model';

const CLAVE_ENTRADA_GRATIS = 'puntos_entrada_gratis';

@Injectable({
  providedIn: 'root'
})
export class RecompensasAdminService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  // null = el canje de entradas por puntos está deshabilitado
  async obtenerCostoEntrada(): Promise<number | null> {
    const { data } = await this.supabaseService.client
      .from('configuracion')
      .select('valor')
      .eq('clave', CLAVE_ENTRADA_GRATIS)
      .maybeSingle();

    return data ? Number(data.valor) : null;
  }

  // puntos = null deshabilita el canje de entradas (se borra la configuración)
  async guardarCostoEntrada(puntos: number | null): Promise<{ error: string | null }> {
    const { error } = puntos === null
      ? await this.supabaseService.client.from('configuracion').delete().eq('clave', CLAVE_ENTRADA_GRATIS)
      : await this.supabaseService.client
          .from('configuracion')
          .upsert({ clave: CLAVE_ENTRADA_GRATIS, valor: puntos }, { onConflict: 'clave' });

    if (error) return { error: 'No se pudo guardar. Revisá tus permisos e intentá de nuevo.' };

    await this.registrarLog('configurar_puntos_entrada', { puntos });
    return { error: null };
  }

  async obtenerProductos(): Promise<CandyProducto[]> {
    const { data, error } = await this.supabaseService.client
      .from('candy_productos')
      .select('*')
      .eq('activo', true)
      .order('nombre');

    return error ? [] : (data as CandyProducto[]);
  }

  // puntos = null quita el producto de las recompensas canjeables
  async guardarPuntosProducto(producto: CandyProducto, puntos: number | null): Promise<{ error: string | null }> {
    const { data, error } = await this.supabaseService.client
      .from('candy_productos')
      .update({ puntos_canje: puntos })
      .eq('id', producto.id)
      .select('id');

    // Si el RLS no deja actualizar, Supabase no da error: simplemente no toca ninguna fila
    if (error || !data || data.length === 0) {
      return { error: 'No se pudo guardar. Revisá tus permisos e intentá de nuevo.' };
    }

    await this.registrarLog('configurar_puntos_producto', {
      producto_id: producto.id,
      nombre: producto.nombre,
      puntos_anteriores: producto.puntos_canje,
      puntos_nuevos: puntos
    });
    return { error: null };
  }

  // Log de actividad, pedido en los emails del cliente
  private async registrarLog(accion: string, detalle: Record<string, unknown>) {
    const usuarioId = this.authService.perfil()?.id;
    if (!usuarioId) return;

    await this.supabaseService.client
      .from('log_actividad')
      .insert({ usuario_id: usuarioId, accion, detalle });
  }
}