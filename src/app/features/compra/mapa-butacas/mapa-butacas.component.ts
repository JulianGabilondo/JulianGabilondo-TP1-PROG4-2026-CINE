import { Component, OnInit, OnDestroy, signal, computed, input, output } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { ButacasService } from '../../../core/services/butacas.service';
import { ButacaConEstado } from '../../../models/butaca.model';

@Component({
  selector: 'app-mapa-butacas',
  standalone: true,
  imports: [KeyValuePipe],
  templateUrl: './mapa-butacas.component.html',
  styleUrl: './mapa-butacas.component.scss'
})
export class MapaButacasComponent implements OnInit, OnDestroy {
  funcionId = input.required<number>();
  salaId = input.required<number>();
  precioBase = input<number>(0);
  precioVip = input<number>(0);

  seleccionCambio = output<ButacaConEstado[]>();

  private seleccionadas = signal<ButacaConEstado[]>([]);

  filasAgrupadas = computed(() => {
    const grupos = new Map<string, ButacaConEstado[]>();
    for (const b of this.butacasService.butacasConEstado()) {
      const lista = grupos.get(b.fila) ?? [];
      lista.push(b);
      grupos.set(b.fila, lista);
    }
    return new Map([...grupos.entries()].sort());
  });

  totalSeleccion = computed(() =>
    this.seleccionadas().reduce((suma, b) => suma + this.precioDeButaca(b), 0)
  );

  // SPRINT: cuántas de las butacas elegidas son VIP (para avisarlo debajo del mapa)
  cantidadVipSeleccionadas = computed(
    () => this.seleccionadas().filter(b => b.tipo === 'vip').length
  );

  constructor(public butacasService: ButacasService) {}

  async ngOnInit() {
    await this.butacasService.iniciar(this.funcionId(), this.salaId());

    // Si el usuario viene de la lista de espera, las butacas que le retuvimos
    // ya figuran como "mías". Las pasamos a la selección y avisamos al checkout,
    // para que entren en el total y se puedan comprar.
    const mias = this.butacasService.butacasConEstado().filter(b => b.estado === 'mia');
    if (mias.length > 0) {
      this.seleccionadas.set(mias);
      this.seleccionCambio.emit(mias);
    }
  }

  ngOnDestroy() {
    this.butacasService.liberarTodasMisReservas(this.funcionId());
    this.butacasService.desuscribirse();
  }

  async onClickButaca(butaca: ButacaConEstado) {
    if (butaca.estado === 'vendida' || butaca.estado === 'reservada') {
      return;
    }

    if (butaca.estado === 'mia') {
      await this.butacasService.liberar(this.funcionId(), butaca.id);
      this.seleccionadas.update(lista => lista.filter(b => b.id !== butaca.id));
    } else {
      const { error } = await this.butacasService.reservar(this.funcionId(), butaca.id);
      if (error) {
        alert(error);
        return;
      }
      this.seleccionadas.update(lista => [...lista, butaca]);
    }

    this.seleccionCambio.emit(this.seleccionadas());
  }

  precioDeButaca(butaca: ButacaConEstado): number {
    return butaca.tipo === 'vip' ? this.precioVip() : this.precioBase();
  }

  // SPRINT: texto que se ve al pasar el mouse (y que leen los lectores de pantalla):
  // "R5 — VIP — $2200". Así el tipo y el precio de cada butaca se conocen antes de elegirla.
  descripcionButaca(butaca: ButacaConEstado): string {
    const nombre = `${butaca.fila}${butaca.numero}`;

    if (butaca.estado === 'vendida' || butaca.estado === 'reservada') {
      return `${nombre} — ocupada`;
    }

    const tipo = butaca.tipo === 'vip' ? 'VIP' : butaca.tipo === 'accesible' ? 'Accesible' : 'Común';
    return `${nombre} — ${tipo} — $${this.precioDeButaca(butaca)}`;
  }
}