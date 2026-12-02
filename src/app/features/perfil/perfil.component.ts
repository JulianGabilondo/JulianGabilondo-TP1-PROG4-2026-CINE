import { Component, OnInit, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { Router, RouterLink } from '@angular/router'; // SPRINT: RouterLink para los links de los avisos
import { MisEntradasService, EntradaUsuario } from '../../core/services/mis-entradas.service';
import { MisPeliculasService, PeliculaVista } from '../../core/services/mis-peliculas.service';
import { CanjesService, CanjeConDetalle } from '../../core/services/canjes.service';
import { ListaEsperaService, ListaEsperaItem } from '../../core/services/lista-espera.service'; // SPRINT
import { NotificacionesService, Notificacion } from '../../core/services/notificaciones.service'; // SPRINT

// SPRINT: se suman las pestañas "espera" (listas de espera) y "avisos" (notificaciones)
type PestanaPerfil = 'entradas' | 'peliculas' | 'canjes' | 'espera' | 'avisos';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './perfil.component.html',
  styleUrl: './perfil.component.scss'
})
export class PerfilComponent implements OnInit {
  pestanaActiva = signal<PestanaPerfil>('entradas');

  misEntradas = signal<EntradaUsuario[]>([]);
  misPeliculas = signal<PeliculaVista[]>([]);
  misCanjes = signal<CanjeConDetalle[]>([]); // SPRINT: historial de puntos canjeados

  cancelandoId = signal<number | null>(null);
  mensaje = signal<string | null>(null);

  constructor(
    public authService: AuthService,
    private misEntradasService: MisEntradasService,
    private misPeliculasService: MisPeliculasService,
    private canjesService: CanjesService,
    public listaEsperaService: ListaEsperaService,       // SPRINT: público para usarlo en el template
    public notificacionesService: NotificacionesService, // SPRINT: público para usarlo en el template
    private router: Router
  ) {}

  async ngOnInit() {
    // SPRINT: el crédito pudo cambiar desde la base (por ejemplo, si el cine canceló una función)
    await this.authService.recargarPerfil();
    await this.cargarEntradas();
    this.misPeliculas.set(await this.misPeliculasService.obtenerMisPeliculas());
    this.misCanjes.set(await this.canjesService.obtenerMisCanjes());
    await this.listaEsperaService.obtenerMisListas(); // SPRINT
  }

  private async cargarEntradas() {
    const todas = await this.misEntradasService.obtenerMisEntradas();
    // SPRINT: las canceladas por el propio usuario se ocultan, pero las de una función
    // cancelada por el cine se muestran, para ofrecerle reubicarse en otra función
    this.misEntradas.set(todas.filter(e => !e.cancelada || e.funcionCancelada));
  }

  async cambiarPestana(p: PestanaPerfil) {
    this.pestanaActiva.set(p);

    // SPRINT: al abrir "espera" se refresca la posición; al abrir "avisos" se marcan como leídos
    if (p === 'espera') await this.listaEsperaService.obtenerMisListas();
    if (p === 'avisos') await this.notificacionesService.marcarTodasLeidas();
  }

  puedeCancelarse(entrada: EntradaUsuario): boolean {
    return this.misEntradasService.puedeCancelarse(entrada);
  }

  async cancelar(entrada: EntradaUsuario) {
    if (!confirm('¿Cancelar esta entrada? El importe quedará como crédito en tu cuenta.')) return;

    this.cancelandoId.set(entrada.id);
    const { error } = await this.misEntradasService.cancelar(entrada);
    this.cancelandoId.set(null);

    if (error) {
      this.mensaje.set(error);
      return;
    }

    this.mensaje.set('Entrada cancelada. El crédito ya está disponible en tu cuenta.');
    await this.authService.recargarPerfil(); // SPRINT: antes el header seguía mostrando el crédito viejo
    await this.cargarEntradas();
  }

  // SPRINT: salir de una lista de espera desde el perfil
  async salirDeLista(item: ListaEsperaItem) {
    const { error } = await this.listaEsperaService.salir(item.funcionId);
    this.mensaje.set(error ?? 'Saliste de la lista de espera.');
  }

  // SPRINT: pedir permiso de notificaciones del navegador (el navegador exige que sea desde un click)
  async activarNotificaciones() {
    await this.notificacionesService.pedirPermiso();
  }

  // SPRINT: a dónde lleva el botón de cada tipo de aviso (null = el aviso no tiene acción)
  accionDeAviso(n: Notificacion): { ruta: (string | number)[]; texto: string } | null {
    if (n.tipo === 'espera_turno') {
      return { ruta: ['/compra', n.datos['funcion_id']], texto: 'Ir a comprar' };
    }
    if (n.tipo === 'funcion_cancelada') {
      // Reubicarse = elegir otra función de la misma película y pagar usando el crédito acreditado
      return { ruta: ['/pelicula', n.datos['pelicula_id']], texto: 'Reubicarme en otra función' };
    }
    return null;
  }

  async cerrarSesion() {
    await this.authService.logout();
    this.router.navigate(['/']);
  }
}