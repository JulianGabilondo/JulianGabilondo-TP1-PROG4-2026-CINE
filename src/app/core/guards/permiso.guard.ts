import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { Permiso } from '../../models/permiso.model';

// permisoGuard('reportes') devuelve un guard que exige ese permiso.
// Espera a que la sesión esté restaurada antes de decidir.
export const permisoGuard = (permiso: Permiso): CanActivateFn => {
  return async () => {
    const authService = inject(AuthService);
    const router = inject(Router);

    await authService.sesionLista;
    return authService.tienePermiso(permiso) ? true : router.createUrlTree(['/']);
  };
};

// Deja entrar al panel /admin a quien tenga cualquier permiso de administración
export const panelAdminGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.sesionLista;
  return authService.tieneAccesoAdmin() ? true : router.createUrlTree(['/']);
};