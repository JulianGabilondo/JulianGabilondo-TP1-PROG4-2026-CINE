import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';

// bienvenida y edad_mayor_50 son automáticos (se ofrecen solos en el checkout);
// promocional se aplica escribiendo un código a mano
export type TipoCupon = 'bienvenida' | 'edad_mayor_50' | 'promocional';

export interface CuponAdmin {
  id: number;
  codigo: string | null;
  porcentaje_descuento: number;
  tipo: TipoCupon;
  activo: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class CuponesAdminService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  async listar(): Promise<CuponAdmin[]> {
    const { data, error } = await this.supabaseService.client
      .from('cupones')
      .select('id, codigo, porcentaje_descuento, tipo, activo')
      .order('tipo', { ascending: true })
      .order('id', { ascending: true });

    return error ? [] : (data as CuponAdmin[]);
  }

  async crear(tipo: TipoCupon, porcentaje: number, codigo: string): Promise<{ error: string | null }> {
    // Los códigos se guardan siempre en mayúsculas: así el cliente puede escribirlo como quiera
    const codigoFinal = tipo === 'promocional' ? codigo.trim().toUpperCase() : null;

    const { error } = await this.supabaseService.client
      .from('cupones')
      .insert({ tipo, porcentaje_descuento: porcentaje, codigo: codigoFinal, activo: true });

    if (error) return { error: this.traducirError(error.code, tipo) };

    await this.registrarLog('crear_cupon', { tipo, porcentaje, codigo: codigoFinal });
    return { error: null };
  }

  async cambiarPorcentaje(cupon: CuponAdmin, porcentaje: number): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client
      .from('cupones')
      .update({ porcentaje_descuento: porcentaje })
      .eq('id', cupon.id);

    if (error) return { error: this.traducirError(error.code, cupon.tipo) };

    await this.registrarLog('modificar_cupon', {
      cupon_id: cupon.id,
      tipo: cupon.tipo,
      porcentaje_anterior: cupon.porcentaje_descuento,
      porcentaje_nuevo: porcentaje
    });
    return { error: null };
  }

  async cambiarEstado(cupon: CuponAdmin, activo: boolean): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client
      .from('cupones')
      .update({ activo })
      .eq('id', cupon.id);

    // Reactivar un automático cuando ya hay otro activo viola el índice único
    if (error) return { error: this.traducirError(error.code, cupon.tipo) };

    await this.registrarLog(activo ? 'activar_cupon' : 'desactivar_cupon', {
      cupon_id: cupon.id,
      tipo: cupon.tipo
    });
    return { error: null };
  }

  private traducirError(codigo: string | undefined, tipo: TipoCupon): string {
    // 23505 = violó un índice único; 23514 = violó el check del porcentaje
    if (codigo === '23505') {
      return tipo === 'promocional'
        ? 'Ya existe un cupón con ese código.'
        : 'Ya hay un cupón activo de ese tipo. Cambiale el porcentaje o desactivalo antes de crear otro.';
    }
    if (codigo === '23514') return 'El porcentaje tiene que estar entre 1 y 100.';
    return 'No se pudo guardar el cupón. Revisá tus permisos e intentá de nuevo.';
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