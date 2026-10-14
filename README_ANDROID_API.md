# Pausa - solución Android para APIs con Ionic + Angular + Axios

## Qué estaba pasando

La app funciona en navegador porque Axios hace las peticiones desde el entorno web.
En Android, la aplicación corre dentro de un WebView. Las llamadas HTTP desde ese entorno
pueden quedar sujetas a las restricciones del WebView (CORS/HTTP).

El proyecto ya tenía `INTERNET` y `usesCleartextTraffic=true`, así que no cambié la red
del equipo ni el firewall.

## Solución aplicada

Se habilitó `CapacitorHttp`, que viene integrado con Capacitor y permite que las llamadas
`fetch`/`XMLHttpRequest` del WebView sean atendidas por el transporte HTTP nativo.
Axios sigue siendo Axios: **no se reemplazaron las llamadas de Axios**.

Archivos principales modificados:

- `capacitor.config.ts`
  - `plugins.CapacitorHttp.enabled = true`
  - `android.cleartext = true`
- `android/app/src/main/AndroidManifest.xml`
  - `INTERNET`
  - `usesCleartextTraffic=true`
  - `networkSecurityConfig`
- `android/app/src/main/res/xml/network_security_config.xml`
  - permite HTTP local
- `android/app/src/main/assets/capacitor.config.json`
  - se actualizó para el proyecto Android ya generado
- `src/app/services/auth.service.ts`
  - se conserva Axios para `login.php`
- `src/app/services/wellness.service.ts`
  - se conserva Axios para `checkin_history.php`

## Muy importante: puertos

Tu PHP se conecta a MySQL con:

`127.0.0.1:3306`

Ese `3306` es el puerto de **MySQL** y NO debe usarse desde el teléfono.

El teléfono debe llamar al servidor HTTP de Apache, por ejemplo:

`http://192.168.0.131:80/ionic_api/login.php`

El flujo correcto es:

Teléfono -> Apache/PHP :80 -> MySQL :3306

No:

Teléfono -> MySQL :3306

## Pasos para recompilar Android

Desde la raíz del proyecto:

```powershell
npm install
ionic build
npx cap sync android
npx cap open android
```

Después ejecuta la app desde Android Studio.

También puedes:

```powershell
npx cap run android
```

## Configuración dentro de la app

En login:

- IP/host: `192.168.0.131`
- Puerto: `80`
- correo y contraseña normales

La configuración se guarda localmente, por lo que no tienes que escribirla cada vez.

## Si quieres probar por USB

Otra opción es:

```powershell
adb reverse tcp:80 tcp:80
```

y usar:

- Host: `localhost`
- Puerto: `80`

Para la práctica por Wi-Fi, es más sencillo usar la IP LAN de la PC.

## Nota

Después de cambiar código web, siempre hay que hacer `ionic build` y `npx cap sync android`.
Capacitor copia el bundle web generado al proyecto Android durante el `sync`.
