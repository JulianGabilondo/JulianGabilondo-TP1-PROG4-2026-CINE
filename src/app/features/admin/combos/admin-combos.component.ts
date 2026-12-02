import { Component, OnInit, signal, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CombosAdminService } from '../../../core/services/combos-admin.service';
import { CandyService } from '../../../core/services/candy.service';
import { CandyProducto, Combo, ItemCombo } from '../../../models/candy.model';

@Component({
  selector: 'app-admin-combos',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './admin-combos.component.html'
})
export class AdminCombosComponent implements OnInit {
  private fb = inject(FormBuilder);

  combos = signal<Combo[]>([]);
  productos = signal<CandyProducto[]>([]);
  // Productos que se van sumando al combo que se está armando
  itemsNuevoCombo = signal<ItemCombo[]>([]);

  guardando = signal(false);
  error = signal<string | null>(null);
  exito = signal<string | null>(null);

  form = this.fb.group({
    nombre: ['', Validators.required],
    precioFijo: [0, [Validators.required, Validators.min(0)]],
    cantidadEntradas: [1, [Validators.required, Validators.min(1)]],
    destacado: [true],
    // Controles auxiliares para ir sumando productos al combo
    productoId: [null as number | null],
    cantidadProducto: [1, Validators.min(1)]
  });

  constructor(
    private combosAdminService: CombosAdminService,
    private candyService: CandyService
  ) {}

  async ngOnInit() {
    this.productos.set(await this.candyService.obtenerProductos());
    await this.cargarCombos();
  }

  private async cargarCombos() {
    this.combos.set(await this.combosAdminService.listar());
  }

  // Suma un producto al combo en armado (si ya estaba, acumula la cantidad)
  agregarItem() {
    this.error.set(null);

    const { productoId, cantidadProducto } = this.form.getRawValue();
    const producto = this.productos().find(p => p.id === productoId);

    if (!producto || !cantidadProducto || cantidadProducto < 1) {
      this.error.set('Elegí un producto y una cantidad de 1 o más.');
      return;
    }

    this.itemsNuevoCombo.update(items => {
      const existente = items.find(i => i.producto_id === producto.id);
      if (existente) {
        return items.map(i =>
          i.producto_id === producto.id ? { ...i, cantidad: i.cantidad + cantidadProducto } : i
        );
      }
      return [...items, { producto_id: producto.id, nombre: producto.nombre, cantidad: cantidadProducto }];
    });

    this.form.patchValue({ productoId: null, cantidadProducto: 1 });
  }

  quitarItem(productoId: number) {
    this.itemsNuevoCombo.update(items => items.filter(i => i.producto_id !== productoId));
  }

  async crear() {
    this.error.set(null);
    this.exito.set(null);

    const v = this.form.getRawValue();

    if (!v.nombre?.trim() || v.precioFijo === null || v.precioFijo < 0 || !v.cantidadEntradas || v.cantidadEntradas < 1) {
      this.form.markAllAsTouched();
      this.error.set('Completá nombre, precio y cantidad de entradas (mínimo 1).');
      return;
    }
    if (this.itemsNuevoCombo().length === 0) {
      this.error.set('Sumá al menos un producto del candy bar al combo.');
      return;
    }

    this.guardando.set(true);
    const { error } = await this.combosAdminService.crear({
      nombre: v.nombre,
      precioFijo: v.precioFijo,
      cantidadEntradas: v.cantidadEntradas,
      destacado: !!v.destacado,
      items: this.itemsNuevoCombo().map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad }))
    });
    this.guardando.set(false);

    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set('Combo creado.');
    this.itemsNuevoCombo.set([]);
    this.form.reset({ precioFijo: 0, cantidadEntradas: 1, destacado: true, cantidadProducto: 1 });
    await this.cargarCombos();
  }

  async alternarDestacado(combo: Combo) {
    this.error.set(null);
    this.exito.set(null);

    const { error } = await this.combosAdminService.cambiarDestacado(combo, !combo.destacado);
    if (error) { this.error.set(error); return; }
    await this.cargarCombos();
  }

  async alternarActivo(combo: Combo) {
    this.error.set(null);
    this.exito.set(null);

    const { error } = await this.combosAdminService.cambiarActivo(combo, !combo.activo);
    if (error) { this.error.set(error); return; }
    await this.cargarCombos();
  }

  // Texto de lo que incluye un combo: "2 entradas + 1× Pochoclo grande + 2× Gaseosa"
  incluye(combo: Combo): string {
    const entradas = `${combo.cantidad_entradas} ${combo.cantidad_entradas === 1 ? 'entrada' : 'entradas'}`;
    const productos = combo.items.map(i => `${i.cantidad}× ${i.nombre}`);
    return [entradas, ...productos].join(' + ');
  }
}