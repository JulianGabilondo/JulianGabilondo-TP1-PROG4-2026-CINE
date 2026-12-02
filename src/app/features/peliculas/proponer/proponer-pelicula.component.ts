import { Component, OnInit, signal, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PropuestasService } from '../../../core/services/propuestas.service';
import { PropuestaPelicula } from '../../../models/propuesta.model';

@Component({
  selector: 'app-proponer-pelicula',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './proponer-pelicula.component.html'
})
export class ProponerPeliculaComponent implements OnInit {
  private fb = inject(FormBuilder);

  propuestas = signal<PropuestaPelicula[]>([]);
  enviando = signal(false);
  error = signal<string | null>(null);
  exito = signal<string | null>(null);

  form = this.fb.group({
    titulo: ['', Validators.required],
    descripcion: ['', Validators.required],
    motivo: ['', Validators.required]
  });

  constructor(private propuestasService: PropuestasService) {}

  async ngOnInit() {
    await this.cargar();
  }

  private async cargar() {
    this.propuestas.set(await this.propuestasService.obtenerMisPropuestas());
  }

  // Hay una pendiente → el formulario se oculta (una propuesta a la vez)
  pendiente(): PropuestaPelicula | null {
    return this.propuestas().find(p => p.estado === 'pendiente') ?? null;
  }

  async enviar() {
    this.error.set(null);
    this.exito.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Completá título, descripción y por qué querés verla.');
      return;
    }

    this.enviando.set(true);
    const v = this.form.value;
    const { error } = await this.propuestasService.crear(v.titulo!, v.descripcion!, v.motivo!);
    this.enviando.set(false);

    if (error) {
      this.error.set(error);
      return;
    }

    this.exito.set('¡Gracias! Recibimos tu propuesta.');
    this.form.reset();
    await this.cargar();
  }
}