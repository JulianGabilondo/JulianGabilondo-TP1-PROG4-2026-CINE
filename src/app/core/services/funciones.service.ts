import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Funcion } from '../../models/resena.model';
import { InfoPreventa, calcularPreventa, hoyLocal } from '../../shared/preventa'; // SPRINT

// La función + un flag que dice si está agotada.
// "Agotada" = vendidas >= butacas de la sala, o hay un turno de lista de espera
// reteniendo las butacas que se liberaron.
export interface FuncionConDisponibilidad extends Funcion {
  agotada: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class FuncionesService {
  constructor(private supabaseService: SupabaseService) {}

  async obtenerPorPelicula(peliculaId: number): Promise<FuncionConDisponibilidad[]> {
    // SPRINT: hoyLocal() en vez de toISOString(): en Argentina, después de las 21hs
    // toISOString() ya devolvía el día siguiente y ocultaba las funciones de hoy
    const hoy = hoyLocal();

    const { data, error } = await this.supabaseService.client
      .from('funciones')
      .select('*')
      .eq('pelicula_id', peliculaId)
      .eq('cancelada', false) // las funciones canceladas por el cine no se ofrecen
      .gte('fecha', hoy)
      .order('fecha', { ascending: true })
      .order('hora_inicio', { ascending: true });

    // Si no hay funciones salimos acá: un .in() con lista vacía puede dar error
    if (error || !data || data.length === 0) return [];
    const funciones = data as Funcion[];

    // Consultamos la vista de disponibilidad para saber cuáles están agotadas
    const { data: disponibilidad } = await this.supabaseService.client
      .from('vista_disponibilidad_funciones')
      .select('funcion_id, total_butacas, vendidas, turno_en_curso')
      .in('funcion_id', funciones.map(f => f.id));

    const agotadas = new Set(
      (disponibilidad ?? [])
        .filter((d: any) => d.vendidas >= d.total_butacas || d.turno_en_curso)
        .map((d: any) => d.funcion_id)
    );

    return funciones.map(f => ({ ...f, agotada: agotadas.has(f.id) }));
  }

  // Trae también restriccion_edad (validar la compra) y los datos de preventa (precio y apertura de venta).
  // Con select('*') ya viene también `cancelada`, que usa el checkout.
  async obtenerPorId(funcionId: number): Promise<{
    funcion: Funcion;
    peliculaTitulo: string;
    restriccionEdad: number | null;
    salaId: number;
    salaNombre: string;
    preventa: InfoPreventa; // SPRINT
  } | null> {
    const { data, error } = await this.supabaseService.client
      .from('funciones')
      .select('*, peliculas(titulo, restriccion_edad, fecha_estreno, precio_preventa, dias_preventa), salas(id, nombre)')
      .eq('id', funcionId)
      .single();

    if (error || !data) return null;

    const { peliculas, salas, ...funcion } = data as any;

    return {
      funcion: funcion as Funcion,
      peliculaTitulo: peliculas?.titulo ?? '',
      restriccionEdad: peliculas?.restriccion_edad ?? null,
      salaId: salas?.id,
      salaNombre: salas?.nombre ?? '',
      preventa: calcularPreventa(peliculas ?? {}) // SPRINT: si no vino la película, se trata como "sin preventa"
    };
  }
}