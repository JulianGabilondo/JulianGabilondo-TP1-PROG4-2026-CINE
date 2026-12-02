import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RolesService, Rol } from '../../../core/services/roles.service';
import { PERMISOS, Permiso } from '../../../models/permiso.model';

@Component({
  selector: 'app-admin-roles',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-roles.component.html',
  styleUrl: './admin-roles.component.scss'
})
export class AdminRolesComponent implements OnInit {
  readonly permisosDisponibles = PERMISOS;

  roles = signal<Rol[]>([]);
  editandoId = signal<number | null>(null);
  nombre = signal('');
  descripcion = signal('');
  seleccionados = signal<Set<Permiso>>(new Set());

  guardando = signal(false);
  error = signal<string | null>(null);
  mensaje = signal<string | null>(null);

  constructor(private rolesService: RolesService) {}

  async ngOnInit() {
    await this.cargar();
  }

  private async cargar() {
    this.roles.set(await this.rolesService.listar());
  }

  alternarPermiso(permiso: Permiso) {
    this.seleccionados.update(set => {
      const nuevo = new Set(set);
      if (nuevo.has(permiso)) {
        nuevo.delete(permiso);
      } else {
        nuevo.add(permiso);
      }
      return nuevo;
    });
  }

  editar(rol: Rol) {
    this.editandoId.set(rol.id);
    this.nombre.set(rol.nombre);
    this.descripcion.set(rol.descripcion ?? '');
    this.seleccionados.set(new Set(rol.permisos));
    this.error.set(null);
    this.mensaje.set(null);
  }

  limpiar() {
    this.editandoId.set(null);
    this.nombre.set('');
    this.descripcion.set('');
    this.seleccionados.set(new Set());
  }

  async guardar() {
    this.error.set(null);
    this.mensaje.set(null);

    if (!this.editandoId() && !this.nombre().trim()) {
      this.error.set('Escribí un nombre para el rol.');
      return;
    }
    if (this.seleccionados().size === 0) {
      this.error.set('Elegí al menos un permiso.');
      return;
    }

    this.guardando.set(true);
    const { error } = await this.rolesService.guardar(
      this.editandoId(),
      this.nombre(),
      this.descripcion(),
      [...this.seleccionados()]
    );
    this.guardando.set(false);

    if (error) {
      this.error.set(
        error.includes('duplicate') ? 'Ya existe un rol con ese nombre.' : error
      );
      return;
    }

    this.mensaje.set('Rol guardado.');
    this.limpiar();
    await this.cargar();
  }

  async eliminar(rol: Rol) {
    if (!confirm(`¿Eliminar el rol "${rol.nombre}"?`)) return;

    this.error.set(null);
    this.mensaje.set(null);

    const { error } = await this.rolesService.eliminar(rol.id);
    if (error) {
      this.error.set(error);
      return;
    }

    this.mensaje.set('Rol eliminado.');
    await this.cargar();
  }

  etiquetaDe(clave: Permiso): string {
    return PERMISOS.find(p => p.clave === clave)?.etiqueta ?? clave;
  }
}