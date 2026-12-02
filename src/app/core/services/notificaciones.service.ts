import { Injectable, signal, computed, effect, untracked } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';

export interface Notificacion {
  id: number;
  tipo: string; // espera_turno | espera_vencida | espera_cerrada | funcion_cancelada
  titulo: string;
  mensaje: string;
  datos: Record<string, any>;
  leida: boolean;
  created_at: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotificacionesService {
  private listaSignal = signal<Notificacion[]>([]);
  lista = this.listaSignal.asReadonly();
  noLeidas = computed(() => this.listaSignal().filter(n => !n.leida).length);

  // Estado del permiso de notificaciones del navegador ('default' | 'granted' | 'denied')
  permisoPush = signal<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  private canal: RealtimeChannel | null = null;

  // computed: solo cambia cuando cambia el id, no cuando se recarga el perfil
  private usuarioId = computed(() => this.authService.perfil()?.id ?? null);

  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService
  ) {
    // Al loguearse empieza a escuchar; al salir corta el canal
    effect(() => {
      const id = this.usuarioId();
      untracked(() => (id ? this.iniciar(id) : this.detener()));
    });
  }

  private async iniciar(usuarioId: string) {
    this.detener();

    const { data } = await this.supabaseService.client
      .from('notificaciones')
      .select('*')
      .eq('usuario_id', usuarioId)
      .order('created_at', { ascending: false })
      .limit(30);

    this.listaSignal.set((data ?? []) as Notificacion[]);

    // Realtime: cada INSERT en `notificaciones` para este usuario llega acá al instante
    this.canal = this.supabaseService.client
      .channel(`notificaciones-${usuarioId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notificaciones', filter: `usuario_id=eq.${usuarioId}` },
        payload => this.alLlegar(payload.new as Notificacion)
      )
      .subscribe();
  }

  private detener() {
    if (this.canal) {
      this.supabaseService.client.removeChannel(this.canal);
      this.canal = null;
    }
    this.listaSignal.set([]);
  }

  private alLlegar(n: Notificacion) {
    this.listaSignal.update(lista => [n, ...lista]);
    this.mostrarEnSistema(n);

    // El crédito cambió en la base: refrescamos el perfil para que se vea en pantalla
    if (n.tipo === 'funcion_cancelada') {
      this.authService.recargarPerfil();
    }
  }

  // Notificación del sistema operativo vía service worker (PWA). Solo si el usuario dio permiso.
  private async mostrarEnSistema(n: Notificacion) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

    const opciones: NotificationOptions = { body: n.mensaje, tag: `notif-${n.id}` };
    const registro = await navigator.serviceWorker?.getRegistration();

    if (registro) {
      registro.showNotification(n.titulo, opciones);
    } else {
      new Notification(n.titulo, opciones); // en dev el service worker está desactivado
    }
  }

  // Hay que llamarlo desde un click del usuario (el navegador no deja pedirlo "solo")
  async pedirPermiso() {
    if (typeof Notification === 'undefined') return;
    this.permisoPush.set(await Notification.requestPermission());
  }

  async marcarTodasLeidas() {
    const id = this.usuarioId();
    if (!id || this.noLeidas() === 0) return;

    await this.supabaseService.client
      .from('notificaciones')
      .update({ leida: true })
      .eq('usuario_id', id)
      .eq('leida', false);

    this.listaSignal.update(lista => lista.map(n => ({ ...n, leida: true })));
  }
}