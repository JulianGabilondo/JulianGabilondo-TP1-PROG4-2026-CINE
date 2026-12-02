import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PropuestasService } from '../../../core/services/propuestas.service';
import { AuthService } from '../../../core/services/auth.service';
import { PropuestaPelicula } from '../../../models/propuesta.model';

@Component({
  selector: 'app-admin-propuestas',
  standalone: true,
  imports: [],
  templateUrl: './admin-propuestas.component.html'
})
export class AdminPropuestasComponent implements OnInit {
  propuestas = signal<PropuestaPelicula[]>([]);
  mensaje = signal<string | null>(null);
  error = signal<string | null>(null);

  constructor(
    private propuestasService: PropuestasService,
    private authService: AuthService,
    private router: Router
  ) {}

  async ngOnInit() {
    await this.cargar();
  }

  private async cargar() {
    this.propuestas.set(await this.propuestasService.listarParaAdmin());
  }

  async aceptar(p: PropuestaPelicula) {
    this.error.set(null);
    this.mensaje.set(null);

    const { error } = await this.propuestasService.resolver(p.id, 'aceptada');
    if (error) {
      this.error.set(error);
      return;
    }

    // Quien acepta puede no tener permiso para crear películas (roles configurables)
    if (!this.authService.tienePermiso('peliculas')) {
      this.mensaje.set('Propuesta aceptada. Tu rol no puede crear películas: pasale los datos a quien tenga ese permiso.');
      await this.cargar();
      return;
    }

    // Va a la pantalla de crear película con los datos de la propuesta precargados
    this.router.navigate(['/admin/peliculas'], {
      queryParams: { propuesta: p.id, titulo: p.titulo, sinopsis: p.descripcion }
    });
  }

  async rechazar(p: PropuestaPelicula) {
    if (!confirm(`¿Rechazar la propuesta "${p.titulo}"?`)) return;

    const { error } = await this.propuestasService.resolver(p.id, 'rechazada');
    if (error) {
      this.error.set(error);
      return;
    }
    this.mensaje.set('Propuesta rechazada.');
    await this.cargar();
  }
}