# Pruebas completas en local

Mantén el mismo código y las mismas migraciones. Separa los datos y las credenciales:

- **QA local:** Nuxt en localhost:3305 y un Supabase local descartable. Solo datos ficticios y correos capturados localmente.
- **Desarrollo compartido / piloto:** un proyecto Supabase independiente, para revisar actualizaciones y proveedores externos sin tocar producción.
- **Producción:** otro proyecto Supabase, con credenciales custodiadas por el hosting. No copies sus claves ni sus datos a QA.

## Preparación

1. Instala un runtime de contenedores compatible y el [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started). El stack aún no está configurado en el repositorio: inicialízalo, configura el origen y las redirecciones de Auth para http://localhost:3305, y levántalo con `supabase start`.
2. Prepara un [seed reproducible](https://supabase.com/docs/guides/local-development/seeding-your-database): un admin, dos supervisores de escuelas distintas, estudiantes ficticios, un plan activo, aulas y notas o solicitudes en varios estados. Para reiniciar, confirma primero el destino: `supabase db reset --local` repone migraciones y seed y descarta los cambios locales. No uses este flujo contra bases remotas.
3. Guarda la URL y la clave pública **locales** en `.env.qa` (Git ya lo ignora): `NUXT_SUPABASE_URL`, `NUXT_SUPABASE_PUBLISHABLE_KEY` y `NUXT_RANKUP_APP_ORIGIN=http://localhost:3305`. Para probar invitaciones, usa solo una clave secreta local compatible con la que exige el servidor. Nunca copies claves de producción.
4. En una terminal sin variables de otro ambiente, ejecuta `pnpm dev --dotenv .env.qa --host localhost --port 3305 --strictPort`. Comprueba invitaciones y recuperación en Mailpit. Comprueba la entrega de correos reales por separado en desarrollo compartido.

## Recorrido mínimo

- El admin invita al supervisor. El supervisor activa su cuenta y el admin lo asigna a un aula.
- El alumno solicita el aula. El supervisor autorizado aprueba; el de otra escuela no puede ver ni resolver la solicitud.
- El alumno envía dos notas. El supervisor certifica una y devuelve la otra; el alumno ve ambos resultados.
- Un traslado aprobado conserva las notas certificadas. Un traslado rechazado no cambia el aula activa.

Usa sesiones de navegador separadas. La demo liviana sirve para probar pantallas, pero no sustituye la prueba de Auth, correo, API y permisos con el entorno completo.
