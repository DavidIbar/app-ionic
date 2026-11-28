# Tarea: Sensores / capacidades físicas con Capacitor

**App:** Pausa (Ionic + Angular + Capacitor 8) · **Pestaña nueva:** `Sensores` (`/tabs/sensores`)
**API usada:** [`@capacitor/motion`](https://capacitorjs.com/docs/apis/motion) (acelerómetro, giroscopio, orientación) + [`@capacitor/haptics`](https://capacitorjs.com/docs/apis/haptics) (vibración como retroalimentación).

---

## 1. Aplicación leyendo el sensor

| Archivo | Qué hace |
|---|---|
| `src/app/sensores/sensores.page.ts` | Registra los listeners `accel` y `orientation`, procesa los datos (magnitud, fuerza G, pasos, sacudidas, postura, brújula) y los expone con *signals*. |
| `src/app/sensores/sensores.page.html` | Muestra los datos en tarjetas, la gráfica en tiempo real, la brújula y el nivel de burbuja. |
| `src/app/sensores/sensores.page.scss` | Estilos. |
| `src/app/tabs/tabs.routes.ts`, `tabs.page.html`, `tabs.page.ts` | Ruta y botón de la pestaña **Sensores**. |

Instalación: `npm install @capacitor/motion` → `ng build` → `npx cap sync android`.

### Flujo
1. El usuario pulsa **Iniciar sensores** (en iOS 13+ se llama `DeviceMotionEvent.requestPermission()`, que exige un gesto del usuario; en Android no hace falta permiso).
2. `Motion.addListener('accel', …)` y `Motion.addListener('orientation', …)` empiezan a recibir eventos (~60 por segundo).
3. Cada evento se usa para detectar pasos y sacudidas; la pantalla se refresca como máximo cada 100 ms para no saturar la UI.
4. Al salir de la pestaña (`ionViewWillLeave`) o pulsar **Detener**, se llama a `handle.remove()` para liberar el sensor y ahorrar batería.

## 2. Datos mostrados en pantalla

- **Actividad detectada:** En reposo / Movimiento suave / activo / intenso (cambia el color de la tarjeta).
- **Contadores:** movimientos o pasos, sacudidas (el teléfono **vibra** con cada una) y fuerza G.
- **Postura del teléfono:** vertical, horizontal, boca arriba o boca abajo (se deduce de la gravedad).
- **Acelerómetro:** X, Y, Z con gravedad y sin gravedad (lineal), más la magnitud de cada uno.
- **Gráfica en vivo** de la magnitud de los últimos ~6 s (la línea punteada marca 1 g = 9.81 m/s²).
- **Giroscopio:** velocidad de rotación α, β, γ en °/s.
- **Orientación:** α (brújula, con punto cardinal N/NE/E…), β y γ, más un **nivel de burbuja** visual.
- Metadatos: plataforma, número de eventos y `interval` (ms entre muestras).

## 3. Explicación del evento y la información obtenida

### Evento `accel` → `AccelListenerEvent` (basado en `DeviceMotionEvent`)
| Campo | Unidad | Significado |
|---|---|---|
| `accelerationIncludingGravity {x,y,z}` | m/s² | Lectura cruda del acelerómetro, gravedad incluida. En reposo sobre una mesa: `z ≈ 9.81`, `x ≈ y ≈ 0`. Sirve para saber cómo está colocado el teléfono. |
| `acceleration {x,y,z}` | m/s² | Aceleración **lineal**: sólo el movimiento del usuario (el sistema resta la gravedad usando el giroscopio). En reposo ≈ 0. |
| `rotationRate {alpha,beta,gamma}` | °/s | Velocidad angular del **giroscopio** alrededor de los ejes Z, X e Y. |
| `interval` | ms | Tiempo entre muestras (≈16 ms ⇒ ~60 Hz). |

**Ejes del dispositivo:** X apunta a la derecha de la pantalla, Y hacia la parte de arriba y Z sale de la pantalla hacia el usuario.

### Evento `orientation` → `RotationRate` (basado en `DeviceOrientationEvent`)
| Campo | Rango | Significado |
|---|---|---|
| `alpha` | 0 a 360° | Giro sobre el eje Z (como una brújula). |
| `beta` | −180 a 180° | Inclinación hacia adelante o atrás (eje X). |
| `gamma` | −90 a 90° | Inclinación hacia la izquierda o la derecha (eje Y). |

### Cálculos que hace la app
- **Magnitud** = √(x² + y² + z²). Con gravedad ≈ 9.81 en reposo; **fuerza G** = magnitud / 9.80665.
- **Pasos/movimientos:** se cuenta uno cuando la aceleración lineal pasa de 2.2 m/s² (con histéresis: debe bajar de 1.1 antes de contar otro, y deben pasar al menos 300 ms).
- **Sacudida:** aceleración lineal > 15 m/s² → se cuenta y se llama a `Haptics.impact({ style: Heavy })`. Hay un tiempo de espera de 1 s entre sacudidas.
- **Postura:** el eje con mayor componente de gravedad indica cómo está colocado el teléfono.

> En Android los eventos llegan desde el WebView sin pedir permisos. En iOS se requiere `requestPermission()` tras un toque. En una PC de escritorio no hay acelerómetro: se puede simular con Chrome DevTools → *More tools → Sensors*.

## 4. Código
Ver los archivos en `src/app/sensores/`. Fragmento clave:

```ts
this.handles.push(await Motion.addListener('accel', (e) => this.onAccel(e)));
this.handles.push(await Motion.addListener('orientation', (e) => this.onOrientation(e)));
// ...
async stop() {
  await Promise.all(this.handles.map((h) => h.remove()));
}
```

## 5. Video de funcionamiento en dispositivo (guion sugerido, 1–2 min)
1. Abrir la app en el teléfono → pestaña **Sensores** → **Iniciar sensores**.
2. Teléfono quieto sobre la mesa: Z ≈ 9.81, “En reposo”, 1.00 g, postura boca arriba.
3. Levantarlo en vertical: Y ≈ 9.81 y cambia la postura. Girarlo en horizontal: cambia X.
4. Inclinarlo: se mueve la burbuja y cambian β y γ. Girarlo sobre la mesa: la brújula y α cambian.
5. Caminar con el teléfono: suben los pasos y la actividad pasa a “Movimiento activo”; se ve la gráfica.
6. Sacudirlo fuerte: el contador de sacudidas sube y **vibra**.
7. **Detener sensores**: los valores dejan de cambiar.

Para instalarla: `npx cap open android` → Run en el teléfono (con depuración USB activa), o `cd android && ./gradlew assembleDebug` y copiar el APK.

## 6. Prompt usado para investigar la API y validación posterior

### Prompt de investigación
> “Necesito implementar al menos un sensor físico en mi app Ionic + Angular 22 standalone con Capacitor 8 (Android). Investiga el plugin oficial `@capacitor/motion`: qué eventos expone (`accel`, `orientation`), la estructura exacta de `AccelListenerEvent` y `RotationRate`, las unidades y rangos de cada campo, si necesita permisos en Android/iOS y cómo liberar los listeners. Luego crea una página `Sensores` que muestre en pantalla el acelerómetro (con y sin gravedad), el giroscopio y la orientación, con una gráfica en vivo, que detecte pasos y sacudidas, vibre con Haptics al sacudir, limite la frecuencia de actualización de la UI y explique en la misma pantalla qué significa cada dato.”

### Validación posterior
| Prueba | Resultado esperado | ✔ |
|---|---|---|
| `ng build` compila sin errores | Bundle generado en `www/` | ✅ |
| `npx cap sync android` copia el build | Sync OK. `@capacitor/motion` **no aparece** en la lista nativa porque está hecho 100 % con web APIs (`DeviceMotionEvent` / `DeviceOrientationEvent`) dentro del WebView, así que no requiere código nativo ni permisos en Android | ✅ |
| Teléfono en reposo boca arriba | Z ≈ 9.8, magnitud ≈ 9.8, lineal ≈ 0, 1.00 g | ☐ (en dispositivo) |
| Teléfono vertical | Y ≈ 9.8, postura “Vertical” | ☐ |
| Inclinación | La burbuja se mueve; β/γ coinciden con la inclinación | ☐ |
| Caminar | El contador de pasos aumenta | ☐ |
| Sacudir | El contador de sacudidas aumenta y vibra | ☐ |
| Salir de la pestaña / Detener | Los listeners se eliminan (los eventos dejan de llegar) | ☐ |
| Navegador de escritorio sin sensor | Muestra el aviso “No se reciben eventos…” | ☐ |
| Contraste con la documentación oficial | Los campos y unidades coinciden con capacitorjs.com/docs/apis/motion y MDN `DeviceMotionEvent` | ✅ |
