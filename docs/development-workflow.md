# Flujo de desarrollo de RankUp

El perfil ejecutable es [.agents/vue-workflow.json](../.agents/vue-workflow.json).
Se adapta a Nuxt 4, Vue 3, TypeScript, Nuxt UI 4 y Supabase. No depende de las
herramientas ni de las autorizaciones del repositorio usado como referencia.

## Arquitectura y migración incremental

Organizar los módulos nuevos o refactorizados por feature:

```text
app/features/<feature>/
  views/
  components/
  composables/
  utils/
app/pages/                  # Rutas, metadatos y composición del feature
server/api/                 # Adaptadores HTTP: sesión, entrada y respuesta
server/features/<feature>/  # Servicios y lógica específica del servidor
shared/features/<feature>/  # Contratos o lógica pura realmente compartidos
tests/                      # Regresiones y pruebas PostgreSQL existentes
supabase/migrations/        # Evolución del esquema y permisos
```

Crear solo los directorios necesarios. Los archivos actuales en `shared/types`,
`shared/utils` y `server/utils` siguen funcionando durante la transición. Migrar
sus consumidores cuando se mueva un contrato; evitar duplicar contratos y crear
dependencias entre detalles internos de distintos features. Los módulos de notas,
certificación y ranking deben comunicar mediante contratos explícitos.

No cambiar rutas públicas, nombres de RPC ni permisos como efecto secundario de
una reorganización. Las comprobaciones de propiedad, matrícula y certificación
siguen en servidor y PostgreSQL; el estado de la UI no concede permisos.

## Validación

Usar `agent-workflow-core` y `vue-app-workflow` con este perfil. El validador
requiere Python 3.13 o posterior y ambas skills instaladas juntas. Ejecutar
`check-profile`, `plan-checks --base origin/dev` y `check-conventions --base origin/dev`
mediante el intérprete compatible disponible. No descargar ni instalar un runtime
sin informar, ni sustituir el validador por una comprobación parcial sin advertirlo.

La CI actual declara Node 24 y `package.json` fija pnpm 12.23.0. Antes de ejecutar
pnpm, añadir el runtime Codex al PATH. En PowerShell, cuando esa variable exista:

```powershell
$env:PATH = (Join-Path $env:CODEX_PRIMARY_RUNTIME_ROOT 'dependencies/bin') + [IO.Path]::PathSeparator + $env:PATH
```

Si falta la variable o el runtime, informar de la limitación. Verificar las
entradas de instalación según la skill antes de ejecutar `bootstrap`.

Los tests unitarios existentes usan `node:test`. El perfil selecciona archivos
mediante `.agents/run-node-tests.sh`, que necesita Bash (Git Bash en Windows).
Nunca ejecutar una selección vacía como si fuera una autorización de suite completa.
La selección por nombre no reemplaza el análisis de impacto: los tests de entrada,
feedback y permisos pueden tener nombres distintos a la fuente.

Los runners `tests/grades-rls.mjs`, `tests/certification-rls.mjs`,
`tests/ranking-rls.mjs` y `tests/catalog-rls.mjs` necesitan la variable
`RANKUP_TEST_PGLITE`, apuntando a la entrada JavaScript de una instalación local
de PGlite. No usan cuentas reales. El runner de catálogo aplica las migraciones
y cubre también aulas, publicación escolar, territorio y vista previa municipal.
Las pruebas SQL adicionales requieren revisar su runner y preparar una base
desechable; no se deben dar por ejecutadas al correr los tests unitarios.

No hay un linter Markdown instalado: comprobar rutas, enlaces y coherencia de la
documentación. Los cambios de notas, certificación y ranking actualizan sus guías;
los cambios visibles también actualizan las instrucciones de usuario afectadas en
`content/1.docs/1.getting-started/`.

`typecheck` y `build` son globales y se declaran sin preautorización. El alta de un
perfil nuevo no aprueba automáticamente sus comandos. Mostrar la selección
concreta antes de solicitar las autorizaciones que exija el planificador.

## Diseño y QA

Leer [las convenciones de UI](ui-conventions.md) y el feature Aulas antes de
modificar pantallas académicas. Comparar 1440 × 900 y 390 × 844, con los mismos
datos, tema y estado. Comprobar además teclado, foco, scroll y tráfico de red.

El servidor de QA debe usar destinos locales o Dev autorizados fijados en su
proceso. No leer `.env` para descubrir credenciales ni arrancar contra producción.
Si no hay sesión o fixtures adecuados, informar que la QA visual no se ejecutó.

## Repositorio y publicación

La base configurada es `dev` y el prefijo es `agent/`. Respetar la tabla de ramas
de `agent-workflow-core` y preservar los cambios existentes. Leer otro repositorio
como referencia no autoriza a sincronizarlo, cambiar sus ramas o reindexarlo.

La CI del checkout actual ejecuta instalación, lint y typecheck en cada push.
La referencia local `origin/dev` contiene además tests, build y smoke; revisar el
workflow de la rama que realmente se publicará. No atribuir a la CI local checks
que solo existen en otra revisión. Las integraciones de despliegue externas no se
pueden deducir únicamente de estos archivos.

Crear este perfil no autoriza commits, push, PR, merge, despliegues, escrituras
remotas ni envío de invitaciones.
