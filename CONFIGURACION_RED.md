# Configuración de conexión desde celular

- En el login, captura la IPv4 de la laptop (por ejemplo `192.168.0.131`). Se guarda en Capacitor Preferences y se reutiliza para las llamadas Axios.
- Las rutas HTTP de la app apuntan a `http://<IP>:80/ionic_api/` (Apache/PHP). Coloca los PHP de `database/` en `htdocs/ionic_api/`.
- Los scripts PHP se conectan localmente a MySQL en `127.0.0.1:3306`, base `ionic_app`. El puerto 3306 es el puerto de MySQL, no el puerto HTTP al que se conecta Axios.
- Laptop y celular deben estar en la misma red. Permite Apache en el firewall de Windows y confirma que escucha en el puerto 80. El servidor MySQL no necesita exponerse a la red porque PHP accede por localhost.
- Si Apache usa otro puerto HTTP, actualiza `API_PORT` en `src/app/services/api-config.service.ts`.
