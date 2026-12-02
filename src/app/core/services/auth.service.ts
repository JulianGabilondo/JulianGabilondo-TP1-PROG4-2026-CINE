import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Perfil, RegistroData } from '../../models/usuario.model';
import { Permiso, PERMISOS_ADMIN } from '../../models/permiso.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private perfilSignal = signal<Perfil | null>(null);
  // SPRINT: permisos del rol del usuario (el admin los tiene todos de forma implícita)
  private permisosSignal = signal<Set<string>>(new Set());

  perfil = this.perfilSignal.asReadonly();
  estaLogueado = computed(() => this.perfilSignal() !== null);
  esAdmin = computed(() => this.perfilSignal()?.rol === 'admin');

  // true si es admin o su rol incluye al menos un permiso del panel de administración
  tieneAccesoAdmin = computed(
    () => this.esAdmin() || PERMISOS_ADMIN.some(p => this.permisosSignal().has(p))
  );

  // Ahora "empleado" significa "puede validar QR", sea cual sea el nombre de su rol
  esEmpleado = computed(() => this.tienePermiso('validar_qr'));

  // SPRINT: vuelve a leer el perfil (por ejemplo, cuando cambió el crédito desde la base)
  async recargarPerfil() {
    const id = this.perfilSignal()?.id;
    if (id) await this.cargarPerfil(id);
  }

  // Se resuelve cuando termina el intento de restaurar la sesión al cargar la app.
  // Los guards la esperan para no decidir con el perfil todavía vacío.
  sesionLista: Promise<void>;

  constructor(private supabaseService: SupabaseService) {
    this.sesionLista = this.restaurarSesion();
    this.escucharCambiosDeSesion();
  }

  tienePermiso(permiso: Permiso): boolean {
    return this.esAdmin() || this.permisosSignal().has(permiso);
  }

  private async restaurarSesion() {
    const { data } = await this.supabaseService.client.auth.getSession();
    if (data.session?.user) {
      await this.cargarPerfil(data.session.user.id);
    }
  }

  private escucharCambiosDeSesion() {
    this.supabaseService.client.auth.onAuthStateChange((_event, session) => {
      // setTimeout: llamar a Supabase dentro de este callback puede trabar la librería
      setTimeout(async () => {
        if (session?.user) {
          await this.cargarPerfil(session.user.id);
        } else {
          this.perfilSignal.set(null);
          this.permisosSignal.set(new Set());
        }
      }, 0);
    });
  }

  private async cargarPerfil(userId: string) {
    const { data, error } = await this.supabaseService.client
      .from('perfiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) return;

    this.perfilSignal.set(data as Perfil);
    await this.cargarPermisos((data as Perfil).rol);
  }

  private async cargarPermisos(nombreRol: string) {
    if (nombreRol === 'admin') {
      this.permisosSignal.set(new Set());
      return;
    }

    const { data } = await this.supabaseService.client
      .from('rol_permisos')
      .select('permiso, roles!inner(nombre)')
      .eq('roles.nombre', nombreRol);

    this.permisosSignal.set(new Set((data ?? []).map((r: any) => r.permiso)));
  }

  async registrarse(datos: RegistroData): Promise<{ error: string | null }> {
    const { data, error } = await this.supabaseService.client.auth.signUp({
      email: datos.email,
      password: datos.password,
      options: {
        data: {
          nombre: datos.nombre,
          apellido: datos.apellido,
          fecha_nacimiento: datos.fecha_nacimiento,
          tipo_sangre: datos.tipo_sangre ?? null,
          color_ojos: datos.color_ojos ?? null,
          dias_vacaciones: datos.dias_vacaciones ?? null
        }
      }
    });

    if (error || !data.user) {
      return { error: error?.message ?? 'No se pudo crear el usuario' };
    }

    if (data.session) {
      await this.cargarPerfil(data.user.id);
    }

    return { error: null };
  }

  async login(email: string, password: string): Promise<{ error: string | null }> {
    const { data, error } = await this.supabaseService.client.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.user) {
      return { error: error?.message ?? 'Credenciales inválidas' };
    }

    await this.cargarPerfil(data.user.id);
    return { error: null };
  }

  async logout() {
    await this.supabaseService.client.auth.signOut();
    this.perfilSignal.set(null);
    this.permisosSignal.set(new Set());
  }
}