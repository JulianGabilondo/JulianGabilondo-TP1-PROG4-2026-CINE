import { Component, OnInit, signal, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PeliculasService, Pelicula } from '../../../core/services/peliculas.service';
import { FuncionesAdminService, FuncionAdmin } from '../../../core/services/funciones-admin.service';
import { SalasService } from '../../../core/services/salas.service';
import { FechaInputComponent } from '../../../shared/fecha-input/fecha-input.component';
import { Sala } from '../../../models/sala.model';

@Component({
  selector: 'app-admin-funciones',
  standalone: true,
  imports: [ReactiveFormsModule, FechaInputComponent],
  templateUrl: './admin-funciones.component.html',
  styleUrl: './admin-funciones.component.scss'
})
export class AdminFuncionesComponent implements OnInit {
  private fb = inject(FormBuilder);

  peliculas = signal<Pelicula[]>([]);
  salas = signal<Sala[]>([]);
  funciones = signal<FuncionAdmin[]>([]);

  guardando = signal(false);
  cancelandoId = signal<number | null>(null); // id de la función que se está cancelando
  error = signal<string | null>(null);
  exito = signal<string | null>(null);

  // SPRINT: edición de precios en la propia fila de la tabla
  editandoPreciosId = signal<number | null>(null); // id de la función cuyos precios se están editando
  baseEditada = signal(''); // lo que se está tipeando (texto, se valida al guardar)
  vipEditada = signal('');
  guardandoPrecios = signal(false);

  form = this.fb.group({
    peliculaId: [null as number | null, Validators.required],
    fecha: ['', Validators.required],
    horaInicio: ['', Validators.required],
    precioBase: [1500, [Validators.required, Validators.min(0)]],
    precioVip: [2200, [Validators.required, Validators.min(0)]]
  });

  constructor(
    private peliculasService: PeliculasService,
    private funcionesAdminService: FuncionesAdminService,
    private salasService: SalasService
  ) {}

  async ngOnInit() {
    await this.peliculasService.cargarCatalogo();
    this.peliculas.set(this.peliculasService.peliculas());
    this.salas.set(await this.salasService.obtenerTodas());
    await this.cargarFunciones();
  }

  peliculaSeleccionada(): Pelicula | null {
    const id = this.form.get('peliculaId')?.value;
    return this.peliculas().find(p => p.id === id) ?? null;
  }

  private async cargarFunciones() {
    this.funciones.set(await this.funcionesAdminService.listar());
  }

  async guardar() {
    this.error.set(null);
    this.exito.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Completá película, fecha, hora y precios antes de crear la función.');
      return;
    }

    const peli = this.peliculaSeleccionada();
    if (!peli) {
      this.error.set('Elegí una película de la lista.');
      return;
    }

    const valores = this.form.value;

    // SPRINT: el cliente pidió que las butacas VIP tengan "un precio más alto"
    if (valores.precioVip! <= valores.precioBase!) {
      this.error.set('El precio VIP tiene que ser mayor al de las butacas comunes.');
      return;
    }

    this.guardando.set(true);

    const { error } = await this.funcionesAdminService.crearFuncion({
      peliculaId: peli.id,
      duracionMinutos: peli.duracion_minutos,
      fecha: valores.fecha!,
      horaInicio: valores.horaInicio!,
      precioBase: valores.precioBase!,
      precioVip: valores.precioVip!
    });

    this.guardando.set(false);

    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set('Función creada. La sala se asignó automáticamente.');
    this.form.reset({ precioBase: 1500, precioVip: 2200 });
    await this.cargarFunciones();
  }

  // ---- SPRINT: modificar precios ----

  // Lee el texto de un <input> desde su evento (para guardarlo en los signals de edición)
  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  editarPrecios(funcion: FuncionAdmin) {
    this.error.set(null);
    this.exito.set(null);
    this.baseEditada.set(String(funcion.precio_base));
    this.vipEditada.set(String(funcion.precio_vip));
    this.editandoPreciosId.set(funcion.id);
  }

  cancelarEdicionPrecios() {
    this.editandoPreciosId.set(null);
  }

  async guardarPrecios(funcion: FuncionAdmin) {
    this.error.set(null);
    this.exito.set(null);

    const textoBase = this.baseEditada().trim();
    const textoVip = this.vipEditada().trim();
    const base = Number(textoBase);
    const vip = Number(textoVip);

    if (textoBase === '' || textoVip === '' || !Number.isFinite(base) || !Number.isFinite(vip) || base < 0 || vip < 0) {
      this.error.set('Ingresá precios válidos (0 o más).');
      return;
    }
    if (vip <= base) {
      this.error.set('El precio VIP tiene que ser mayor al de las butacas comunes.');
      return;
    }
    if (base === funcion.precio_base && vip === funcion.precio_vip) {
      this.editandoPreciosId.set(null); // no cambió nada
      return;
    }

    this.guardandoPrecios.set(true);
    const { error } = await this.funcionesAdminService.actualizarPrecio(funcion, base, vip);
    this.guardandoPrecios.set(false);

    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set(
      `Precios actualizados: comunes $${base}, VIP $${vip}. Rigen para las próximas compras; las entradas ya vendidas no cambian.`
    );
    this.editandoPreciosId.set(null);
    await this.cargarFunciones();
  }

  // ---- Cancelación de función ----

  // Cancelar una función completa (crédito a todos, butacas liberadas, avisos)
  async cancelarFuncion(funcion: FuncionAdmin) {
    const aviso =
      `¿Cancelar "${funcion.pelicula_titulo}" del ${funcion.fecha} a las ${funcion.hora_inicio}?\n\n` +
      `Todas las entradas pasan a crédito, se liberan las butacas y se avisa a cada comprador` +
      (funcion.en_espera > 0 ? ` y a las ${funcion.en_espera} personas en lista de espera` : '') +
      `. No se puede deshacer.`;

    if (!confirm(aviso)) return;

    this.error.set(null);
    this.exito.set(null);
    this.cancelandoId.set(funcion.id);

    const { resultado, error } = await this.funcionesAdminService.cancelarFuncion(funcion.id);

    this.cancelandoId.set(null);

    if (error || !resultado) {
      this.error.set(error ?? 'No se pudo cancelar la función.');
      return;
    }

    let mensaje =
      `Función cancelada. Se acreditaron $${resultado.credito_total} a ` +
      `${resultado.usuarios} usuario(s) (${resultado.entradas} entradas).`;

    // Las compras anónimas no tienen cuenta donde acreditar: el admin las tiene que reintegrar a mano
    if (resultado.sin_cuenta > 0) {
      mensaje += ` Atención: ${resultado.sin_cuenta} compra(s) anónima(s) no tienen cuenta donde acreditar; hay que reintegrarlas a mano.`;
    }

    this.exito.set(mensaje);
    await this.cargarFunciones();
  }
}