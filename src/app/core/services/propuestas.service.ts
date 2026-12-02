import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { PropuestaPelicula } from '../../models/propuesta.model';

@Injectable({
  providedIn: 'root'
})
export class PropuestasService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  // Propuestas del usuario logueado (la pendiente, si hay, queda primera)
  async obtenerMisPropuestas(): Promise<PropuestaPelicula[]> {
    const usuarioId = this.authService.perfil()?.id;
    if (!usuarioId) return [];

    const { data, error } = await this.supabaseService.client
      .from('propuestas_peliculas')
      .select('*')
      .eq('usuario_id', usuarioId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    const lista = data as PropuestaPelicula[];
    return [...lista.filter(p => p.estado === 'pendiente'), ...lista.filter(p => p.estado !== 'pendiente')];
  }

  async crear(titulo: string, descripcion: string, motivo: string): Promise<{ error: string | null }> {
    const usuarioId = this.authService.perfil()?.id;
    if (!usuarioId) return { error: 'Iniciá sesión para proponer una película.' };

    const { error } = await this.supabaseService.client
      .from('propuestas_peliculas')
      .insert({ usuario_id: usuarioId, titulo, descripcion, motivo });

    // 23505 = violó el índice único "una pendiente por usuario"
    if (error?.code === '23505') {
      return { error: 'Ya tenés una propuesta pendiente. Esperá a que el cine la revise.' };
    }
    return { error: error?.message ?? null };
  }

  // ---- Lado administración ----

  async listarParaAdmin(): Promise<PropuestaPelicula[]> {
    const { data, error } = await this.supabaseService.client
      .from('propuestas_peliculas')
      .select('*, perfiles!propuestas_peliculas_usuario_id_fkey(nombre, apellido)')
      .order('created_at', { ascending: false });

    if (error || !data) return [];

    const lista = (data as any[]).map(p => ({
      ...p,
      autor_nombre: p.perfiles ? `${p.perfiles.nombre} ${p.perfiles.apellido}` : 'Usuario'
    })) as PropuestaPelicula[];

    // Las pendientes arriba, que son las que hay que atender
    return [...lista.filter(p => p.estado === 'pendiente'), ...lista.filter(p => p.estado !== 'pendiente')];
  }

  async resolver(id: number, estado: 'aceptada' | 'rechazada'): Promise<{ error: string | null }> {
    const adminId = this.authService.perfil()?.id;

    const { data, error } = await this.supabaseService.client
      .from('propuestas_peliculas')
      .update({ estado, resuelta_at: new Date().toISOString(), resuelta_por: adminId })
      .eq('id', id)
      .eq('estado', 'pendiente') // evita resolver dos veces la misma propuesta
      .select('id');

    if (error) return { error: error.message };
    if (!data || data.length === 0) return { error: 'Esa propuesta ya fue resuelta.' };

    await this.supabaseService.client
      .from('log_actividad')
      .insert({ usuario_id: adminId, accion: `propuesta_${estado}`, detalle: { propuesta_id: id } });

    return { error: null };
  }
}