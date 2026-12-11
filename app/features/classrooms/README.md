# Aulas: referencia para organizar por funcionalidades

La URL no define dónde debe vivir la lógica. Las rutas de Aulas siguen en
app/pages/classrooms: declaran layout, autenticación y metadatos, piden el
catálogo y entregan el resultado a la vista. Los permisos siguen verificándose
en el servidor; el middleware de navegación no los sustituye.

- **views/**: listado, ficha y composición visual con CustomTable y CustomTabs.
- **composables/**: estado y operaciones que forman un flujo. El alta maneja
  el formulario, la confirmación, los avisos y la actualización del listado.
- **repositories/**: consultas y cambios sobre el servidor. Conserva el contrato
  de /api/catalog/classrooms y usa claves distintas para listado y ficha.
- **utils/**: funciones puras de esta funcionalidad, como poner primero el aula
  recién creada sin duplicar filas. Extrae a shared solo si el uso deja de ser
  exclusivo de Aulas.

Para migrar otro módulo, conserva sus URLs, permisos y contratos; mueve primero
la vista, luego la lógica propia. No crees carpetas por anticipado ni dupliques
componentes compartidos. Verifica el flujo completo contra la versión anterior:
carga, acciones, errores, navegación y regreso. No añadas un gestor de estado
ni cambies la política de caché como parte de un traslado de archivos.
