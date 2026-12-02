import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CandyProducto, Combo, SELECT_COMBO, mapearCombo } from '../../models/candy.model';

@Injectable({
  providedIn: 'root'
})
export class CandyService {
  constructor(private supabaseService: SupabaseService) {}

  async obtenerProductos(): Promise<CandyProducto[]> {
    const { data, error } = await this.supabaseService.client
      .from('candy_productos')
      .select('*')
      .eq('activo', true);

    return error ? [] : (data as CandyProducto[]);
  }

  // SPRINT: combos activos CON su contenido, los destacados primero.
  // Un combo sin productos (los que se cargaban antes) no se ofrece.
  async obtenerCombos(): Promise<Combo[]> {
    const { data, error } = await this.supabaseService.client
      .from('combos')
      .select(SELECT_COMBO)
      .eq('activo', true)
      .order('destacado', { ascending: false })
      .order('nombre', { ascending: true });

    if (error || !data) return [];

    return (data as any[]).map(mapearCombo).filter(c => c.items.length > 0);
  }
}