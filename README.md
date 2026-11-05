# Aplicación móvil Ionic

Base general para el desarrollo de una aplicación móvil multiplataforma. El proyecto combina una interfaz construida con Angular e Ionic, ejecución nativa mediante Capacitor y un backend sencillo en PHP conectado a MySQL.

## Objetivo de la aplicación

Construir una aplicación móvil que permita a los usuarios autenticarse y acceder a las funcionalidades principales de la aplicación desde Android, iOS o navegador, manteniendo una sola base de código.

En esta base se implementan:

- Pantalla de inicio de sesión con correo y contraseña.
- Validación de credenciales contra un backend PHP.
- Consulta de usuarios activos almacenados en MySQL.
- Persistencia local de la sesión mediante Capacitor Preferences.
- Rutas protegidas para el contenido principal de la aplicación.
- Perfil personal editable desde la pantalla de bienestar.
- Check-in diario de bienestar relacionado con el usuario autenticado.
- Historial personal de energía, sueño, ánimo, estrés, movimiento, enfoque y estudio.
- Dashboard administrativo con usuarios, estadísticas y registros globales.
- Perspectiva con gráficas de los últimos 7, 14 o 30 días.
- Historial remoto con caché local para uso sin conexión.
- Tab 2 dedicada al historial personal de registros.
- Un check-in nuevo por usuario y por día calendario en la zona `America/Mexico_City`.

## Tecnologías

- [Angular 22](https://angular.dev/)
- [Ionic 9](https://ionicframework.com/)
- [Capacitor 8](https://capacitorjs.com/)
- `@ionic/storage-angular` para persistencia local de los check-ins.
- TypeScript
- PHP 8 o superior con PDO
- MySQL 8 o compatible
- Axios para las peticiones HTTP

## Arquitectura general

```text
Aplicación Ionic/Angular
        |
        | POST /login.php
        v
Backend PHP + PDO
        |
        v
Base de datos MySQL: ionic_app
```

El flujo de datos del módulo de bienestar es:

```text
Tab 1: usuario completa el check-in
  |
  | WellnessService.createCheckin()
  v
El API confirma la persistencia y la aplicación conserva una copia local
  |
  +--> POST /save_checkin.php crea el registro en MySQL
  |
  +--> PUT/PATCH /update_checkin.php actualiza el registro autenticado
  |
  +--> DELETE /delete_checkin.php elimina el registro autenticado

Tab 3: muestra primero Preferences, si existe
  |
  | axios GET /checkin_history.php?user_id=...
  v
PHP devuelve el historial del usuario
  |
  +--> actualiza la caché local
  +--> dibuja las gráficas personales
```

El frontend se encuentra en `src/`. El backend y el script de creación de la base de datos se encuentran en `database/`:

- `database/login.php`: endpoint HTTP para iniciar sesión.
- `database/save_checkin.php`: endpoint disponible para guardar un check-in en MySQL.
- `database/checkin_history.php`: devuelve el historial de un usuario con filtros de fecha.
- `database/update_checkin.php`: actualiza check-ins mediante PUT completo o PATCH parcial.
- `database/delete_checkin.php`: elimina un check-in autenticado del usuario actual.
- `database/admin_dashboard.php`: devuelve usuarios, estadísticas y registros para ADMIN.
- `database/login.sql`: crea la base de datos, la tabla `users` y un usuario de prueba.
- `src/app/services/auth.service.ts`: consume el endpoint y conserva la sesión local.
- `src/app/services/wellness.service.ts`: gestiona el CRUD remoto con Axios y mantiene una caché local para el historial.
- `src/app/guards/auth.guard.ts`: controla el acceso a las rutas autenticadas.
- `src/app/login/`: pantalla de inicio de sesión.
- `src/app/tab1/`: formulario del check-in diario.
- `src/app/tab2/`: historial personal de check-ins y rendimiento de estudio.
- `src/app/tab3/`: vista Perspectiva con las métricas personales.

## Base de datos MySQL

La base de datos se llama `ionic_app` y contiene la tabla `users` con los siguientes campos:

| Campo | Descripción |
| --- | --- |
| `id` | Identificador único autoincremental. |
| `name` | Nombre del usuario. |
| `email` | Correo único usado para iniciar sesión. |
| `password_hash` | Contraseña almacenada como hash seguro. |
| `is_active` | Indica si el usuario puede iniciar sesión. |
| `created_at` | Fecha de creación. |
| `updated_at` | Fecha de última actualización. |

El mismo script crea las tablas del módulo de bienestar.

### `wellness_checkins`

Guarda un registro diario asociado a `users.id`:

| Campo | Descripción |
| --- | --- |
| `id` | Identificador del check-in. |
| `user_id` | Usuario propietario del registro. |
| `name`, `email` | Datos copiados del usuario al momento del registro. |
| `age`, `role` | Edad opcional y ocupación principal. |
| `energy` | `high`, `medium` o `low`. |
| `slept_well` | `1` si durmió bien, `0` en caso contrario. |
| `mood` | Ánimo de 1 a 5. |
| `stress_level` | Carga o estrés de 1 a 5. |
| `movement_minutes` | Minutos aproximados de movimiento. |
| `focus_level` | Enfoque esperado de 1 a 5. |
| `note` | Nota libre opcional. |
| `created_at` | Fecha y hora de registro. |

### `study_performance`

Separa el rendimiento de estudio del bienestar general. Es opcional y se relaciona con el check-in mediante `checkin_id`.

| Campo | Descripción |
| --- | --- |
| `id` | Identificador del rendimiento. |
| `checkin_id` | Check-in al que pertenece. |
| `user_id` | Usuario propietario. |
| `score` | Rendimiento de 1 a 5. |
| `recorded_at` | Fecha y hora del registro. |

### Crear la base de datos

1. Inicia MySQL mediante XAMPP, Laragon, Docker o tu instalación local.
2. Ejecuta el archivo `database/login.sql` desde phpMyAdmin o desde la consola:

```bash
mysql -u root -p < database/login.sql
```

3. Si tu instalación usa otros datos de conexión, actualiza las constantes de conexión en `database/login.php`, `database/save_checkin.php` y `database/checkin_history.php`.

El script incluye un usuario de prueba:

```text
Correo: usuario@ejemplo.com
Contraseña: Cambiar123!
```

Estas credenciales son únicamente para desarrollo. Antes de publicar la aplicación, cambia la contraseña y no dejes credenciales de prueba en producción.

## Configurar el backend PHP

Coloca la carpeta `database/` dentro del directorio público de tu servidor PHP. Con Apache en XAMPP, una configuración posible es:

```text
C:\xampp\htdocs\ionic_api\login.php
```

La URL debe coincidir con la constante `LOGIN_URL` de `src/app/services/auth.service.ts`:

```typescript
const LOGIN_URL = 'http://localhost/ionic_api/login.php';
```

El historial remoto usa esta URL, definida en `src/app/services/wellness.service.ts`:

```typescript
const HISTORY_URL = 'http://localhost/ionic_api/checkin_history.php';
```

Por tanto, la carpeta pública debe contener como mínimo:

```text
C:\xampp\htdocs\ionic_api\
├── login.php
├── save_checkin.php
└── checkin_history.php
```

Para probar desde un dispositivo físico, `localhost` debe reemplazarse por la dirección IP local del equipo donde corre Apache. El dispositivo y el equipo deben estar conectados a la misma red.

El endpoint acepta una petición `POST` con este cuerpo JSON:

```json
{
  "email": "usuario@ejemplo.com",
  "password": "Cambiar123!"
}
```

Una respuesta exitosa tiene esta forma:

```json
{
  "ok": true,
  "message": "Inicio de sesión correcto.",
  "user": {
    "id": 1,
    "name": "Usuario de prueba",
    "email": "usuario@ejemplo.com"
  }
}
```

### Guardar un check-in en el backend

`save_checkin.php` recibe `POST` con JSON y un token en `Authorization` o `X-Auth-Token`. El backend obtiene el usuario desde el token y la tabla `users`; no confía en `user_id` ni en `email` enviados por el cliente.

```json
{
  "age": 20,
  "role": "student",
  "energy": "high",
  "slept_well": true,
  "mood": 4,
  "stress_level": 2,
  "movement_minutes": 30,
  "focus_level": 4,
  "note": "Me siento listo para estudiar.",
  "study_performance": 4
}
```

`study_performance` puede ser `null` u omitirse. Las escalas de ánimo, estrés, enfoque y rendimiento aceptan valores de 1 a 5.

Respuesta exitosa:

```json
{
  "ok": true,
  "message": "Check-in guardado.",
  "id": 12
}
```

### Leer el historial

`checkin_history.php` recibe `GET` con filtros opcionales `from` y `to` en formato `YYYY-MM-DD`, además del token de autenticación:

```text
GET /checkin_history.php?from=2026-09-01&to=2026-09-15
```

Devuelve un arreglo `history` ordenado por fecha ascendente. Cada elemento incluye `study_performance` como número o `null`.

## Caché local de check-ins

El servicio `WellnessService` usa Ionic Storage como caché y guarda cada registro con su `id` numérico como clave. El almacenamiento se inicializa desde `src/main.ts` mediante `IonicStorageModule.forRoot()`.

Métodos disponibles:

| Método | Función |
| --- | --- |
| `createCheckin(checkin)` | Intenta guardar en PHP/MySQL y conserva una copia local. |
| `getAllCheckins()` | Lee todos los registros cuyas claves son numéricas. |
| `getCheckinById(id)` | Lee un registro específico o devuelve `null`. |
| `updateCheckin(checkin)` | Actualiza un registro existente que tenga `id`. |
| `deleteCheckin(id)` | Elimina un registro local por id. |

La fuente remota es MySQL (`ionic_app`). Todas las operaciones CRUD (`Create`, `Read`, `Update`, `Delete`) están conectadas al backend PHP REST y cuentan con respaldo local y cola de sincronización offline (`syncPendingCheckins()`). Consulta [`ENDPOINTS_AND_AI_LOGBOOK_V2.md`](ENDPOINTS_AND_AI_LOGBOOK_V2.md) para la documentación oficial de endpoints y bitácora de IA (en inglés) de la Versión 2.0.

## Flujo dentro de Angular

### 1. Inicio de sesión

1. `LoginPage` llama a `AuthService.login()`.
2. `AuthService` envía correo y contraseña a `login.php`.
3. PHP busca el usuario activo y verifica `password_hash` con `password_verify()`.
4. Angular guarda `{ id, name, email }` en `currentUser` y en Capacitor Preferences.
5. El guard impide entrar a las pestañas si no existe una sesión.

### 2. Tab 1: check-in diario

1. Tab 1 restaura la sesión y toma el usuario autenticado.
2. El formulario permite registrar energía, sueño, ánimo, estrés, movimiento y enfoque.
3. El rendimiento de estudio es opcional porque puede registrarse después de una sesión.
4. `WellnessService.createCheckin()` envía el check-in al endpoint protegido y conserva una copia local.
5. La lista se actualiza y el historial remoto queda disponible para Tab 2 y Tab 3.
6. `editSurvey()` y `deleteSurvey()` conectan los botones de Tab 1 con `updateCheckin()` y `deleteCheckin()`.

### 3. Tab 3: Perspectiva

1. Tab 2 y Tab 3 intentan mostrar inmediatamente la última copia guardada.
2. Solicita al servidor el rango activo, inicialmente 14 días.
3. Cuando llega la respuesta, reemplaza la copia local y actualiza la caché.
4. Si falla la red, conserva los datos locales disponibles y muestra el estado `Copia local`.
5. El selector permite cambiar a 7, 14 o 30 días.

Las vistas representan:

- **Energía diaria:** convierte alta, media y baja a valores 5, 3 y 1.
- **Sueño y energía:** compara energía con un indicador de sueño de 1 o 3.
- **Rendimiento de estudio:** usa únicamente los registros opcionales de estudio.
- **Distribución de energía:** cuenta días con energía alta, media y baja.
- **Bienestar del periodo:** promedia energía, sueño y ánimo y lo expresa como porcentaje.

Para el CRUD mostrado en Tab 1, Ionic Storage es la fuente inmediata de datos. `Preferences` sigue utilizándose para conservar la caché del historial remoto que consume Tab 3.

## Instalación y ejecución

Requisitos: Node.js compatible con Angular 22 (`^22.22.3`, `^24.15.0` o `>=26.0.0`) y npm.

```bash
npm install
npm start
```

La aplicación quedará disponible normalmente en `http://localhost:4200`.

Comandos útiles:

```bash
npm run build    # Genera la compilación de producción
npm test         # Ejecuta las pruebas unitarias
npm run lint     # Ejecuta ESLint
```

## Ejecución en Android o iOS

Después de compilar la aplicación web, sincroniza Capacitor y abre el proyecto nativo:

```bash
npm run build
npx cap sync
npx cap open android
```

Para iOS, usa `npx cap open ios` en macOS con Xcode instalado.

## Próximos módulos

Esta base queda preparada para agregar los módulos funcionales del proyecto, por ejemplo:

- Perfil y administración de usuarios.
- Registro y recuperación de contraseña.
- Integración de nuevos servicios PHP y endpoints.
- Persistencia de fotografías y otros datos asociados al usuario.
- Notificaciones y funcionalidades específicas de Android/iOS.

Cada nuevo módulo debe mantener separadas la vista Ionic, la lógica de servicios y la comunicación con el backend.
