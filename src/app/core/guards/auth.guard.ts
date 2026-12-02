import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.sesionLista; // evita que un refresh en /perfil te mande al login
  return authService.estaLogueado() ? true : router.createUrlTree(['/login']);
};