import { HttpInterceptorFn, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY, catchError, of, throwError } from 'rxjs';
import { AuthService } from '../services/auth/authService';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const isLoginReq = req.url.includes('/auth/login');

  // Si el token ya expiró localmente, redirigir de inmediato sin esperar un 401 del servidor
  if (!isLoginReq && auth.tieneTokenExpirado()) {
    auth.expirarSesion();
    return EMPTY;
  }

  const token = localStorage.getItem('token_geo');

  let authReq = req;
  if (token) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });
  }

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // Si el error es de parseo pero el status es 200 OK, intentamos sanitizar y recuperar
      if (error.status === 200 && error.error && typeof error.error.text === 'string') {
        try {
          let text: string = error.error.text.trim();

          // 1. Eliminar cualquier carácter basura o advertencia antes del JSON real (busca '[' o '{')
          const firstChar = text.charAt(0);
          if (firstChar !== '[' && firstChar !== '{') {
            const startIdx = text.search(/[{}\[\]]/);
            if (startIdx !== -1) {
              text = text.substring(startIdx);
            }
          }

          // 2. Sanitizar caracteres de control no escapados dentro de cadenas (como nuevas líneas físicas o tabulaciones de la BD)
          let sanitizedText = text.replace(/[\x00-\x1F\x7F-\x9F]/g, (char) => {
            if (char === '\n') return '\\n';
            if (char === '\r') return '\\r';
            if (char === '\t') return '\\t';
            return ''; // Remover otros caracteres de control no permitidos
          });

          // 3. Intentar parsear el JSON sanitizado
          const parsed = JSON.parse(sanitizedText);
          console.log('[Interceptor] JSON recuperado y parseado con éxito tras fallo en Angular.');

          const successResponse = new HttpResponse({
            body: parsed,
            headers: error.headers,
            status: 200,
            statusText: 'OK',
            url: error.url || undefined
          });
          return of(successResponse);
        } catch (parseError) {
          console.error('[Interceptor] Fallo crítico al intentar parsear manualmente la respuesta:', parseError);
        }
      }

      if (error.status === 401 && !isLoginReq) {
        // Token inválido o expirado, limpiar y mandar a login de forma centralizada
        auth.expirarSesion();
      }
      return throwError(() => error);
    })
  );
};