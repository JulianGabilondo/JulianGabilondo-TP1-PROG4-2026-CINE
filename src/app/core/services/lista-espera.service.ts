import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface ListaEsperaItem {
  funcionId: number;
  peliculaId: number;
  peliculaTitulo: string;
  fecha: string;
  horaInicio: string;
  posicion: number;
  estado: 'esperando' | 'notificado'; // notificado = es su turno de comprar
  expiraAt: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ListaEsperaService {
  private misListasSignal = signal<ListaEsperaItem[]>([]);
  misListas = this.misListasSignal.asReadonly();

  constructor(private supabaseService: SupabaseService) {}

  // La posición la calcula Postgres (mis_listas_espera): el cliente no puede ver las filas de otros
  async obtenerMisListas(): Promise<ListaEsperaItem[]> {
    const { data, error } = await this.supabaseService.client.rpc('mis_listas_espera');

    if (error || !data) {
      this.misListasSignal.set([]);
      return [];
    }

    const items = (data as any[]).map(r => ({
      funcionId: r.funcion_id,
      peliculaId: r.pelicula_id,
      peliculaTitulo: r.pelicula_titulo,
      fecha: r.fecha,
      horaInicio: String(r.hora_inicio).slice(0, 5),
      posicion: r.posicion,
      estado: r.estado,
      expiraAt: r.expira_at
    })) as ListaEsperaItem[];

    this.misListasSignal.set(items);
    return items;
  }

  estaAnotado(funcionId: number): boolean {
    return this.misListasSignal().some(i => i.funcionId === funcionId);
  }

  // true si ya le avisaron que puede comprar (las butacas están retenidas a su nombre)
  tengoTurno(funcionId: number): boolean {
    return this.misListasSignal().some(i => i.funcionId === funcionId && i.estado === 'notificado');
  }

  async unirse(funcionId: number): Promise<{ posicion: number | null; error: string | null }> {
    const { data, error } = await this.supabaseService.client.rpc('unirse_lista_espera', {
      p_funcion_id: funcionId
    });

    if (error) return { posicion: null, error: error.message };

    await this.obtenerMisListas();
    return { posicion: data as number, error: null };
  }

  async salir(funcionId: number): Promise<{ error: string | null }> {
    const { error } = await this.supabaseService.client.rpc('salir_lista_espera', {
      p_funcion_id: funcionId
    });

    if (!error) await this.obtenerMisListas();
    return { error: error?.message ?? null };
  }
}