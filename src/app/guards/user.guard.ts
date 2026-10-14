import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const userGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const user = authService.currentUser() ?? await authService.restoreSession();

  return user?.role === 'USER' ? true : router.parseUrl('/tabs/admin');
};
