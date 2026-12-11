# Instalar RankUp desde cero en un VPS de pruebas

**Rama de despliegue: `dev`.** El VPS ejecuta Nuxt; PostgreSQL, Auth y Storage
siguen en un proyecto administrado de Supabase exclusivo del piloto. No uses
la base, claves ni datos de producción. No necesitas Docker en el VPS.

## 1. Prepara un Supabase vacío

1. Crea un proyecto dedicado y verifica su referencia antes de vincular la CLI.
   Desde una copia limpia del commit que vas a desplegar, ejecuta
   `supabase link --project-ref REF_DEL_PILOTO`, revisa `supabase migration list`
   y ejecuta `supabase db push --dry-run`. Si el destino y las migraciones son
   los correctos, aplica con `supabase db push`. No uses `db reset` remoto, no
   importes respaldos y no añadas fixtures por defecto.
2. En **Auth → URL Configuration**, configura **Site URL** con el origen HTTPS
   del piloto, sin barra final. Autoriza las URLs exactas de ese mismo origen
   con `/auth/confirm` y `/api/auth/recovery/callback`.
3. Configura el envío de correo de prueba antes de abrir registros externos.
   Mantén habilitada la confirmación por correo y una longitud mínima de
   12 caracteres. Para el piloto, deja Google deshabilitado si no lo vas a
   verificar. No copies la configuración de correo de producción.
4. Crea y confirma la cuenta dedicada al primer administrador. Verifica su UUID
   en Auth y usa el [procedimiento de acreditación](academic-catalog.md#permisos).
   El registro normal no concede permisos administrativos.

## 2. Compila y configura el servicio

El dominio actual es `https://srv44139-206152.vps.etecsa.cu`. Revisa
[SEO y métricas](seo-and-metrics.md) antes de compilar: `NUXT_PUBLIC_SITE_URL`
debe coincidir durante el build y la ejecución. Si usas otro hostname,
configúralo también en Caddy y en las redirecciones de Supabase Auth.

- Usa Linux, Node.js 24 y pnpm 12.23.0, como en el repositorio. Usa un usuario de
  despliegue con acceso de lectura al repo privado, distinto de la cuenta
  de servicio `rankup`, que no necesita acceso SSH.
- Desde un checkout del SHA aprobado de `origin/dev`, ejecuta
  `pnpm install --frozen-lockfile` y `pnpm build`. No copies `node_modules`
  ni una compilación de Windows. Conserva cada versión bajo
  `/srv/rankup/releases/<sha>`, con la carpeta completa `.output`.
  Haz que `/srv/rankup/current` apunte a la versión escogida. La cuenta
  de servicio debe tener lectura y acceso al directorio, no permiso para
  reemplazar la versión.
- Copia `deploy/vps/rankup.env.example` a `/etc/rankup/rankup.env` con
  propietario root y modo `0600`. Rellena el dominio, la URL y la clave
  publicable del piloto. Genera la clave de recuperación con
  `openssl rand -hex 32` y guárdala en el archivo, sin publicarla ni rotarla
  en cada despliegue. La clave de invitaciones es opcional y solo del servidor.
  No pongas secretos en Git, en argumentos de comandos ni en variables públicas.
- Instala `deploy/vps/rankup.service` en `/etc/systemd/system/rankup.service`.
  Si Node no está en `/usr/bin/node`, sustituye esa ruta por una instalación
  del sistema accesible al usuario `rankup`. Ejecuta
  `sudo systemd-analyze verify /etc/systemd/system/rankup.service`,
  `sudo systemctl daemon-reload` y `sudo systemctl enable --now rankup`.
- Comprueba `curl --fail http://127.0.0.1:3000/` antes de abrir tráfico público.
  Si falla, revisa `sudo journalctl -u rankup -n 80 --no-pager`. No compartas
  cabeceras de sesión, enlaces de invitación ni secretos al reportar errores.

## 3. Publica solo el piloto

Apunta el DNS al VPS, habilita 80/443 y restringe SSH a los administradores.
El puerto 3000 permanece ligado a loopback. Instala el sitio usando
`deploy/vps/Caddyfile` como ejemplo: fija el hostname real, valida la
configuración con `caddy validate --config /etc/caddy/Caddyfile` y recarga Caddy.
Si todavía no hay dominio, verifica el arranque mediante un túnel SSH y deja
pendientes las pruebas de Auth de extremo a extremo. No abras el login por HTTP.

## Antes de promover a main

- Confirma portada, documentación, registro, inicio/cierre de sesión y
  recuperación en HTTPS; verifica que las redirecciones no regresen a localhost.
- Con cuentas ficticias distintas, acredita al primer administrador y comprueba
  que alumno y supervisor solo accedan a lo que les corresponde.
- Reinicia el servicio y vuelve a comprobar el sitio. Conserva el SHA probado.
- Promueve ese cambio por PR a `main` cuando el piloto esté aprobado, usando
  otro proyecto de Supabase y otros secretos. El hosting de producción se elige
  aparte.
- Para revertir solo la app, apunta `current` a la versión anterior y reinicia.
  Esto no revierte migraciones; prepara y verifica un respaldo antes de aplicar
  cambios de esquema a una base con datos.

Referencias: [Nuxt Node.js](https://nuxt.com/docs/4.x/getting-started/deployment),
[Caddy HTTPS](https://caddyserver.com/docs/automatic-https),
[Supabase migrations](https://supabase.com/docs/guides/deployment/database-migrations),
[Supabase Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls).
