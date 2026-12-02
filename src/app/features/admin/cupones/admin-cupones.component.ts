import { Component, OnInit, signal, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CuponesAdminService, CuponAdmin, TipoCupon } from '../../../core/services/cupones-admin.service';

@Component({
  selector: 'app-admin-cupones',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './admin-cupones.component.html'
})
export class AdminCuponesComponent implements OnInit {
  private fb = inject(FormBuilder);

  cupones = signal<CuponAdmin[]>([]);
  guardando = signal(false);
  error = signal<string | null>(null);
  exito = signal<string | null>(null);

  // Lista tipada de tipos de cupón, para recorrerla en el template sin necesitar $any
  readonly tiposCupon: TipoCupon[] = ['bienvenida', 'edad_mayor_50', 'promocional'];

  // Textos legibles para cada tipo (en la tabla y en el selector)
  readonly etiquetasTipo: Record<TipoCupon, string> = {
    bienvenida: 'Primera compra (automático)',
    edad_mayor_50: 'Mayores de 50 (automático)',
    promocional: 'Promocional (con código)'
  };

  form = this.fb.group({
    tipo: ['bienvenida' as TipoCupon, Validators.required],
    codigo: [''],
    porcentaje: [20, [Validators.required, Validators.min(1), Validators.max(100)]]
  });

  constructor(private cuponesAdminService: CuponesAdminService) {}

  async ngOnInit() {
    await this.cargar();
  }

  private async cargar() {
    this.cupones.set(await this.cuponesAdminService.listar());
  }

  // El campo "código" solo aparece para los promocionales
  esPromocional(): boolean {
    return this.form.controls.tipo.value === 'promocional';
  }

  async crear() {
    this.limpiarMensajes();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('El porcentaje tiene que estar entre 1 y 100.');
      return;
    }

    const { tipo, codigo, porcentaje } = this.form.getRawValue();

    if (tipo === 'promocional' && !codigo?.trim()) {
      this.error.set('Los cupones promocionales necesitan un código.');
      return;
    }

    this.guardando.set(true);
    const { error } = await this.cuponesAdminService.crear(tipo!, porcentaje!, codigo ?? '');
    this.guardando.set(false);

    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set('Cupón creado.');
    this.form.patchValue({ codigo: '' });
    await this.cargar();
  }

  async guardarPorcentaje(cupon: CuponAdmin, valor: string) {
    this.limpiarMensajes();

    const porcentaje = Number(valor);
    if (!Number.isInteger(porcentaje) || porcentaje < 1 || porcentaje > 100) {
      this.error.set('El porcentaje tiene que ser un número entero entre 1 y 100.');
      return;
    }
    if (porcentaje === cupon.porcentaje_descuento) return; // nada que guardar

    const { error } = await this.cuponesAdminService.cambiarPorcentaje(cupon, porcentaje);
    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set(`Porcentaje actualizado a ${porcentaje}%.`);
    await this.cargar();
  }

  async alternarEstado(cupon: CuponAdmin) {
    this.limpiarMensajes();

    const { error } = await this.cuponesAdminService.cambiarEstado(cupon, !cupon.activo);
    if (error) {
      this.error.set(error);
      return;
    }
    await this.cargar();
  }

  private limpiarMensajes() {
    this.error.set(null);
    this.exito.set(null);
  }
}