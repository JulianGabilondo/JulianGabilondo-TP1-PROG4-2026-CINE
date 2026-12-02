import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { Cupon } from '../../models/candy.model';

@Injectable({
  providedIn: 'root'
})
export class CuponesService {
  // SPRINT: porcentajes VIGENTES de los cupones automáticos, leídos de la base.
  // Antes el "20%" estaba escrito a mano en el código y no seguía lo que configurara el admin.
  private porcentajesAutomaticos = signal<Record<string, number>>({});

  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {}

  // SPRINT: hay que llamarlo al entrar al checkout, antes de mostrar los cupones disponibles
  async cargarCuponesAutomaticos() {
    const { data } = await this.supabaseService.client
      .from('cupones')
      .select('tipo, porcentaje_descuento')
      .eq('activo', true)
      .in('tipo', ['bienvenida', 'edad_mayor_50']);

    const mapa: Record<string, number> = {};
    for (const c of data ?? []) {
      mapa[c.tipo] = c.porcentaje_descuento;
    }
    this.porcentajesAutomaticos.set(mapa);
  }

  // Busca cupón por código escrito a mano (promocional)
  async buscarPorCodigo(codigo: string): Promise<{ cupon: Cupon | null; error: string | null }> {
    // SPRINT: los códigos se guardan en mayúsculas. Se compara con eq (no ilike), porque ilike
    // interpretaría % y _ como comodines y alguien podría "adivinar" cualquier cupón escribiendo %.
    const { data, error } = await this.supabaseService.client
      .from('cupones')
      .select('*')
      .eq('codigo', codigo.trim().toUpperCase())
      .eq('activo', true)
      .eq('tipo', 'promocional')
      .maybeSingle();

    if (error || !data) {
      return { cupon: null, error: 'Cupón inválido o vencido' };
    }
    return { cupon: data as Cupon, error: null };
  }

  // Cupones automáticos a los que el usuario logueado tiene derecho
  // (bienvenida si no lo usó, o por edad si es mayor de 50).
  // SPRINT: solo se ofrece si hay un cupón ACTIVO de ese tipo, con el porcentaje real.
  cuponesAutomaticosDisponibles(): { tipo: string; label: string }[] {
    const perfil = this.authService.perfil();
    if (!perfil) return [];

    const porcentajes = this.porcentajesAutomaticos(); // al leer el signal, el checkout se actualiza solo
    const disponibles: { tipo: string; label: string }[] = [];

    if (!perfil.cupon_bienvenida_usado && porcentajes['bienvenida'] !== undefined) {
      disponibles.push({
        tipo: 'bienvenida',
        label: `${porcentajes['bienvenida']}% de descuento — primera compra`
      });
    }

    const edad = this.calcularEdad(perfil.fecha_nacimiento);
    if (edad >= 50 && porcentajes['edad_mayor_50'] !== undefined) {
      disponibles.push({
        tipo: 'edad_mayor_50',
        label: `${porcentajes['edad_mayor_50']}% de descuento por edad`
      });
    }

    return disponibles;
  }

  private calcularEdad(fechaNacimiento: string): number {
    const hoy = new Date();
    const nacimiento = new Date(fechaNacimiento);
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mesActual = hoy.getMonth() - nacimiento.getMonth();
    if (mesActual < 0 || (mesActual === 0 && hoy.getDate() < nacimiento.getDate())) {
      edad--;
    }
    return edad;
  }

  // SPRINT: .maybeSingle() devuelve null (sin error) si no hay fila, en lugar del 406 de .single()
  async obtenerCuponPorTipo(tipo: string): Promise<Cupon | null> {
    const { data, error } = await this.supabaseService.client
      .from('cupones')
      .select('*')
      .eq('tipo', tipo)
      .eq('activo', true)
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();

    return error ? null : (data as Cupon | null);
  }
}