# Tarea: Reglas de Comportamiento por Contexto

**Aplicación:** Pausa (Ionic + Angular 22 standalone + Capacitor 8)  
**Módulo intervenido:** `src/app/services/context-rules.service.ts` y `src/app/pausas-activas/`

---

## 1. Variables de contexto utilizadas

Se definieron **3 variables de contexto** reales obtenidas de los servicios y sensores de la aplicación:

| Variable | Tipo / Valores posibles | Fuente en la app | Descripción |
|---|---|---|---|
| `zoneStatus` | `'in-base' \| 'outside-base' \| 'no-base'` | `GeolocationService` | Indica si el usuario se encuentra dentro de su Zona Base configurada (radio de 200 m), fuera de ella o sin zona definida. |
| `isOnline` | `boolean` (`true \| false`) | `NetworkService` | Indica si el dispositivo cuenta con conexión a Internet real (o simulada para pruebas). |
| `activityLevel` | `'resting' \| 'moving'` | `@capacitor/motion` / selector de actividad | Indica si el usuario está en reposo (sedentario) o en movimiento. |

---

## 2. Reglas de decisión

| ID | Nombre de la regla | Condición lógica | Comportamiento habilitado en la app |
|---|---|---|---|
| **R1** | **Modo Completo en Zona Base** | `zoneStatus === 'in-base' && isOnline === true` | Habilita sincronización automática en la nube (`autoSyncEnabled = true`) y subida de evidencia multimedia (`cloudEvidenceEnabled = true`). Desactiva cola offline. Si está en reposo sugiere `stretching`; si está en movimiento sugiere `breathing`. |
| **R2** | **Modo Offline en Zona Base** | `zoneStatus === 'in-base' && isOnline === false` | Deshabilita la nube (`autoSyncEnabled = false`, `cloudEvidenceEnabled = false`) y activa la cola local pendiente (`offlineQueueEnabled = true`) para sincronizar al recuperar Internet. Sugiere `breathing` (100 % local). |
| **R3** | **Modo Movilidad (Ahorro de Datos)** | `zoneStatus === 'outside-base' && isOnline === true` | Mantiene sincronización ligera de métricas (`autoSyncEnabled = true`), pero **bloquea** la subida pesada de fotos/videos (`cloudEvidenceEnabled = false`) para ahorrar datos móviles. Si está en movimiento sugiere `visual`; si está detenido sugiere `breathing`. |
| **R4** | **Modo Autónomo Local (Fallback)** | `zoneStatus === 'no-base' \|\| (zoneStatus === 'outside-base' && !isOnline)` | Opera 100 % en modo local seguro con resguardo en cola pendiente (`offlineQueueEnabled = true`) y recomienda pausa `visual` sin dependencias externas. |

---

## 3. Código funcional

- **Motor de reglas reactivo:** [`src/app/services/context-rules.service.ts`](src/app/services/context-rules.service.ts)  
  Implementa `ContextRulesService` usando señales (`signal` y `computed`) de Angular y la función pura `evaluateRules(ctx: ContextSnapshot): ContextBehavior`.
- **Integración en la UI:** [`src/app/pausas-activas/pausas-activas.page.ts`](src/app/pausas-activas/pausas-activas.page.ts), [`pausas-activas.page.html`](src/app/pausas-activas/pausas-activas.page.html) y [`pausas-activas.page.scss`](src/app/pausas-activas/pausas-activas.page.scss).  
  Muestra en tiempo real las variables activas, la regla aplicada (`R1`–`R4`), las capacidades habilitadas/deshabilitadas y controles para probar los escenarios en la app.
- **Pruebas unitarias:** [`src/app/services/context-rules.service.spec.ts`](src/app/services/context-rules.service.spec.ts).

---

## 4. Diagrama de reglas

```mermaid
flowchart TD
    A["Evaluar Contexto (zoneStatus, isOnline, activityLevel)"] --> B{"zoneStatus === 'in-base'?"}
    B -- "Sí" --> C{"isOnline === true?"}
    C -- "Sí" --> R1["R1: Modo Completo en Zona Base\n• Sync nube: ON\n• Evidencia multimedia: ON\n• Cola offline: OFF\n• Pausa: stretching (reposo) / breathing (movimiento)"]
    C -- "No" --> R2["R2: Modo Offline en Zona Base\n• Sync nube: OFF\n• Evidencia multimedia: OFF\n• Cola offline: ON\n• Pausa: breathing (local)"]

    B -- "No" --> D{"zoneStatus === 'outside-base' && isOnline === true?"}
    D -- "Sí" --> R3["R3: Modo Movilidad (Ahorro de Datos)\n• Sync nube ligera: ON\n• Evidencia multimedia: OFF\n• Cola offline: OFF\n• Pausa: visual (movimiento) / breathing (reposo)"]
    D -- "No" --> R4["R4: Modo Autónomo Local (Fallback)\n• Sync nube: OFF\n• Evidencia multimedia: OFF\n• Cola offline: ON\n• Pausa: visual (sin dependencias)"]
```

---

## 5. Evidencia de escenarios de prueba

Se implementaron **5 escenarios de prueba automatizados** en `src/app/services/context-rules.service.spec.ts`:

1. **Escenario 1 (Regla R1):** `zoneStatus = 'in-base'`, `isOnline = true`, `activityLevel = 'resting'` → activa `full-cloud`, habilita `autoSyncEnabled` y `cloudEvidenceEnabled`, recomienda `stretching`.
2. **Escenario 2 (Regla R2):** `zoneStatus = 'in-base'`, `isOnline = false`, `activityLevel = 'resting'` → activa `offline-queue`, deshabilita nube, habilita `offlineQueueEnabled`, recomienda `breathing`.
3. **Escenario 3 (Regla R3):** `zoneStatus = 'outside-base'`, `isOnline = true`, `activityLevel = 'moving'` → activa `light-mobility`, mantiene `autoSyncEnabled = true`, bloquea `cloudEvidenceEnabled = false`, recomienda `visual`.
4. **Escenario 4 (Regla R4 Fallback):** `zoneStatus = 'no-base'` (y `outside-base` + `offline`) → activa `autonomous-local` con resguardo en cola local.
5. **Escenario 5 (Transición reactiva):** Cambio dinámico de `isOnline` de `true` → `false` → `true` en Zona Base, verificando la transición automática `R1 → R2 → R1`.

---

## 6. Cómo ayudó la IA a diseñar las reglas

1. **Detección de contexto existente en el proyecto:** La IA analizó la arquitectura de la app **Pausa** e identificó que ya existían `GeolocationService` (manejo de Zona Base) y `NetworkService` (estado de conexión y modo offline simulado), evitando duplicar lógica y conectando las reglas directamente a servicios reales.
2. **Estructuración sin conflictos ni estados huérfanos:** A partir del caso base (*zona + Internet*), la IA ayudó a construir una matriz de decisión completa (`R1`, `R2`, `R3`) más una regla de respaldo (`R4`) para cubrir cualquier combinación posible (como `no-base` o `outside-base` sin red).
3. **Separación de lógica pura y UI reactiva:** Propuso aislar las reglas en una función pura `evaluateRules()` dentro de `ContextRulesService` usando *signals* (`computed`) de Angular, lo que facilita tanto la actualización automática de la interfaz como las pruebas unitarias deterministas.
4. **Generación de casos de prueba y diagrama:** Ayudó a derivar los escenarios límite (especialmente la transición reactiva al perder y recuperar Internet) y a plasmar el flujo completo en un diagrama Mermaid claro.
