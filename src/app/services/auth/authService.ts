import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ToastService } from '../toast/toastService';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private toastService = inject(ToastService);
  private URL_API = `${environment.apiUrl}/auth`;
  private expirationTimer: ReturnType<typeof setTimeout> | null = null;
  private expirando = false;

  constructor() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const verificarAlVolver = () => {
        if (document.visibilityState !== 'hidden' && this.tieneTokenExpirado()) {
          this.expirarSesion();
        }
      };
      document.addEventListener('visibilitychange', verificarAlVolver);
      window.addEventListener('focus', verificarAlVolver);
      this.programarExpiracion();
    }
  }

  private getStoredUser() {
    const data = localStorage.getItem('user_geo');
    if (!data || data === 'undefined') return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  private decodeToken(token: string): any {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      if (pad) {
        base64 += '='.repeat(4 - pad);
      }
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const payloadDecoded = new TextDecoder().decode(bytes);
      return JSON.parse(payloadDecoded);
    } catch {
      return null;
    }
  }

  currentUser = signal<any>(this.getStoredUser());

  login(creds: any) {
    // Llamada real al backend para obtener token y datos de usuario
    return this.http.post<any>(`${this.URL_API}/login`, creds).pipe(
      tap(res => {
        if (res && res.token) {
          localStorage.setItem('token_geo', res.token);
          let user = res.user;
          if (!user) {
            const payload = this.decodeToken(res.token);
            if (payload) {
              const rolesList = payload.roles || [];
              const isSuper = rolesList.includes('ROLE_SUPER_ADMINISTRADOR') || rolesList.includes('ROLE_SUPER_ADMIN') || rolesList.includes('super_administrador');
              const isAdmin = rolesList.includes('ROLE_ADMINISTRADOR') || rolesList.includes('ROLE_ADMIN') || rolesList.includes('administrador');
              const isAnalyst = rolesList.includes('ROLE_ANALISTA') || rolesList.includes('ROLE_ANALYST') || rolesList.includes('analista');
              const isRegular = rolesList.includes('ROLE_REGULAR') || rolesList.includes('ROLE_USER') || rolesList.includes('regular');

              user = {
                id: payload.user_id,
                email: payload.username || payload.email,
                primer_nombre: payload.primer_nombre,
                primer_apellido: payload.primer_apellido,
                roles: {
                  rol_super_administrador: isSuper,
                  rol_administrador: isAdmin,
                  rol_analista: isAnalyst,
                  rol_regular: isRegular || (!isSuper && !isAdmin && !isAnalyst)
                },
                cambiar_password: payload.cambiar_password === true || payload.cambiar_password === 1
              };
            }
          } else {
            user.cambiar_password = res.user.cambiar_password === true || res.user.cambiar_password === 1;
          }
          localStorage.setItem('user_geo', JSON.stringify(user));
          this.currentUser.set(user);
          this.expirando = false;
          this.programarExpiracion();
        }
      })
    );
  }

  cambiarPassword(payload: any) {
    return this.http.post<any>(`${environment.apiUrl}/users/change-password`, payload).pipe(
      tap(res => {
        const user = this.getStoredUser();
        if (user) {
          user.cambiar_password = false;
          localStorage.setItem('user_geo', JSON.stringify(user));
          this.currentUser.set(user);
          this.expirando = false;
          this.programarExpiracion();
        }
      })
    );
  }

  getUserRol(): string {
    const user = this.getStoredUser();
    if (user && user.roles) {
      if (user.roles.rol_super_administrador) return 'super_admin';
      if (user.roles.rol_administrador) return 'admin';
      if (user.roles.rol_analista) return 'analista';
      if (user.roles.rol_regular) return 'regular';
    }
    return 'invitado';
  }

  private cachedToken: string | null = null;
  private cachedExpMs: number | null = null;

  private isTokenExpired(token: string): boolean {
    if (this.cachedToken !== token) {
      this.cachedToken = token;
      const payload = this.decodeToken(token);
      if (!payload) {
        this.cachedExpMs = 0; // Token corrupto o ilegible: tratar como expirado
      } else {
        this.cachedExpMs = typeof payload.exp === 'number' ? payload.exp * 1000 : null;
      }
    }
    if (this.cachedExpMs === null) return false;
    return Date.now() >= this.cachedExpMs;
  }

  // Función para saber si el usuario está logueado con un token vigente
  estaLogueado(): boolean {
    const token = localStorage.getItem('token_geo');
    return !!token && !this.isTokenExpired(token);
  }

  tieneTokenExpirado(): boolean {
    const token = localStorage.getItem('token_geo');
    return !!token && this.isTokenExpired(token);
  }

  private limpiarTimer() {
    if (this.expirationTimer !== null) {
      clearTimeout(this.expirationTimer);
      this.expirationTimer = null;
    }
  }

  private programarExpiracion() {
    this.limpiarTimer();
    const token = localStorage.getItem('token_geo');
    if (!token) return;

    if (this.isTokenExpired(token)) {
      this.expirarSesion();
      return;
    }

    if (this.cachedExpMs !== null) {
      const remainingMs = this.cachedExpMs - Date.now();
      const MAX_TIMEOUT = 2147483647;
      if (remainingMs > 0 && remainingMs <= MAX_TIMEOUT) {
        this.expirationTimer = setTimeout(() => {
          if (this.tieneTokenExpirado()) {
            this.expirarSesion();
          }
        }, remainingMs + 250);
      }
    }
  }

  // Limpia la sesión si había un token guardado que ya expiró
  limpiarSiExpirado(): boolean {
    const token = localStorage.getItem('token_geo');
    if (token && this.isTokenExpired(token)) {
      this.limpiarTimer();
      localStorage.removeItem('token_geo');
      localStorage.removeItem('user_geo');
      this.cachedToken = null;
      this.cachedExpMs = null;
      this.currentUser.set(null);
      return true;
    }
    return false;
  }

  expirarSesion() {
    if (this.expirando) return;
    this.expirando = true;
    this.limpiarTimer();
    localStorage.removeItem('token_geo');
    localStorage.removeItem('user_geo');
    this.cachedToken = null;
    this.cachedExpMs = null;
    this.currentUser.set(null);

    if (!this.router.url.startsWith('/login')) {
      this.router
        .navigate(['/login'], {
          queryParams: { expired: 'true' },
          replaceUrl: true,
        })
        .finally(() => {
          this.expirando = false;
        });
    } else {
      this.expirando = false;
    }
  }

  logout(mostrarToast = true) {
    this.limpiarTimer();
    localStorage.removeItem('token_geo');
    localStorage.removeItem('user_geo');
    this.cachedToken = null;
    this.cachedExpMs = null;
    this.currentUser.set(null);
    this.router.navigate(['/login']);
    if (mostrarToast) {
      this.toastService.showInfo('Sesión cerrada correctamente.');
    }
  }
}
