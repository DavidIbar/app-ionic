# Official API Endpoints Documentation & AI Usage Logbook — Version 2.0

**Project:** Pausa — Mobile Wellness & Study Performance Application  
**Version:** 2.0 (Unit II Final Deliverable)  
**Tech Stack:** Ionic 9 · Angular 22 · Capacitor 8 · PHP 8 (PDO REST API) · Node.js (Apollo GraphQL) · MySQL 8 (`ionic_app`)

---

## Table of Contents
1. [Version 2.0 Requirements Compliance Matrix](#1-version-20-requirements-compliance-matrix)
2. [Client-Server Architecture & Network Configuration](#2-client-server-architecture--network-configuration)
3. [Authentication & Security Headers](#3-authentication--security-headers)
4. [REST API Endpoints Documentation](#4-rest-api-endpoints-documentation)
5. [GraphQL API Endpoint Documentation](#5-graphql-api-endpoint-documentation)
6. [Local Persistence, Offline Synchronization & Network Error Handling](#6-local-persistence-offline-synchronization--network-error-handling)
7. [Multimedia Elements Implementation](#7-multimedia-elements-implementation)
8. [AI Usage Logbook (Bitácora de IA — With & Without AI Assistance)](#8-ai-usage-logbook-bitácora-de-ia--with--without-ai-assistance)

---

## 1. Version 2.0 Requirements Compliance Matrix

| Requirement | Status | Key Project Files | Technical Implementation Summary |
| :--- | :---: | :--- | :--- |
| **1. Unit I Features** | ✅ Done | `login/`, `register/`, `tab1/`, `tab2/`, `tab3/`, `pausas-activas/`, `perfil/`, `admin/` | Role-based authentication (`USER` / `ADMIN`), route guards, daily wellness check-in form, personal history, D3.js charts, active breaks timer, and user profile. |
| **2. Client-Server Architecture** | ✅ Done | `src/app/services/api-config.service.ts`, `database/*.php`, `server.js` | Decoupled mobile frontend (Ionic/Angular/Capacitor) communicating over HTTP with XAMPP PHP 8 PDO (`port 80`) and Node/Apollo GraphQL (`port 4000`) backed by MySQL (`ionic_app`). Dynamic IP configuration at `/origen-datos`. |
| **3. REST API** | ✅ Done | `database/*.php`, `src/app/services/rest-api.service.ts` | 10 RESTful PHP endpoints returning standardized JSON (`{ ok, message, ... }`) with CORS headers and semantic HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`, `500`). |
| **4. Remote CRUD** | ✅ Done | `src/app/services/wellness.service.ts`, `src/app/services/auth.service.ts` | • **Create:** `POST save_checkin.php`, `POST register.php`<br>• **Read:** `GET checkin_history.php`, `GET admin_dashboard.php`, `GET paginator.php`<br>• **Update:** `PUT`/`PATCH update_checkin.php`, `PUT update_profile.php`<br>• **Delete:** `DELETE delete_checkin.php?id=...` |
| **5. Local Persistence** | ✅ Done | `wellness.service.ts`, `auth.service.ts`, `profile-photo.service.ts`, `graphql.service.ts` | Dual storage engine:<br>1. `@ionic/storage-angular` for indexed check-in records.<br>2. `@capacitor/preferences` for session tokens, history cache (`wellness_history_<id>`), profile photos (`profile_photo_<id>`), and GraphQL/Admin cache. |
| **6. Synchronization** | ✅ Done | `wellness.service.ts` (`syncPendingCheckins`), `network.service.ts` (`onReconnect`) | Offline creations/edits are marked `_synced: false` and queued in `wellness_pending_queue`. Upon reconnection, `syncPendingCheckins()` automatically uploads each record to MySQL, replaces temporary IDs (`Date.now()`) with permanent MySQL IDs, and marks `_synced: true`. |
| **7. Network Error Handling** | ✅ Done | `network.service.ts`, `network-status.component.ts`, `rest-api.service.ts` | Reactive Angular Signals (`online`, `offline`, `syncing`), instant offline short-circuiting, Axios error classification (`ERR_NETWORK`, `ECONNABORTED`, `4xx`, `5xx`), user-friendly messages, and built-in offline simulator button. |
| **8. Multimedia Elements** | ✅ Done | `perfil/perfil.page.ts`, `pausas-activas/pausas-activas.page.ts`, `tab3/tab3.page.ts` | 1. **Native Camera & EXIF Metadata Parser** (`@capacitor/camera` + `exifr`).<br>2. **Web Audio API Real-Time Sound Synthesis** + **Animated SVG Progress Ring** in Active Breaks.<br>3. **Interactive D3.js SVG Charts** in Perspective (`Tab 3`). |
| **9. Functional UI** | ✅ Done | All pages under `src/app/` | Responsive Ionic 9 interface with real-time sync badges, edit/metadata modals, and pagination filters. |

---

## 2. Client-Server Architecture & Network Configuration

```text
+-------------------------------------------------------------------+
|                 MOBILE CLIENT (Ionic 9 + Angular 22)              |
|  • RestApiService (Axios + Native HTTP + Offline Short-Circuit)   |
|  • WellnessService / AuthService / GraphqlService / AdminService  |
|  • Local Persistence: @ionic/storage-angular + Cap. Preferences   |
|  • Deferred Sync Queue: wellness_pending_queue                    |
+-------------------+-------------------------------+---------------+
                    |                               |
   HTTP / JSON      | Port 80 (XAMPP Apache)        | Port 4000 (Node.js)
   (REST CRUD)      v                               v (Bulk Queries +5,000 rows)
+-----------------------------------+   +---------------------------+
|   REST API SERVER (PHP 8 + PDO)   |   |   APOLLO GRAPHQL SERVER   |
|   http://<IP>:80/ionic_api/*.php  |   |   http://<IP>:4000/graphql|
+-------------------+---------------+   +-------------+-------------+
                    |                                 |
                    +----------------+----------------+
                                     | PDO / mysql2 (Port 3306)
                                     v
                    +---------------------------------+
                    |   MySQL 8 DATABASE (ionic_app)  |
                    |   • users (+5,000 records)      |
                    |   • wellness_checkins (+5,000)  |
                    |   • study_performance           |
                    +---------------------------------+
```

### Dynamic Host Configuration (`/origen-datos`)
From the **`/origen-datos`** screen ([`DataSourcePage`](src/app/data-source/data-source.page.ts)), the server IP address can be updated at runtime without rebuilding the APK:
- **REST Base URL:** `http://<SERVER_IP>:80/ionic_api/`
- **GraphQL URL:** `http://<SERVER_IP>:4000/graphql` *(with automatic PHP fallback at `http://<SERVER_IP>:80/ionic_api/graphql.php`)*

---

## 3. Authentication & Security Headers

Protected endpoints require an **HMAC-SHA256 signed token** (`base64url(payload).base64url(signature)`) issued upon login (`login.php`), valid for 24 hours (`exp`).

### Required HTTP Headers for Protected Endpoints:
```http
Content-Type: application/json
Authorization: Bearer <TOKEN>
X-Auth-Token: <TOKEN>
```

---

## 4. REST API Endpoints Documentation

### Summary of REST Endpoints

| # | Endpoint | HTTP Method | Auth Required | CRUD Role & Description |
| :-: | :--- | :---: | :---: | :--- |
| 1 | `/ionic_api/index.php` | `GET` | Public | Server healthcheck, configured ports, and live database row counts |
| 2 | `/ionic_api/login.php` | `POST` | Public | User authentication and HMAC token generation |
| 3 | `/ionic_api/register.php` | `POST` | Public | **Create** — Register a new `USER` account |
| 4 | `/ionic_api/save_checkin.php` | `POST` | Token (`USER`/`ADMIN`) | **Create** — Save daily wellness check-in and optional study performance |
| 5 | `/ionic_api/checkin_history.php` | `GET` | Token (`USER`/`ADMIN`) | **Read** — Retrieve user check-in history with optional date filters |
| 6 | `/ionic_api/update_checkin.php` | `PUT` / `PATCH` | Token (Owner) | **Update** — Full (`PUT`) or partial (`PATCH`) update of an existing check-in |
| 7 | `/ionic_api/delete_checkin.php` | `DELETE` | Token (Owner) | **Delete** — Permanently delete a check-in owned by the user |
| 8 | `/ionic_api/update_profile.php` | `PUT` / `PATCH` | Token (`USER`/`ADMIN`) | **Update** — Update authenticated user's `name` and `email` in MySQL |
| 9 | `/ionic_api/admin_dashboard.php` | `GET` | Token (`ADMIN` only) | **Read** — Global KPIs, paginated users, and filtered check-in records |
| 10 | `/ionic_api/paginator.php` | `GET` / `POST` | Public / Token | **Read** — High-speed pagination and search across +5,000 records |

---

### 4.1. Server Healthcheck (`GET /ionic_api/index.php`)
Verifies Apache availability, active ports, and live row counts in the `ionic_app` MySQL database.

- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "status": "online",
  "message": "Backend XAMPP REST (Puerto 80) y GraphQL (Puerto 4000) configurados correctamente.",
  "database": {
    "name": "ionic_app",
    "total_users": 5005,
    "total_checkins": 5012,
    "total_study_records": 3210
  }
}
```

---

### 4.2. User Login (`POST /ionic_api/login.php`)
Authenticates an active user via `password_verify()` and returns user metadata along with a signed session token.

- **Consumed by:** [`AuthService.login()`](src/app/services/auth.service.ts)
- **Request Body (JSON):**
```json
{
  "email": "usuario@ejemplo.com",
  "password": "Cambiar123!"
}
```
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "message": "Inicio de sesión correcto.",
  "user": {
    "id": 1,
    "name": "Usuario de prueba",
    "email": "usuario@ejemplo.com",
    "role": "USER"
  },
  "token": "eyJzdWIiOjEsInJvbGUiOiJVU0VSIiwiZXhwIjoxNzYyNDUwMDAwfQ.abc123xyz..."
}
```
- **Error Responses:**
  - `400 Bad Request`: Invalid JSON payload.
  - `422 Unprocessable Entity`: Missing email or password.
  - `401 Unauthorized`: Invalid credentials or inactive user.

---

### 4.3. User Registration — CRUD CREATE (`POST /ionic_api/register.php`)
Creates a new user account with role `USER` and a bcrypt password hash (`password_hash(..., PASSWORD_DEFAULT)`).

- **Consumed by:** [`AuthService.register()`](src/app/services/auth.service.ts)
- **Request Body (JSON):**
```json
{
  "name": "Maria Lopez",
  "email": "maria@ejemplo.com",
  "password": "SecurePassword123"
}
```
- **Success Response (`201 Created`):**
```json
{
  "ok": true,
  "message": "Cuenta creada correctamente."
}
```
- **Error Responses:**
  - `422 Unprocessable Entity`: Name empty, invalid email, or password shorter than 8 characters.
  - `409 Conflict`: Email address is already registered (`SQLSTATE 1062`).

---

### 4.4. Create Wellness Check-in — CRUD CREATE (`POST /ionic_api/save_checkin.php`)
Inserts a daily wellness check-in into `wellness_checkins` and, if `study_performance` is provided, inserts a linked record into `study_performance` inside a single PDO database transaction. Enforces one new check-in per user per calendar day (`America/Mexico_City`).

- **Consumed by:** [`WellnessService.createCheckin()`](src/app/services/wellness.service.ts) & [`WellnessService.syncPendingCheckins()`](src/app/services/wellness.service.ts)
- **Headers:** `Authorization: Bearer <TOKEN>`
- **Request Body (JSON):**
```json
{
  "age": 21,
  "role": "Student",
  "energy": "high",
  "slept_well": true,
  "mood": 5,
  "stress_level": 2,
  "movement_minutes": 40,
  "focus_level": 4,
  "note": "Great focus during morning study session.",
  "study_performance": 5
}
```
- **Success Response (`201 Created`):**
```json
{
  "ok": true,
  "message": "Check-in guardado.",
  "id": 5013
}
```
- **Error Responses:**
  - `401 Unauthorized`: Missing, invalid, or expired token.
  - `409 Conflict`: User already submitted a check-in today.
  - `422 Unprocessable Entity`: Validation failed (`energy` must be `high|medium|low`; scales `1-5`).

---

### 4.5. Read Check-in History — CRUD READ (`GET /ionic_api/checkin_history.php`)
Returns the authenticated user's check-in history (`LEFT JOIN study_performance`), ordered chronologically, with optional date range and pagination parameters.

- **Consumed by:** [`WellnessService.getHistory()`](src/app/services/wellness.service.ts)
- **Query Parameters:**
  - `user_id` *(int, required)*: Target user ID (`ADMIN` can query any user; `USER` is restricted to their own ID).
  - `from` *(string `YYYY-MM-DD`, optional)*: Start date filter.
  - `to` *(string `YYYY-MM-DD`, optional)*: End date filter.
  - `limit` *(int, optional)*: Maximum rows (`1` to `1000`).
  - `offset` *(int, optional)*: Pagination offset.
- **Example Request:** `GET /ionic_api/checkin_history.php?user_id=1&from=2026-10-01&to=2026-11-05`
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "history": [
    {
      "id": 5013,
      "user_id": 1,
      "name": "Usuario de prueba",
      "email": "usuario@ejemplo.com",
      "age": 21,
      "role": "Student",
      "energy": "high",
      "slept_well": true,
      "mood": 5,
      "stress_level": 2,
      "movement_minutes": 40,
      "focus_level": 4,
      "note": "Great focus during morning study session.",
      "created_at": "2026-11-05 14:20:00",
      "study_performance": 5
    }
  ]
}
```

---

### 4.6. Update Check-in — CRUD UPDATE (`PUT` / `PATCH /ionic_api/update_checkin.php`)
Updates an existing check-in owned by the authenticated user:
- **`PUT`**: Validates and replaces all editable fields of the check-in.
- **`PATCH`**: Partially updates only the provided fields alongside `id`.

- **Consumed by:** [`WellnessService.updateCheckin()`](src/app/services/wellness.service.ts) & [`WellnessService.patchCheckin()`](src/app/services/wellness.service.ts)
- **Headers:** `Authorization: Bearer <TOKEN>`
- **Request Body (JSON):**
```json
{
  "id": 5013,
  "age": 21,
  "role": "Student",
  "energy": "medium",
  "slept_well": true,
  "mood": 4,
  "stress_level": 3,
  "movement_minutes": 45,
  "focus_level": 4,
  "note": "Updated note from Tab 1",
  "study_performance": 4
}
```
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "message": "Check-in actualizado.",
  "checkin": {
    "id": 5013,
    "user_id": 1,
    "energy": "medium",
    "mood": 4,
    "stress_level": 3,
    "movement_minutes": 45,
    "focus_level": 4,
    "note": "Updated note from Tab 1",
    "study_performance": 4
  }
}
```
- **Error Responses:**
  - `404 Not Found`: Check-in ID does not exist or does not belong to the user.
  - `422 Unprocessable Entity`: Invalid field values or missing fields on `PUT`.

---

### 4.7. Delete Check-in — CRUD DELETE (`DELETE /ionic_api/delete_checkin.php`)
Deletes a check-in record after verifying ownership by the authenticated user.

- **Consumed by:** [`WellnessService.deleteCheckin()`](src/app/services/wellness.service.ts)
- **Query Parameter:** `id` *(int, required)*
- **Example Request:** `DELETE /ionic_api/delete_checkin.php?id=5013`
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "message": "Check-in eliminado.",
  "id": 5013
}
```
- **Error Responses:**
  - `404 Not Found`: Check-in not found or not owned by the authenticated user.

---

### 4.8. Update User Profile — CRUD UPDATE (`PUT /ionic_api/update_profile.php`)
Updates the authenticated user's `name` and `email` in the `users` table and synchronizes the updated identity across their check-ins.

- **Consumed by:** [`AuthService.updateProfile()`](src/app/services/auth.service.ts) from [`PerfilPage`](src/app/perfil/perfil.page.ts)
- **Headers:** `Authorization: Bearer <TOKEN>`
- **Request Body (JSON):**
```json
{
  "name": "Juan Perez Updated",
  "email": "juan.perez@ejemplo.com"
}
```
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "message": "Perfil actualizado correctamente en el servidor.",
  "user": {
    "id": 1,
    "name": "Juan Perez Updated",
    "email": "juan.perez@ejemplo.com",
    "role": "USER"
  }
}
```
- **Error Responses:**
  - `409 Conflict`: Email address is already used by another user.
  - `422 Unprocessable Entity`: Invalid email or empty name.

---

### 4.9. Admin Dashboard (`GET /ionic_api/admin_dashboard.php`)
Restricted to `ADMIN` role. Returns global database KPIs (`total_users`, `total_checkins`, `average_mood`, `average_study_performance`), paginated users, and filtered check-in records.

- **Consumed by:** [`AdminService.getDashboard()`](src/app/services/admin.service.ts)
- **Optional Query Parameters:** `limit`, `offset`, `search`, `role`, `energy`.

---

### 4.10. Bulk Paginator (`GET` / `POST /ionic_api/paginator.php`)
High-performance REST pagination endpoint supporting `mode=users` and `mode=checkins` with `limit`, `offset`, `search`, `role`, and `energy` filters across +5,000 records.

---

## 5. GraphQL API Endpoint Documentation

- **Primary URL:** `POST http://<SERVER_IP>:4000/graphql` (Apollo Server)
- **Fallback URL:** `POST http://<SERVER_IP>:80/ionic_api/graphql.php`
- **Consumed by:** [`GraphqlService`](src/app/services/graphql.service.ts) in [`GraphqlPaginatorPage`](src/app/graphql-paginator/graphql-paginator.page.ts)

### Supported GraphQL Queries & Mutations:
```graphql
query GetPaginatedUsers($limit: Int, $offset: Int, $search: String, $role: String) {
  totalUsers(search: $search, role: $role)
  users(limit: $limit, offset: $offset, search: $search, role: $role) {
    id
    name
    email
    role
    is_active
    created_at
  }
}

query GetPaginatedCheckins($limit: Int, $offset: Int, $energy: String, $search: String) {
  totalCheckins(energy: $energy, search: $search)
  checkins(limit: $limit, offset: $offset, energy: $energy, search: $search) {
    id
    user_id
    name
    email
    energy
    mood
    stress_level
    focus_level
    movement_minutes
    note
    created_at
  }
}
```

---

## 6. Local Persistence, Offline Synchronization & Network Error Handling

### 6.1. Connection State Detection (`NetworkService` & `NetworkStatusComponent`)
Implemented in [`src/app/services/network.service.ts`](src/app/services/network.service.ts) and displayed across all main views via [`src/app/components/network-status/network-status.component.ts`](src/app/components/network-status/network-status.component.ts):
1. **Browser/OS Events (`online` / `offline`) & `navigator.onLine`**: Listens in real time to network interface changes.
2. **Reactive State with Angular Signals (`syncState`)**:
   - `'online'`: Connected and synchronized with the server (green status bar).
   - `'offline'`: Disconnected, operating on local cache (red status bar + pending queue counter).
   - `'syncing'`: Uploading queued offline records to MySQL (blue status bar with spinner).
3. **Active Communication Failure Detection (`reportNetworkFailure` / `reportNetworkSuccess`)**: If Wi-Fi is on but Apache (`port 80`) or Apollo (`port 4000`) is unreachable (`ERR_NETWORK` or `ECONNABORTED`), services notify `NetworkService` to activate local cache fallback.
4. **Built-in Offline Simulator (`toggleSimulatedOffline`)**: One-click button (`"Probar sin conexión"` / `"Reconectar red"`) in the status bar to demonstrate offline mode and auto-synchronization during live evaluations without disabling Wi-Fi.

### 6.2. Hybrid Local Storage & Deferred Sync Queue
1. **Deferred Sync Queue (`Capacitor Preferences` — key `wellness_pending_queue`)**:
   - Check-ins created or edited while offline receive a temporary ID (`Date.now()`), are flagged with `_synced: false`, and are added to `wellness_pending_queue`.
   - Upon reconnection (`networkService.onReconnect`), `WellnessService.syncPendingCheckins()` iterates through the queue, posts each item to `save_checkin.php`, removes the temporary ID, stores the permanent MySQL ID, and marks `_synced: true`.
2. **Indexed Record Store (`@ionic/storage-angular`)**: Stores individual check-ins by ID for instant local CRUD in `Tab 1`.
3. **Personal History Cache (`Capacitor Preferences` — key `wellness_history_<userId>`)**: Stores up to the last 50 check-ins for offline access in `Tab 2` and D3.js charts in `Tab 3`.
4. **GraphQL & Admin Cache (`graphql_cache_users_v1`, `graphql_cache_checkins_v1`, `admin_dashboard_cache_v1`)**: Preserves paginated batches so users can filter and paginate cached records even when the server is offline.

---

## 7. Multimedia Elements Implementation

1. **Native Camera, Photo Gallery & EXIF Metadata Inspector ([`PerfilPage`](src/app/perfil/perfil.page.ts))**:
   - Captures or selects user profile photos using `@capacitor/camera` (`Camera.getPhoto()`) and persists them locally per user via [`ProfilePhotoService`](src/app/services/profile-photo.service.ts).
   - Extracts binary **EXIF metadata** using `exifr` (Camera Make/Model, ISO, Aperture, Shutter Speed, Dimensions, and GPS coordinates) and displays it in an interactive modal.
2. **Real-Time Web Audio API Sound Synthesis & Animated SVG ([`PausasActivasPage`](src/app/pausas-activas/pausas-activas.page.ts))**:
   - Synthesizes relaxing harmonic sine-wave audio cues (`432 Hz` phase change, `528 Hz` start, `660–880 Hz` completion) using the native `AudioContext` (**Web Audio API**) synchronized with an interactive SVG circular progress ring during guided breathing, stretching, and visual rest exercises. Includes an accessible **`Sonido ON / Silencio`** toggle button.
3. **Interactive D3.js Vector Data Visualizations ([`Tab3Page`](src/app/tab3/tab3.page.ts))**:
   - Renders dynamic SVG charts for daily energy, sleep vs. energy correlation, study performance trends, and wellness distribution over 7, 14, or 30 days.

---

## 8. AI Usage Logbook (Bitácora de IA — With & Without AI Assistance)

| # | Module / Issue Encountered | Prompt / Query Used | Solved WITH AI Assistance | Solved WITHOUT AI (Independent Work) | Validation Performed |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | **REST Client & Android Native Cleartext / CORS Handling** | *"How to centralize GET, POST, PUT, PATCH, and DELETE requests with Axios in Ionic and prevent CORS/cleartext blocks on Android?"* | Generated the generic `RestApiService` with reactive Signals (`isLoading`, `lastError`) and the `axios-native-adapter.ts` bridge using `CapacitorHttp`. | Designed `/origen-datos` (`ApiConfigService`) to dynamically switch the server IP on physical phones and configured `usesCleartextTraffic` in `AndroidManifest.xml`. | Tested on web browser and Android APK over LAN IP (`192.168.x.x`) against XAMPP port `80`. |
| **2** | **Remote CRUD & Stateless HMAC Token Authentication** | *"Generate stateless HMAC-SHA256 token validation in PHP 8 without external libraries to protect `save_checkin.php`, `update_checkin.php`, `delete_checkin.php`, and `update_profile.php`."* | Implemented `createToken()` and `authenticateUser()` using `hash_hmac('sha256', ...)` in base64url, plus full `PUT` and partial `PATCH` validation logic. | Designed the relational MySQL schema (`users`, `wellness_checkins`, `study_performance`), daily limit rules (`America/Mexico_City`), and UI bindings in `Tab1Page` & `PerfilPage`. | Verified Create, Read, Update, and Delete operations directly in phpMyAdmin (`ionic_app`). |
| **3** | **False-Positive Online Status & 10s Timeouts When Server is Down** | *"How to detect when XAMPP is stopped even though Wi-Fi is connected, and display user-friendly error messages in Spanish?"* | Integrated `NetworkService` into `RestApiService`, `GraphqlService`, `AdminService`, and `AuthService` with instant offline short-circuiting, `reportNetworkFailure()`, and `<app-network-status>`. | Defined specific UX feedback messages for each HTTP code (`400`, `401`, `404`, `409`, `500`) and added the one-click offline simulator button in the UI. | Tested by stopping Apache in XAMPP Control Panel and clicking *"Probar sin conexión"*. |
| **4** | **Offline Check-ins Not Appearing in Tab 2 / Tab 3 & Duplicate IDs on Reconnect** | *"Refactor `WellnessService` so offline check-ins merge with cached history and replace temporary IDs after syncing."* | Assisted with refactoring `mergeCheckins()` and structuring unit tests in `network-offline.spec.ts`. | **Diagnosed root cause without AI:** `createCheckin()` wrote to `Ionic Storage` while `getHistory()` only read `Capacitor Preferences`, and `syncPendingCheckins()` did not remove temporary `Date.now()` IDs from cached history. Implemented `removeFromCachedHistory()` and `upsertInCachedHistory()` plus `ionViewWillEnter` in `Tab2Page`/`Tab3Page`. | Automated unit test suite (`network-offline.spec.ts`) + end-to-end offline-to-online sync test. |
| **5** | **GraphQL Paginator (+5,000 Records) & Offline Fallback Cache** | *"Create an Apollo GraphQL server connected to MySQL to paginate +5,000 users and check-ins with local cache fallback when offline."* | Created `server.js` (Apollo Server on port `4000`), `paginator.php` (REST fallback), and local caching keys (`graphql_cache_users_v1`, `graphql_cache_checkins_v1`) in `GraphqlService`. | Built the 5,000-record database seeder, designed multi-criteria filters (search, role, energy), and added response latency metrics (`ms`). | Paginated and filtered +5,000 records online and in offline fallback mode. |
| **6** | **Multimedia Integration (Camera EXIF + Web Audio API + SVG)** | *"How to parse EXIF metadata from Capacitor Camera photos and synthesize relaxing audio tones with Web Audio API during active breaks?"* | Integrated `exifr.parse()` in `PerfilPage` and sine-wave oscillator synthesis (`AudioContext`) in `PausasActivasPage`. | Built per-user local photo persistence (`ProfilePhotoService`), the interactive SVG breathing ring, and step-by-step timer state machine. | Tested photo capture, EXIF modal inspection, and audio toggle on web and Android APK. |
