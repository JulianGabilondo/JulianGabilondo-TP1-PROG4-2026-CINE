import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { Combo, SELECT_COMBO, mapearCombo } from '../../models/candy.model';

export interface DatosNuevoCombo {
  nombre: string;
  precioFijo: number;
  cantidadEntradas: number;
  destacado: boolean;
  items: { producto_id: number; cantidad: number }[];
}

@Injectable({
  providedIn: 'root'
})
export class CombosAdminService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  // Todos los combos, también los inactivos (el RLS deja verlos solo a quien administra productos)
  async listar(): Promise<Combo[]> {
    const { data, error } = await this.supabaseService.client
      .from('combos')
      .select(SELECT_COMBO)
      .order('id', { ascending: false });

    return error || !data ? [] : (data as any[]).map(mapearCombo);
  }

  // El combo y su contenido se crean juntos dentro de una función de Postgres (atómico)
  async crear(datos: DatosNuevoCombo): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client.rpc('crear_combo', {
      p_nombre: datos.nombre,
      p_precio: datos.precioFijo,
      p_entradas: datos.cantidadEntradas,
      p_destacado: datos.destacado,
      p_items: datos.items
    });

    // El mensaje viene de la propia función (raise exception), ya está en castellano
    return { error: error?.message ?? null };
  }

  async cambiarDestacado(combo: Combo, destacado: boolean): Promise<{ error: string | null }> {
    return this.actualizar(combo, { destacado }, destacado ? 'destacar_combo' : 'quitar_destacado_combo');
  }

  async cambiarActivo(combo: Combo, activo: boolean): Promise<{ error: string | null }> {
    return this.actualizar(combo, { activo }, activo ? 'activar_combo' : 'desactivar_combo');
  }

  private async actualizar(combo: Combo, cambios: Record<string, boolean>, accion: string): Promise<{ error: string | null }> {
    const { data, error } = await this.supabaseService.client
      .from('combos')
      .update(cambios)
      .eq('id', combo.id)
      .select('id');

    // Si el RLS no deja actualizar, Supabase no da error: simplemente no toca ninguna fila
    if (error || !data || data.length === 0) {
      return { error: 'No se pudo guardar. Revisá tus permisos e intentá de nuevo.' };
    }

    await this.registrarLog(accion, { combo_id: combo.id, nombre: combo.nombre });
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