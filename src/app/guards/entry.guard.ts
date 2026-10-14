import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const entryGuard: CanMatchFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const user = authService.currentUser() ?? await authService.restoreSession();

  return user
    ? router.parseUrl(user.role === 'ADMIN' ? '/tabs/admin' : '/tabs/tab1')
    : router.parseUrl('/login');
};
