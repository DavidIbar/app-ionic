# Pausa v3.0.0 — Context-Aware Ionic App

Aplicación móvil multiplataforma de bienestar diario, pausas activas guiadas y monitoreo consciente del contexto, desarrollada con **Ionic 9 + Angular 22 (Standalone) + TypeScript 6 + Capacitor 8.5**, respaldada por una arquitectura cliente-servidor con **API REST en PHP 8 (PDO)**, **GraphQL en Node/Apollo** (con *failover* a PHP) y base de datos **MySQL (`ionic_app`)**.

- **Alumno:** David Ibarra Meza
- **Materia:** Programación Móvil II — Universidad Politécnica de Durango
- **Docente:** Fued Majul Ramírez
- **Versión:** `3.0.0` (`versionCode: 3`, `versionName: "3.0.0"`)
- **Repositorio Git:** <https://github.com/DavidIbar/app-ionic.git>

---

## 1. Matriz de Cumplimiento — Entrega Final v3.0

| # | Requisito | Implementación en Pausa v3.0.0 |
|---|---|---|
| 1 | **Ionic + Angular + TypeScript** | `@ionic/angular@9.0.0`, `@angular/core@22.0.4` (Standalone + Signals), `typescript@6.0.0`. |
| 2 | **Navegación** | `src/app/app.routes.ts`, `src/app/tabs/tabs.routes.ts` y guards (`auth.guard`, `admin.guard`, `user.guard`, `entry.guard`). |
| 3 | **Persistencia local** | Dual: `@ionic/storage-angular` (check-ins y cola offline) + `@capacitor/preferences` (sesión, caché de historial, host dinámico y páginas GraphQL). |
| 4 | **CRUD** | `WellnessService` (`POST save_checkin.php`, `GET checkin_history.php`, `PUT/PATCH update_checkin.php`, `DELETE delete_checkin.php`) en `Tab 1` y `Tab 2`. |
| 5 | **Arquitectura Cliente-Servidor** | Frontend Ionic/Capacitor ↔ API REST PHP 8 PDO + Servidor GraphQL ↔ MySQL. |
| 6 | **API REST** | Endpoints autenticados con token HMAC-SHA256 en `api/` (`login.php`, `register.php`, `save_checkin.php`, `checkin_history.php`, `update_checkin.php`, `delete_checkin.php`, `update_profile.php`, `admin_dashboard.php`). |
| 7 | **Base de datos remota** | MySQL `ionic_app` (`users`, `wellness_checkins`, `study_performance` y tablas de catálogo/dataset). |
| 8 | **Trabajo offline** | `NetworkService` (detección real + modo offline simulado) + caché local inmediata + cola de operaciones pendientes. |
| 9 | **Recuperación de conexión** | Reintento automático `syncPendingCheckins()` al reconectar, protegido con mutex `syncPromise` para evitar duplicados (`FIX-01`). |
| 10 | **Multimedia** | Síntesis de audio terapéutico con Web Audio API (`432 / 528 / 660 Hz`), captura de foto/video de evidencia en `pausas-activas`, y foto de perfil con inspección de metadatos EXIF (`@capacitor/camera` + `exifr`). |
| 11 | **Geolocalización** | `@capacitor/geolocation` + `GeolocationService` con cálculo de distancia Haversine para Zona Base de 200 m. |
| 12 | **Al menos un sensor** | `@capacitor/motion` (acelerómetro, giroscopio, brújula, nivel de burbuja, detección de pasos con histéresis y sacudidas) + `@capacitor/haptics` en `/tabs/sensores`. |
| 13 | **Comportamiento dependiente del contexto** | `ContextRulesService` (reglas `R1`–`R4` con Signals) integrando zona GPS + conectividad + nivel de actividad en vivo de los sensores. |
| 14 | **Manejo de permisos** | Solicitud y validación explícita para GPS, Cámara y `DeviceMotionEvent.requestPermission()` (iOS 13+), con degradación elegante si se deniegan. |
| 15 | **Manejo de errores** | `ApiStatusService`, interceptación HTTP nativa (`CapacitorHttp`), respaldos locales ante fallos de red, failover GraphQL puerto `4000` → `:80/ionic_api/graphql.php` y limpieza segura de `AudioContext`. |
| 16 | **Repositorio Git con historial** | Historial completo de evolución desde Unidad I (septiembre) hasta Unidad III (noviembre/diciembre) en `main`. |
| 17 | **APK instalable** | `Pausa_v3.0_final.apk` / `Pausa_v3.0_preliminary_debug.apk` (18.03 MB, Android debug instalable). |
| 18 | **Video demostrativo** | Video demostrativo de ejecución, arquitectura, sensores/contexto, offline y defensa de auditoría IA. |
| 19 | **README técnico** | Este documento (`README.md`). |
| 20 | **Diagrama de arquitectura** | Sección 2 de este README (Mermaid). |
| 21 | **Evidencias de pruebas** | Sección 7 de este README y [`FINAL_INTEGRATION_AND_AI_AUDIT_V3.md`](FINAL_INTEGRATION_AND_AI_AUDIT_V3.md). |
| 22 | **Bitácora de desarrollo impulsado por IA** | Sección 8 de este README y bitácoras detalladas por unidad. |

---

## 2. Diagrama de Arquitectura

### 2.1 Arquitectura General del Sistema (Cliente-Servidor + Contexto + Offline)

```mermaid
flowchart TB
    subgraph CLIENT["Cliente Móvil — Pausa v3.0.0 (Ionic 9 + Angular 22 + Capacitor 8.5)"]
        direction TB
        UI["Vistas Standalone\n/login, /register, /origen-datos\n/tabs/tab1..3, /tabs/pausas-activas\n/tabs/sensores, /tabs/graphql, /tabs/perfil, /tabs/admin"]

        subgraph CTX["Motor Context-Aware & Hardware"]
            GEO["GeolocationService\n@capacitor/geolocation (Haversine 200m)"]
            MOT["SensoresPage\n@capacitor/motion + @capacitor/haptics"]
            NET["NetworkService\nOnline / Offline real y simulado"]
            RULES["ContextRulesService\nSignals + evaluateRules() (R1–R4)"]
            MEDIA["Multimedia\nWeb Audio API + @capacitor/camera + exifr"]
        end

        subgraph SERVICES["Servicios de Datos y Red"]
            AUTH["AuthService\nToken HMAC-SHA256 + ApiConfigService"]
            WELL["WellnessService\nCRUD + Cola Offline + syncPromise Mutex"]
            GQLC["GraphqlService\nPaginación + Failover :4000 → :80"]
            HTTP["RestApiService + Axios Native Adapter\nCapacitorHttp / ApiStatusService"]
        end

        subgraph LOCAL["Persistencia Local"]
            ISTOR["Ionic Storage\nCheck-ins + Cola pendiente"]
            PREFS["Capacitor Preferences\nSesión, caché historial, host LAN, caché GraphQL"]
        end
    end

    subgraph SERVER["Capa de Servidor (LAN / Localhost)"]
        PHP["Backend PHP 8 + PDO (Puerto 80)\n/ionic_api/*.php (REST + graphql.php failover)"]
        NODE["Servidor GraphQL Node + Apollo (Puerto 4000)\nserver.js (+5,000 registros paginados)"]
    end

    DB[("MySQL 8 — ionic_app\nusers, wellness_checkins,\nstudy_performance, dataset")]

    UI --> AUTH & WELL & GQLC & RULES & MEDIA & MOT
    GEO --> RULES
    NET --> RULES & WELL
    MOT -- "activityLevel (resting/moving)" --> RULES
    RULES -- "R1–R4 (sync, evidencia, pausa sugerida)" --> UI

    AUTH & WELL --> HTTP
    WELL <--> ISTOR & PREFS
    AUTH & GQLC <--> PREFS

    HTTP -- "REST JSON + Bearer/X-Auth-Token" --> PHP
    GQLC -- "GraphQL Query (Primario :4000)" --> NODE
    GQLC -. "Failover automático (:80)" .-> PHP

    PHP --> DB
    NODE --> DB
```

### 2.2 Flujo de Decisión del Motor de Reglas de Contexto (`R1`–`R4`)

```mermaid
flowchart TD
    A["Evaluar Contexto (zoneStatus, isOnline, activityLevel)"] --> B{"zoneStatus === 'in-base'?"}
    B -- "Sí" --> C{"isOnline === true?"}
    C -- "Sí" --> R1["R1: Modo Completo en Zona Base\nSync nube: ON | Evidencia multimedia: ON | Cola offline: OFF\nPausa: stretching (reposo) / breathing (movimiento)"]
    C -- "No" --> R2["R2: Modo Offline en Zona Base\nSync nube: OFF | Evidencia multimedia: OFF | Cola offline: ON\nPausa: breathing (100% local)"]

    B -- "No" --> D{"zoneStatus === 'outside-base' && isOnline === true?"}
    D -- "Sí" --> R3["R3: Modo Movilidad (Ahorro de Datos)\nSync ligera: ON | Evidencia multimedia: OFF | Cola offline: OFF\nPausa: visual (movimiento) / breathing (reposo)"]
    D -- "No" --> R4["R4: Modo Autónomo Local (Fallback)\nSync nube: OFF | Evidencia multimedia: OFF | Cola offline: ON\nPausa: visual (sin dependencias externas)"]
```

---

## 3. Módulos Integrados en v3.0.0

| Módulo / Ruta | Archivos Principales | Funcionalidades Clave |
|---|---|---|
| **Autenticación y Host Dinámico** (`/login`, `/register`, `/origen-datos`) | `login/`, `register/`, `data-source/`, `auth.service.ts`, `api-config.service.ts` | Login/registro contra PHP/MySQL con token HMAC-SHA256, recuperación de sesión offline y configuración en vivo de la IP LAN del servidor. |
| **Check-in Diario (CRUD)** (`/tabs/tab1`) | `tab1/`, `wellness.service.ts`, `rest-api.service.ts`, `axios-native-adapter.ts` | Registro diario (1 por día calendario en `America/Mexico_City`), edición (`PUT/PATCH`), eliminación (`DELETE`) y respaldo local automático. |
| **Historial y Sincronización Offline** (`/tabs/tab2`) | `tab2/`, `network.service.ts`, `network-status.component.ts` | Historial personal, indicador de conectividad, simulador offline y sincronización automática con mutex al recuperar conexión. |
| **Perspectiva Analítica** (`/tabs/tab3`) | `tab3/` | Gráficas SVG interactivas con **D3.js** (7, 14 y 30 días) de energía, sueño, ánimo y rendimiento de estudio, con respaldo offline (`Copia local`). |
| **Pausas Activas Context-Aware** (`/tabs/pausas-activas`) | `pausas-activas/`, `geolocation.service.ts`, `context-rules.service.ts` | Temporizador circular SVG, audio sintetizado (Web Audio API 432/528/660 Hz), Zona Base GPS de 200 m (Haversine), captura de foto/video controlada por reglas `R1`–`R4`. |
| **Sensores Físicos y Háptica** (`/tabs/sensores`) | `sensores/` | Lectura en tiempo real con `@capacitor/motion` (acelerómetro, giroscopio, brújula, nivel de burbuja, pasos con histéresis, sacudidas con `@capacitor/haptics`) sincronizada con `ContextRulesService.activityLevel`. |
| **Paginador GraphQL** (`/tabs/graphql`) | `graphql-paginator/`, `graphql.service.ts`, `server.js`, `api/graphql.php` | Búsqueda y paginación sobre +5,000 registros en puerto `4000`, con *failover* automático a `graphql.php` (puerto `80`) y caché offline por página. |
| **Perfil EXIF y Panel Admin** (`/tabs/perfil`, `/tabs/admin`) | `perfil/`, `admin/`, `profile-photo.service.ts`, `admin.service.ts` | Foto de perfil con `@capacitor/camera`, extracción de metadatos EXIF (`exifr`), edición remota de perfil y dashboard global de KPIs para rol `ADMIN`. |

---

## 4. Base de Datos y Endpoints

### Tablas Principales (`ionic_app` en MySQL)
- **`users`**: `id`, `name`, `email`, `password_hash`, `role`, `is_active`, `created_at`, `updated_at`.
- **`wellness_checkins`**: `id`, `user_id`, `name`, `email`, `age`, `role`, `energy`, `slept_well`, `mood`, `stress_level`, `movement_minutes`, `focus_level`, `note`, `created_at`.
- **`study_performance`**: `id`, `checkin_id`, `user_id`, `score`, `recorded_at`.

### Endpoints REST (`api/` en Apache/PHP 8)
| Método | Endpoint | Propósito |
|---|---|---|
| `POST` | `/ionic_api/login.php` | Autenticación y emisión de token HMAC-SHA256. |
| `POST` | `/ionic_api/register.php` | Registro de nuevos usuarios. |
| `POST` | `/ionic_api/save_checkin.php` | Crear check-in diario autenticado. |
| `GET` | `/ionic_api/checkin_history.php` | Consultar historial filtrado por fechas (`from`, `to`). |
| `PUT` / `PATCH` | `/ionic_api/update_checkin.php` | Actualizar check-in completo o parcial. |
| `DELETE` | `/ionic_api/delete_checkin.php` | Eliminar check-in del usuario autenticado. |
| `POST` | `/ionic_api/update_profile.php` | Actualizar datos del perfil del usuario. |
| `GET` | `/ionic_api/admin_dashboard.php` | Métricas globales y gestión para administradores. |
| `POST` | `:4000/graphql` (failover `:80/ionic_api/graphql.php`) | Consultas paginadas sobre +5,000 registros. |

> Para la especificación completa de payloads y códigos HTTP, consulta [`ENDPOINTS_AND_AI_LOGBOOK_V2.md`](ENDPOINTS_AND_AI_LOGBOOK_V2.md).

---

## 5. Trabajo Offline y Recuperación de Conexión

1. **Lectura inmediata desde caché local:** `Tab 2`, `Tab 3` y `GraphQL` muestran primero los datos persistidos en `Ionic Storage` / `Preferences` y los actualizan al recibir respuesta del servidor.
2. **Cola offline de escritura:** Cuando `NetworkService` detecta pérdida de red (o se activa el modo offline simulado), `WellnessService.createCheckin()` guarda el registro localmente y lo encola como pendiente.
3. **Recuperación segura (Mutex):** Al restablecerse la conexión, `syncPendingCheckins()` ejecuta la sincronización en serie protegida por `syncPromise` (`FIX-01`), evitando envíos duplicados y fusionando elementos nuevos que lleguen durante el sincronizado.

---

## 6. Manejo de Permisos y Errores

- **Permisos nativos y web:**
  - **Geolocalización (`@capacitor/geolocation`):** Solicitud de permisos de ubicación con mensaje claro y modo degradado (`no-base` → Regla `R4`) si se deniega o no hay señal GPS.
  - **Cámara (`@capacitor/camera`):** Verificación de permisos antes de capturar foto de perfil o evidencia en pausas activas.
  - **Sensores (`@capacitor/motion`):** Manejo explícito de `DeviceMotionEvent.requestPermission()` en iOS 13+ y prevención de listeners duplicados en Android/Web (`FIX-04`), liberando recursos en `stop()`, `ionViewWillLeave()` y `ngOnDestroy()`.
- **Manejo de errores:**
  - Consola de estado `ApiStatusService` (con contraseñas censuradas `[REDACTED]`, `FIX-05`).
  - Fallbacks automáticos a caché local ante timeouts o errores HTTP.
  - Failover transparente de GraphQL del puerto `4000` al puerto `80` (`FIX-06`).
  - Cierre seguro de `AudioContext` y manejo de promesas rechazadas en Web Audio API (`FIX-07`).

---

## 7. Evidencias de Pruebas

| Tipo de Prueba | Comando Ejecutado | Resultado |
|---|---|---|
| **Análisis estático (Lint)** | `npm run lint` | ✅ `All files pass linting` (0 errores, 0 advertencias) |
| **Pruebas unitarias e integración** | `npx ng test --watch=false --browsers=ChromeHeadless` | ✅ **26 / 26 SUCCESS** en 11 suites (`context-rules`, `network-offline`, `pausas-activas`, `sensores`, `tab1`, `tab2`, `tab3`, `login`, `tabs`, `app`, `explore-container`) |
| **Compilación de producción** | `npm run build` | ✅ Bundle generado en `www/` sin errores ni advertencias |
| **Empaquetado nativo Android** | `npx cap sync android` + `gradlew assembleDebug` | ✅ `BUILD SUCCESSFUL` — APK generada (`18.03 MB`) y probada en dispositivo físico Android 12 (`M2004J19C`) |

---

## 8. Bitácora de Desarrollo Impulsado por IA

El desarrollo del proyecto incorporó IA de forma iterativa y auditada desde la Unidad I hasta la Unidad III:

### Evolución por Etapas
1. **Unidad I (v1.0 — Septiembre):** Base Ionic/Angular, login PHP/MySQL, guards de rutas, primer formulario de check-in y persistencia inicial.
2. **Unidad II (v2.0 — Octubre/Noviembre):** CRUD REST completo, cola offline con `Ionic Storage`, gráficas D3.js, servidor GraphQL con +5,000 registros y módulo de perfil con metadatos EXIF.
3. **Unidad III (v3.0 — Noviembre/Diciembre):** Pausas activas con Web Audio API y geolocalización Haversine, sensores físicos (`@capacitor/motion` + `@capacitor/haptics`), motor de reglas de contexto (`R1`–`R4`), integración final y auditoría técnica de código generado por IA.

### Verificación de Código Generado por IA (Errores Detectados y Corregidos)
Durante la auditoría técnica de v3.0 se detectaron y corrigieron **8 hallazgos** (documentados en detalle en [`FINAL_INTEGRATION_AND_AI_AUDIT_V3.md`](FINAL_INTEGRATION_AND_AI_AUDIT_V3.md)), entre los que destacan:
- **`ERR-01` (Crítico — IA):** *Race condition* en `syncPendingCheckins()` que enviaba `POST` duplicados al reconectar → corregido con mutex `syncPromise` y re-fusión de cola.
- **`ERR-02` (Alto — IA):** `cloudEvidenceEnabled` solo mostraba badges visuales sin bloquear realmente la captura/subida en `R2`/`R3`/`R4` → corregido con guards en TypeScript y `[disabled]` en HTML.
- **`ERR-03` (Alto — Integración):** `SensoresPage` no actualizaba `ContextRulesService.activityLevel` → conectado en `flushUi()` y reiniciado en `stop()`.
- **`ERR-05` (Alto — IA):** `auth.service.ts` registraba la contraseña en texto plano en `ApiStatusService` → censurado a `[REDACTED]`.
- **`ERR-06` (Medio — IA):** El failover de GraphQL reintentaba el mismo puerto `4000` caído en lugar de `:80/ionic_api/graphql.php` → corregido con `graphqlFallbackEndpoint()`.

### Documentación Detallada de Bitácoras en el Repositorio
- [`FINAL_INTEGRATION_AND_AI_AUDIT_V3.md`](FINAL_INTEGRATION_AND_AI_AUDIT_V3.md) — Integración final v3.0, pruebas y tabla completa `ERR-01` a `ERR-08`.
- [`TAREA_REGLAS_CONTEXTO.md`](TAREA_REGLAS_CONTEXTO.md) / [`CONTEXT_RULES_ASSIGNMENT.md`](CONTEXT_RULES_ASSIGNMENT.md) — Diseño de reglas `R1`–`R4`, diagrama y apoyo de IA.
- [`PROMPT_Y_VALIDACION_SENSORES.md`](PROMPT_Y_VALIDACION_SENSORES.md) / [`TAREA_SENSORES.md`](TAREA_SENSORES.md) — Prompt de investigación de `@capacitor/motion` y validación en dispositivo físico.
- [`ENDPOINTS_AND_AI_LOGBOOK_V2.md`](ENDPOINTS_AND_AI_LOGBOOK_V2.md) — Documentación de endpoints y bitácora de IA v2.0.

---

## 9. Instalación, Ejecución y Compilación Android

### Requisitos
- Node.js (`^22.22.3`, `^24.15.0` o `>=26.0.0`) y npm
- XAMPP / Apache + PHP 8 + MySQL 8
- Android Studio / SDK (opcional, para compilar APK)

### Levantar Backend y Base de Datos
1. Importa `database/login.sql` en MySQL (`ionic_app`).
2. Coloca la carpeta `api/` en `C:\xampp\htdocs\ionic_api\` e inicia Apache y MySQL.
3. (Opcional para GraphQL puerto `4000`) Desde la raíz del proyecto (`C:\Moviles II`), ejecuta:
   ```bash
   node server.js
   ```

### Ejecutar la App Web
```bash
cd app
npm install
npm start
```
Disponible en `http://localhost:4200`.

### Comandos de Verificación y Compilación Android
```bash
npm run lint                                       # ESLint
npx ng test --watch=false --browsers=ChromeHeadless # Suite Karma/Jasmine (26 tests)
npm run build                                      # Build producción en www/
npx cap sync android                               # Sincronizar con Android
cd android && .\gradlew.bat assembleDebug          # Generar APK debug
```
