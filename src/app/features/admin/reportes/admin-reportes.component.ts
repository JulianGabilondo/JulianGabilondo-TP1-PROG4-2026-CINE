import { Component, OnInit, OnDestroy, ElementRef, effect, viewChild, signal } from '@angular/core';
import { Chart, registerables } from 'chart.js';
import {
  ReportesService,
  FacturacionDia,
  PeliculaMasVista,
  ProductoMasVendido
} from '../../../core/services/reportes.service';
import { LogService, LogEntry } from '../../../core/services/log.service';
import { DatePipe, JsonPipe } from '@angular/common';

Chart.register(...registerables);

@Component({
  selector: 'app-admin-reportes',
  standalone: true,
  imports: [DatePipe, JsonPipe],
  templateUrl: './admin-reportes.component.html',
  styleUrl: './admin-reportes.component.scss'
})
export class AdminReportesComponent implements OnInit, OnDestroy {
  facturacion = signal<FacturacionDia[]>([]);
  peliculasMasVistas = signal<PeliculaMasVista[]>([]);
  productosMasVendidos = signal<ProductoMasVendido[]>([]);
  logs = signal<LogEntry[]>([]);

  periodoSeleccionado = signal<'semana' | 'mes'>('semana');

  // SPRINT: referencias a los <canvas> como signals (viewChild). Así Angular avisa cuando el canvas
  // ya existe, y el gráfico se puede dibujar sin depender del orden en que llegan los datos.
  canvasPeliculas = viewChild<ElementRef<HTMLCanvasElement>>('canvasPeliculas');
  canvasProductos = viewChild<ElementRef<HTMLCanvasElement>>('canvasProductos');

  private chartPeliculas: Chart | null = null;
  private chartProductos: Chart | null = null;

  constructor(
    private reportesService: ReportesService,
    private logService: LogService
  ) {
    // SPRINT: antes los gráficos se dibujaban en ngAfterViewInit, que corre ANTES de que lleguen los
    // datos del servidor: salían vacíos y el de productos nunca se redibujaba. Ahora cada gráfico
    // se vuelve a dibujar solo cuando cambia su canvas o sus datos.
    effect(() => {
      const canvas = this.canvasPeliculas();
      const datos = this.peliculasMasVistas();
      if (!canvas) return;

      // Si ya había un gráfico dibujado (por ejemplo al cambiar de semana a mes),
      // hay que destruirlo antes de crear uno nuevo o Chart.js tira error de canvas reusado
      this.chartPeliculas?.destroy();

      this.chartPeliculas = new Chart(canvas.nativeElement, {
        type: 'bar',
        data: {
          labels: datos.map(d => d.titulo),
          datasets: [{
            label: 'Butacas vendidas',
            data: datos.map(d => d.butacas_vendidas),
            backgroundColor: '#4caf50'
          }]
        },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
      });
    });

    effect(() => {
      const canvas = this.canvasProductos();
      const datos = this.productosMasVendidos();
      if (!canvas) return;

      this.chartProductos?.destroy();

      this.chartProductos = new Chart(canvas.nativeElement, {
        type: 'bar',
        data: {
          labels: datos.map(d => d.nombre),
          datasets: [{
            label: 'Unidades vendidas',
            data: datos.map(d => d.cantidad_vendida),
            backgroundColor: '#d4af37'
          }]
        },
        options: {
          responsive: true,
          indexAxis: 'y', // barras horizontales, más legible con nombres largos de productos
          plugins: { legend: { display: false } }
        }
      });
    });
  }

  async ngOnInit() {
    // Se piden en paralelo: tarda lo que tarde la más lenta, no la suma de todas
    const [facturacion, productos, logs, peliculas] = await Promise.all([
      this.reportesService.obtenerFacturacionDiaria(),
      this.reportesService.productosMasVendidos(),
      this.logService.obtenerUltimos(),
      this.reportesService.peliculasMasVistas(this.periodoSeleccionado())
    ]);

    this.facturacion.set(facturacion);
    this.productosMasVendidos.set(productos);
    this.logs.set(logs);
    this.peliculasMasVistas.set(peliculas);
  }

  ngOnDestroy() {
    // Al salir de la pantalla se liberan los gráficos
    this.chartPeliculas?.destroy();
    this.chartProductos?.destroy();
  }

  async cambiarPeriodo(periodo: 'semana' | 'mes') {
    this.periodoSeleccionado.set(periodo);
    // Al cambiar el dato, el effect redibuja el gráfico solo
    this.peliculasMasVistas.set(await this.reportesService.peliculasMasVistas(periodo));
  }

  exportarPDF() {
    this.reportesService.exportarFacturacionPDF(this.facturacion());
  }

  exportarExcel() {
    this.reportesService.exportarFacturacionExcel(this.facturacion());
  }
}