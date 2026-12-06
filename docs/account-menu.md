# Menú de usuario

En el área privada, el botón inferior de la barra lateral muestra el nombre
del perfil autenticado. Si no hay nombre válido, muestra «Usuario» en vez de
mostrar el correo. La barra contraída conserva acceso por icono y lector de pantalla.

El menú reúne **Mi cuenta**, **Editar perfil**, **Avatar**, **Seguridad**,
**Tema** (Sistema, Claro u Oscuro) y **Cerrar sesión**. El nombre y el avatar
se usan solo en la sesión privada y no forman parte del ranking.

En **Perfil** se edita el nombre visible. **Avatar** admite JPG, PNG o WebP
de hasta 1 MB, guardado en un bucket privado: solo la cuenta autenticada puede
leer o reemplazar su imagen. En **Seguridad** las cuentas con contraseña deben
verificar la contraseña actual antes de establecer una nueva de 12 caracteres o
más. Las cuentas que solo usan Google gestionan su contraseña con Google.
Este flujo no envía correos de recuperación ni muestra la contraseña existente.
Para entornos que permitan acceso directo a Supabase Auth, habilita también
la exigencia de contraseña actual en el proveedor de correo de Supabase.


**Datos académicos** muestra el grado, aula y período de las matrículas vigentes
o de las aulas asignadas al supervisor. Provincia y municipio se obtienen del
catálogo territorial vinculado: no se deducen del nombre de la escuela. Los
alumnos con matrícula aprobada ven solo los nombres de sus supervisores activos,
sin correos. En una matrícula pendiente, los nombres todavía no se muestran.


La página se divide en cuatro pestañas: **Perfil**, **Avatar**, **Datos
académicos** y **Seguridad**. Los enlaces directos del menú abren la pestaña
correspondiente y los campos de contraseña se vacían al salir de Seguridad.

La imagen privada se carga directamente en el navegador para conservar la sesión,
sin pasar por el optimizador de imágenes. El menú se refresca al guardar.

Sin avatar propio, RankUp intenta mostrar la foto de la identidad de Google.
No la copia al bucket ni reemplaza una imagen ya guardada.
