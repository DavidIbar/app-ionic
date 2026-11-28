# Assignment: Context-Aware Behavior Rules

**Application:** Pausa (Ionic + Angular 22 standalone + Capacitor 8)  
**Modified / Added Modules:** `src/app/services/context-rules.service.ts` and `src/app/pausas-activas/`

---

## 1. Context Variables

**3 context variables** were defined using the application's existing services and sensors:

| Variable | Type / Possible Values | Source in the App | Description |
|---|---|---|---|
| `zoneStatus` | `'in-base' \| 'outside-base' \| 'no-base'` | `GeolocationService` | Indicates whether the user is inside their configured Base Zone (200 m radius), outside it, or has no base zone set. |
| `isOnline` | `boolean` (`true \| false`) | `NetworkService` | Indicates whether the device has an active Internet connection (real or simulated for testing). |
| `activityLevel` | `'resting' \| 'moving'` | `@capacitor/motion` / activity toggle | Indicates whether the user is currently resting (sedentary) or moving. |

---

## 2. Decision Rules

| ID | Rule Name | Logical Condition | Enabled Application Behavior |
|---|---|---|---|
| **R1** | **Full Cloud Mode in Base Zone** | `zoneStatus === 'in-base' && isOnline === true` | Enables automatic cloud sync (`autoSyncEnabled = true`) and multimedia evidence upload (`cloudEvidenceEnabled = true`). Disables offline queue. Suggests `stretching` when resting or `breathing` when moving. |
| **R2** | **Offline Queue Mode in Base Zone** | `zoneStatus === 'in-base' && isOnline === false` | Disables cloud features (`autoSyncEnabled = false`, `cloudEvidenceEnabled = false`) and activates the local pending queue (`offlineQueueEnabled = true`) to sync once connectivity returns. Suggests `breathing` (100% local). |
| **R3** | **Light Mobility Mode (Data Saver)** | `zoneStatus === 'outside-base' && isOnline === true` | Keeps lightweight metric sync enabled (`autoSyncEnabled = true`), but **blocks** heavy photo/video uploads (`cloudEvidenceEnabled = false`) to save mobile data. Suggests `visual` break when moving or `breathing` when stationary. |
| **R4** | **Autonomous Local Mode (Fallback)** | `zoneStatus === 'no-base' \|\| (zoneStatus === 'outside-base' && !isOnline)` | Operates 100% locally with pending queue storage (`offlineQueueEnabled = true`) and recommends a quick `visual` break with zero external dependencies. |

---

## 3. Working Code

- **Reactive Rules Engine:** [`src/app/services/context-rules.service.ts`](src/app/services/context-rules.service.ts)  
  Implements `ContextRulesService` using Angular signals (`signal` and `computed`) and the pure decision function `evaluateRules(ctx: ContextSnapshot): ContextBehavior`.
- **UI Integration:** [`src/app/pausas-activas/pausas-activas.page.ts`](src/app/pausas-activas/pausas-activas.page.ts), [`pausas-activas.page.html`](src/app/pausas-activas/pausas-activas.page.html), and [`pausas-activas.page.scss`](src/app/pausas-activas/pausas-activas.page.scss).  
  Displays the active context variables, the triggered rule (`R1`–`R4`), enabled/disabled capabilities, and interactive buttons to simulate scenarios in real time.
- **Unit Tests:** [`src/app/services/context-rules.service.spec.ts`](src/app/services/context-rules.service.spec.ts).

---

## 4. Rules Diagram

```mermaid
flowchart TD
    A["Evaluate Context (zoneStatus, isOnline, activityLevel)"] --> B{"zoneStatus === 'in-base'?"}
    B -- "Yes" --> C{"isOnline === true?"}
    C -- "Yes" --> R1["R1: Full Cloud Mode in Base Zone\n• Cloud Sync: ON\n• Media Evidence: ON\n• Offline Queue: OFF\n• Break: stretching (resting) / breathing (moving)"]
    C -- "No" --> R2["R2: Offline Queue Mode in Base Zone\n• Cloud Sync: OFF\n• Media Evidence: OFF\n• Offline Queue: ON\n• Break: breathing (100% local)"]

    B -- "No" --> D{"zoneStatus === 'outside-base' && isOnline === true?"}
    D -- "Yes" --> R3["R3: Light Mobility Mode (Data Saver)\n• Light Cloud Sync: ON\n• Media Evidence: OFF\n• Offline Queue: OFF\n• Break: visual (moving) / breathing (resting)"]
    D -- "No" --> R4["R4: Autonomous Local Mode (Fallback)\n• Cloud Sync: OFF\n• Media Evidence: OFF\n• Offline Queue: ON\n• Break: visual (no dependencies)"]
```

---

## 5. Test Scenario Evidence

**5 automated unit test scenarios** were implemented in `src/app/services/context-rules.service.spec.ts`:

1. **Scenario 1 (Rule R1):** `zoneStatus = 'in-base'`, `isOnline = true`, `activityLevel = 'resting'` → activates `full-cloud`, enables `autoSyncEnabled` and `cloudEvidenceEnabled`, recommends `stretching`.
2. **Scenario 2 (Rule R2):** `zoneStatus = 'in-base'`, `isOnline = false`, `activityLevel = 'resting'` → activates `offline-queue`, disables cloud features, enables `offlineQueueEnabled`, recommends `breathing`.
3. **Scenario 3 (Rule R3):** `zoneStatus = 'outside-base'`, `isOnline = true`, `activityLevel = 'moving'` → activates `light-mobility`, keeps `autoSyncEnabled = true`, blocks `cloudEvidenceEnabled = false`, recommends `visual`.
4. **Scenario 4 (Rule R4 Fallback):** `zoneStatus = 'no-base'` (and `outside-base` + `offline`) → activates `autonomous-local` with local queue fallback.
5. **Scenario 5 (Reactive Transition):** Dynamic `isOnline` toggle from `true` → `false` → `true` inside Base Zone, verifying automatic transition `R1 → R2 → R1`.

### Execution Results
- **Build (`npx ng build`):** Exited with code 0 (`www/` bundle generated).
- **Unit Tests (`npx ng test --watch=false --browsers=ChromeHeadless --include=**/context-rules.service.spec.ts`):**
  ```text
  Chrome Headless 158.0.0.0 (Windows 10): Executed 5 of 5 SUCCESS (0.139 secs / 0.091 secs)
  TOTAL: 5 SUCCESS
  ```

---

## 6. How AI Helped Design the Rules

1. **Discovering Existing Context Sources:** The AI analyzed the **Pausa** codebase and identified `GeolocationService` (Base Zone tracking) and `NetworkService` (online/offline state and simulated offline mode), avoiding duplicate logic by connecting the rules directly to real services.
2. **Building a Conflict-Free Decision Matrix:** Starting from the core case (*zone + Internet*), the AI structured mutually exclusive rules (`R1`, `R2`, `R3`) plus a safe fallback (`R4`) so no combination of context values (such as `no-base` or `outside-base` while offline) is left unhandled.
3. **Separating Pure Logic from Reactive UI:** It proposed isolating the rule evaluation in a pure `evaluateRules()` function inside `ContextRulesService` backed by Angular signals (`computed`), making both UI updates and deterministic unit testing straightforward.
4. **Generating Edge-Case Tests and Diagram:** It helped derive the reactive network-transition test case (disconnecting and reconnecting inside the Base Zone) and translated the decision tree into a clear Mermaid flowchart.
