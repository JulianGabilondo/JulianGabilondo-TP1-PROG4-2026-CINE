import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { permisoGuard, panelAdminGuard } from './core/guards/permiso.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/peliculas/home/home.component').then(c => c.HomeComponent)
  },
  {
    path: 'proximamente',
    loadComponent: () => import('./features/peliculas/proximamente/proximamente.component').then(c => c.ProximamenteComponent)
  },
  {
    path: 'pelicula/:id',
    loadComponent: () => import('./features/peliculas/detalle/detalle-pelicula.component').then(c => c.DetallePeliculaComponent)
  },
  {
    path: 'compra/:funcionId',
    loadComponent: () => import('./features/compra/checkout/checkout.component').then(c => c.CheckoutComponent)
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login.component').then(c => c.LoginComponent)
  },
  {
    path: 'registro',
    loadComponent: () => import('./features/auth/registro/registro.component').then(c => c.RegistroComponent)
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./features/perfil/perfil.component').then(c => c.PerfilComponent)
  },
    // SPRINT: los clientes proponen películas (requiere sesión)
  {
    path: 'proponer',
    canActivate: [authGuard],
    loadComponent: () => import('./features/peliculas/proponer/proponer-pelicula.component').then(c => c.ProponerPeliculaComponent)
  },
  {
    path: 'admin',
    canActivate: [panelAdminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then(r => r.ADMIN_ROUTES)
  },
  {
    path: 'empleado',
    canActivate: [permisoGuard('validar_qr')],
    loadComponent: () => import('./features/empleado/validador-qr.component').then(c => c.ValidadorQrComponent)
  },
  {
    path: '**',
    loadComponent: () => import('./shared/not-found/not-found.component').then(c => c.NotFoundComponent)
  }
];