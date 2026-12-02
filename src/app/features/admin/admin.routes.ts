import { Routes } from '@angular/router';
import { permisoGuard } from '../../core/guards/permiso.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/admin-layout.component').then(c => c.AdminLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () => import('./dashboard/admin-dashboard.component').then(c => c.AdminDashboardComponent)
      },
      {
        path: 'peliculas',
        canActivate: [permisoGuard('peliculas')],
        loadComponent: () => import('./peliculas/admin-peliculas.component').then(c => c.AdminPeliculasComponent)
      },
      {
        path: 'funciones',
        canActivate: [permisoGuard('funciones')],
        loadComponent: () => import('./funciones/admin-funciones.component').then(c => c.AdminFuncionesComponent)
      },
      {
        path: 'productos',
        canActivate: [permisoGuard('productos')],
        loadComponent: () => import('./productos/admin-productos.component').then(c => c.AdminProductosComponent)
      },
            // SPRINT: administración de cupones (comparte el permiso de Candy bar / productos)
      {
        path: 'cupones',
        canActivate: [permisoGuard('productos')],
        loadComponent: () => import('./cupones/admin-cupones.component').then(c => c.AdminCuponesComponent)
      },
       // SPRINT: recompensas por puntos (comparte el permiso de Candy bar / productos)
      {
        path: 'recompensas',
        canActivate: [permisoGuard('productos')],
        loadComponent: () => import('./recompensas/admin-recompensas.component').then(c => c.AdminRecompensasComponent)
      },
            // SPRINT: combos con contenido (comparte el permiso de Candy bar / productos)
      {
        path: 'combos',
        canActivate: [permisoGuard('productos')],
        loadComponent: () => import('./combos/admin-combos.component').then(c => c.AdminCombosComponent)
      },
      {
        path: 'reportes',
        canActivate: [permisoGuard('reportes')],
        loadComponent: () => import('./reportes/admin-reportes.component').then(c => c.AdminReportesComponent)
      },
      {
        path: 'usuarios',
        canActivate: [permisoGuard('usuarios')],
        loadComponent: () => import('./usuarios/admin-usuarios.component').then(c => c.AdminUsuariosComponent)
      },
      {
        path: 'roles',
        canActivate: [permisoGuard('roles')],
        loadComponent: () => import('./roles/admin-roles.component').then(c => c.AdminRolesComponent)
      },
            // SPRINT: propuestas de películas hechas por clientes
      {
        path: 'propuestas',
        canActivate: [permisoGuard('propuestas')],
        loadComponent: () => import('./propuestas/admin-propuestas.component').then(c => c.AdminPropuestasComponent)
      },
    ]
  }
];