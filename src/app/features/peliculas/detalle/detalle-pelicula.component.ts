import { Component, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { KeyValuePipe } from '@angular/common';
import { PeliculasService, Pelicula } from '../../../core/services/peliculas.service';
import { ResenasService } from '../../../core/services/resenas.service';
import { FuncionesService, FuncionConDisponibilidad } from '../../../core/services/funciones.service';
import { AuthService } from '../../../core/services/auth.service';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { calcularPreventa, formatearFecha } from '../../../shared/preventa'; // SPRINT
import { Resena } from '../../../models/resena.model';

@Component({
  selector: 'app-detalle-pelicula',
  standalone: true,
  imports: [RouterLink, FormsModule, KeyValuePipe],
  templateUrl: './detalle-pelicula.component.html',
  styleUrl: './detalle-pelicula.component.scss'
})
export class DetallePeliculaComponent implements OnInit {
  pelicula = signal<Pelicula | null>(null);
  resenas = signal<Resena[]>([]);
  funciones = signal<FuncionConDisponibilidad[]>([]);

  nuevaEstrellas = signal(5);
  nuevoComentario = signal('');
  errorResena = signal<string | null>(null);

  // Resultado de anotarse / salir de una lista de espera
  mensajeEspera = signal<string | null>(null);

  // SPRINT: en qué fase de preventa está la película (null mientras carga)
  preventa = computed(() => {
    const peli = this.pelicula();
    return peli ? calcularPreventa(peli) : null;
  });

  // SPRINT: se expone la función para usarla en el template
  formatearFecha = formatearFecha;

  funcionesPorFecha = computed(() => {
    const grupos = new Map<string, FuncionConDisponibilidad[]>();
    for (const f of this.funciones()) {
      const lista = grupos.get(f.fecha) ?? [];
      lista.push(f);
      grupos.set(f.fecha, lista);
    }
    return grupos;
  });

  // Renombrado sin ñ: Angular no parsea bien identificadores con tildes/ñ en los templates
  usuarioYaReseno = computed(() => {
    const userId = this.authService.perfil()?.id;
    return !!userId && this.resenas().some(r => r.usuario_id === userId);
  });

  constructor(
    private route: ActivatedRoute,
    private peliculasService: PeliculasService,
    private resenasService: ResenasService,
    private funcionesService: FuncionesService,
    public authService: AuthService,
    public listaEsperaService: ListaEsperaService
  ) {}

  async ngOnInit() {
    this.route.paramMap.subscribe(async params => {
      const id = Number(params.get('id'));
      if (!id) return;

      this.pelicula.set(await this.peliculasService.obtenerPorId(id));
      this.resenas.set(await this.resenasService.obtenerPorPelicula(id));
      this.funciones.set(await this.funcionesService.obtenerPorPelicula(id));

      // Cargamos en qué listas de espera está el usuario, para mostrar el botón correcto.
      // Esperamos a que se restaure la sesión; si no, en un refresh pensaría que no hay usuario.
      await this.authService.sesionLista;
      if (this.authService.estaLogueado()) {
        await this.listaEsperaService.obtenerMisListas();
      }
    });
  }

  async enviarResena() {
    const peli = this.pelicula();
    if (!peli) return;

    const { error } = await this.resenasService.crear(
      peli.id,
      this.nuevaEstrellas(),
      this.nuevoComentario()
    );

    if (error) {
      this.errorResena.set(error);
      return;
    }

    this.errorResena.set(null);
    this.nuevoComentario.set('');
    this.resenas.set(await this.resenasService.obtenerPorPelicula(peli.id));
  }

  // Anotarse en la lista de espera de una función agotada
  async anotarse(funcion: FuncionConDisponibilidad) {
    const { posicion, error } = await this.listaEsperaService.unirse(funcion.id);
    this.mensajeEspera.set(error ?? `Te anotaste en la lista de espera. Tu posición: ${posicion}.`);
  }

  // Salir de la lista de espera
  async salirDeLista(funcion: FuncionConDisponibilidad) {
    const { error } = await this.listaEsperaService.salir(funcion.id);
    this.mensajeEspera.set(error ?? 'Saliste de la lista de espera.');
  }
}