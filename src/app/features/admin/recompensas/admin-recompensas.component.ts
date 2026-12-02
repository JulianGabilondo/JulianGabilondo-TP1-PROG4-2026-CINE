import { Component, OnInit, signal } from '@angular/core';
import { RecompensasAdminService } from '../../../core/services/recompensas-admin.service';
import { CandyProducto } from '../../../models/candy.model';

@Component({
  selector: 'app-admin-recompensas',
  standalone: true,
  imports: [],
  templateUrl: './admin-recompensas.component.html'
})
export class AdminRecompensasComponent implements OnInit {
  costoEntrada = signal<number | null>(null);
  productos = signal<CandyProducto[]>([]);
  error = signal<string | null>(null);
  exito = signal<string | null>(null);

  constructor(private recompensasService: RecompensasAdminService) {}

  async ngOnInit() {
    await this.cargar();
  }

  private async cargar() {
    this.costoEntrada.set(await this.recompensasService.obtenerCostoEntrada());
    this.productos.set(await this.recompensasService.obtenerProductos());
  }

  // Convierte el texto del input en número de puntos. Vacío = null (deshabilitado).
  // Devuelve undefined si lo escrito no es válido.
  private leerPuntos(valor: string): number | null | undefined {
    const texto = valor.trim();
    if (texto === '') return null;

    const puntos = Number(texto);
    return Number.isInteger(puntos) && puntos >= 1 ? puntos : undefined;
  }

  async guardarCostoEntrada(valor: string) {
    this.error.set(null);
    this.exito.set(null);

    const puntos = this.leerPuntos(valor);
    if (puntos === undefined) {
      this.error.set('Los puntos tienen que ser un número entero mayor a 0 (o vacío para deshabilitar).');
      return;
    }

    const { error } = await this.recompensasService.guardarCostoEntrada(puntos);
    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set(puntos === null ? 'Canje de entradas deshabilitado.' : `Una entrada gratis ahora cuesta ${puntos} puntos.`);
    await this.cargar();
  }

  async guardarPuntosProducto(producto: CandyProducto, valor: string) {
    this.error.set(null);
    this.exito.set(null);

    const puntos = this.leerPuntos(valor);
    if (puntos === undefined) {
      this.error.set('Los puntos tienen que ser un número entero mayor a 0 (o vacío para quitarlo de las recompensas).');
      return;
    }
    if (puntos === producto.puntos_canje) return; // nada que guardar

    const { error } = await this.recompensasService.guardarPuntosProducto(producto, puntos);
    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set(`"${producto.nombre}" actualizado.`);
    await this.cargar();
  }
}