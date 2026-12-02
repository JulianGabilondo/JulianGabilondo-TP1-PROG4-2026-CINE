import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';

export interface CanjeConDetalle {
  id: number;
  puntosUsados: number;
  createdAt: string;
  // SPRINT: texto listo para mostrar, ej: "2 entradas gratis" o "1× Pochoclo grande"
  descripcion: string;
  // SPRINT: true si la compra se canceló y los puntos volvieron al usuario
  reembolsado: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class CanjesService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  async obtenerMisCanjes(): Promise<CanjeConDetalle[]> {
    const usuarioId = this.authService.perfil()?.id;
    if (!usuarioId) return [];

    const { data, error } = await this.supabaseService.client
      .from('canjes_puntos')
      .select('id, puntos_usados, created_at, producto_id, cantidad, reembolsado')
      .eq('usuario_id', usuarioId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];

    // Los nombres de producto se piden aparte, así no dependemos del nombre de la clave foránea
    const idsProductos = [...new Set(data.map((c: any) => c.producto_id).filter((id: number | null) => id !== null))];
    const nombres = new Map<number, string>();

    if (idsProductos.length > 0) {
      const { data: productos } = await this.supabaseService.client
        .from('candy_productos')
        .select('id, nombre')
        .in('id', idsProductos);

      for (const p of productos ?? []) nombres.set(p.id, p.nombre);
    }

    return (data as any[]).map(c => ({
      id: c.id,
      puntosUsados: c.puntos_usados,
      createdAt: c.created_at,
      // producto_id nulo = fue una entrada gratis
      descripcion: c.producto_id
        ? `${c.cantidad}× ${nombres.get(c.producto_id) ?? 'Producto'}`
        : `${c.cantidad} ${c.cantidad === 1 ? 'entrada gratis' : 'entradas gratis'}`,
      reembolsado: c.reembolsado
    }));
  }

  // SPRINT: cuántos puntos cuesta una entrada gratis. null = el canje de entradas está deshabilitado.
  async obtenerCostoEntradaGratis(): Promise<number | null> {
    const { data } = await this.supabaseService.client
      .from('configuracion')
      .select('valor')
      .eq('clave', 'puntos_entrada_gratis')
      .maybeSingle();

    return data ? Number(data.valor) : null;
  }
}