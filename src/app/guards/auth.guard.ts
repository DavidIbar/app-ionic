import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Bloquea el acceso a /tabs/** si no hay una sesión activa (ni en memoria
 * ni guardada en Preferences). Si no hay usuario, redirige a /login.
 */
export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.currentUser() ?? (await authService.restoreSession());

  if (user) {
    return true;
  }

  return router.parseUrl('/login');
};
