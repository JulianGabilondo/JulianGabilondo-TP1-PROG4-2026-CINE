import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Permiso } from '../../models/permiso.model';

export interface Rol {
  id: number;
  nombre: string;
  descripcion: string | null;
  es_sistema: boolean;
  permisos: Permiso[];
}

@Injectable({
  providedIn: 'root'
})
export class RolesService {
  constructor(private supabaseService: SupabaseService) {}

  async listar(): Promise<Rol[]> {
    const { data, error } = await this.supabaseService.client
      .from('roles')
      .select('id, nombre, descripcion, es_sistema, rol_permisos(permiso)')
      .order('es_sistema', { ascending: false })
      .order('nombre');

    if (error || !data) return [];

    return (data as any[]).map(r => ({
      id: r.id,
      nombre: r.nombre,
      descripcion: r.descripcion,
      es_sistema: r.es_sistema,
      permisos: (r.rol_permisos ?? []).map((p: any) => p.permiso)
    }));
  }

  // id = null crea un rol nuevo; con id, actualiza descripción y permisos.
  // Todo ocurre dentro de la función guardar_rol de Postgres (atómico).
  async guardar(
    id: number | null,
    nombre: string,
    descripcion: string,
    permisos: Permiso[]
  ): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client.rpc('guardar_rol', {
      p_id: id,
      p_nombre: nombre,
      p_descripcion: descripcion,
      p_permisos: permisos
    });

    return { error: error?.message ?? null };
  }

  async eliminar(id: number): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client.from('roles').delete().eq('id', id);

    if (error?.code === '23503') {
      return { error: 'No se puede borrar: hay usuarios que tienen este rol asignado.' };
    }
    return { error: error?.message ?? null };
  }
}