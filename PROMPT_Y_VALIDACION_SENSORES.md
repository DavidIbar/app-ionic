# Prompt de investigación y validación posterior de la solución

**Proyecto:** Pausa (Ionic + Angular + Capacitor 8)  
**Capacidad implementada:** Sensores físicos (`@capacitor/motion`: acelerómetro, giroscopio y orientación) + retroalimentación háptica (`@capacitor/haptics`)  
**Pestaña:** `Sensores` (`/tabs/sensores`)

---

## 1. Prompt utilizado para investigar la API

> Necesito implementar al menos un sensor físico en mi app Ionic + Angular con Capacitor 8 para Android. Investiga el plugin oficial `@capacitor/motion`:
> 1. Cómo se instala y si requiere configuración nativa o permisos en Android e iOS.
> 2. Qué eventos expone (`accel` y `orientation`), qué estructura de datos devuelve cada uno (`AccelListenerEvent`, `RotationRate`) y en qué unidades se miden (`m/s²`, `°/s`, grados, `ms`).
> 3. Cuál es la diferencia entre `accelerationIncludingGravity` y `acceleration`.
> 4. Cómo iniciar y detener los listeners correctamente para no gastar batería ni dejar suscripciones abiertas.
>
> Con base en esa investigación, genera una vista en Angular que muestre los valores en tiempo real, detecte actividad, movimientos/pasos y sacudidas (con vibración usando `@capacitor/haptics`), e incluya una explicación breve de los datos en pantalla.

---

## 2. Validación posterior de la solución

Después de obtener la respuesta e implementar la vista en `src/app/sensores/`, se realizaron las siguientes validaciones técnicas y funcionales para comprobar que la información de la API y el código fueran correctos:

### A. Validación documental y de código
1. **Contraste de tipos y propiedades de la API:**
   - Se verificó en los tipos instalados de `@capacitor/motion@8.0.1` que `Motion.addListener('accel', ...)` entrega `AccelListenerEvent` con `accelerationIncludingGravity`, `acceleration`, `rotationRate` e `interval`, y que `Motion.addListener('orientation', ...)` entrega `RotationRate` (`alpha`, `beta`, `gamma`).
   - Se comprobó que `accelerationIncludingGravity` incluye la gravedad terrestre (~9.81 m/s² en reposo) y `acceleration` corresponde a la aceleración lineal sin gravedad (~0 m/s² en reposo).
2. **Permisos y ciclo de vida:**
   - Se confirmó que en **Android** `@capacitor/motion` funciona sobre las APIs web del WebView (`DeviceMotionEvent` y `DeviceOrientationEvent`), por lo que no requiere permisos en `AndroidManifest.xml` ni aparece como plugin nativo extra al sincronizar.
   - Se validó el manejo de permisos para **iOS 13+** mediante `DeviceMotionEvent.requestPermission()` al pulsar el botón **Iniciar sensores**.
   - Se verificó la liberación de recursos llamando a `handle.remove()` en `stop()`, `ionViewWillLeave()` y `ngOnDestroy()`.
3. **Optimización de UI:**
   - Como el sensor emite eventos a ~60 Hz (`interval ≈ 16 ms`), se validó que la actualización de señales en pantalla esté limitada cada `100 ms` (`UI_INTERVAL`) para evitar saturar el renderizado.

### B. Validación de compilación e instalación en dispositivo
| Prueba | Resultado observado | Estado |
|---|---|---|
| Compilación web (`npx ng build`) | Generó el bundle sin errores en `app/www` | ✅ Aprobado |
| Sincronización (`npx cap sync android`) | Copió los assets web a Android correctamente | ✅ Aprobado |
| Compilación APK e instalación (`gradlew.bat installDebug`) | `BUILD SUCCESSFUL`; APK instalado en dispositivo físico `M2004J19C` (Android 12) | ✅ Aprobado |
| Arranque en dispositivo (`adb shell am start` + `logcat`) | App iniciada (`PID 28214`) cargando `https://localhost` sin errores de Capacitor ni consola | ✅ Aprobado |

### C. Validación funcional en el dispositivo físico
Para dar por cerrada la entrega, en la pestaña **Sensores** del teléfono se comprueba que:
- Al dejar el teléfono quieto boca arriba, el eje Z marca ~9.81 m/s², la fuerza G ~1.00 g y la actividad indica **En reposo**.
- Al inclinar o girar el teléfono, cambian `alpha`, `beta`, `gamma`, la brújula y el nivel de burbuja.
- Al caminar o agitar el teléfono, aumentan los contadores de **movimientos/pasos** y **sacudidas**, y el dispositivo **vibra** al superar el umbral de sacudida (`15 m/s²`).
- Al pulsar **Detener sensores**, los contadores y lecturas se detienen inmediatamente.
