import { Component, OnInit, signal } from '@angular/core';
import { AdminUsuariosService, UsuarioAdmin } from '../../../core/services/admin-usuarios.service';
import { RolesService, Rol } from '../../../core/services/roles.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-admin-usuarios',
  standalone: true,
  imports: [],
  templateUrl: './admin-usuarios.component.html'
})
export class AdminUsuariosComponent implements OnInit {
  usuarios = signal<UsuarioAdmin[]>([]);
  roles = signal<Rol[]>([]); // SPRINT: roles dinámicos, ya no son solo 3 fijos
  mensaje = signal<string | null>(null);
  error = signal<string | null>(null);

  constructor(
    private adminUsuariosService: AdminUsuariosService,
    private rolesService: RolesService,
    public authService: AuthService
  ) {}

  async ngOnInit() {
    this.roles.set(await this.rolesService.listar());
    this.usuarios.set(await this.adminUsuariosService.listar());
  }

  async onCambioRol(usuario: UsuarioAdmin, evento: Event) {
    const nuevoRol = (evento.target as HTMLSelectElement).value;

    this.mensaje.set(null);
    this.error.set(null);

    const { error } = await this.adminUsuariosService.cambiarRol(usuario.id, nuevoRol);

    if (error) {
      this.error.set(error);
    } else {
      this.mensaje.set(`Rol de ${usuario.nombre} ${usuario.apellido} actualizado a ${nuevoRol}.`);
    }

    // Recarga desde la base para que la tabla muestre siempre el estado real
    this.usuarios.set(await this.adminUsuariosService.listar());
  }
}