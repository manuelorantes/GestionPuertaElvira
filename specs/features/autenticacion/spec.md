# Autenticación y usuarios con roles

Solo las personas con una cuenta activa acceden al panel de administración.
Cada cuenta pertenece a una persona, se identifica con email y contraseña, y tiene un rol.
La web pública es accesible sin sesión.

### Requirement: Inicio de sesión
El sistema MUST permitir iniciar sesión con el email y la contraseña de una cuenta activa,
sin distinguir mayúsculas ni espacios alrededor del email.

#### Scenario: Credenciales correctas
- **WHEN** una persona introduce el email y la contraseña de su cuenta activa
- **THEN** entra al panel y ve la pantalla de resumen con su nombre y su rol

#### Scenario: Credenciales incorrectas
- **WHEN** el email no existe, la contraseña no coincide o la cuenta está desactivada
- **THEN** el sistema responde siempre «Email o contraseña incorrectos.» sin revelar cuál de los casos se ha dado

#### Scenario: Datos incompletos
- **WHEN** se intenta entrar sin email o sin contraseña
- **THEN** el sistema pide los campos que faltan y no hace el intento

### Requirement: Freno a los intentos repetidos
El sistema MUST bloquear durante 15 minutos los intentos de inicio de sesión
tras 5 fallos para un mismo email, o tras 30 fallos desde un mismo origen de red.

#### Scenario: Quinto fallo consecutivo
- **WHEN** se han producido 5 intentos fallidos para un email en los últimos 15 minutos
- **THEN** los nuevos intentos para ese email se rechazan, aunque la contraseña sea correcta, indicando cuántos minutos faltan

#### Scenario: Éxito antes del límite
- **WHEN** una persona acierta antes de agotar los intentos
- **THEN** el contador de fallos de ese email vuelve a cero

### Requirement: Panel protegido
El panel y sus datos MUST ser inaccesibles sin una sesión válida, aunque se conozca la dirección exacta.

#### Scenario: Acceso directo sin sesión
- **WHEN** alguien sin sesión abre una pantalla del panel
- **THEN** vuelve a la portada con el acceso abierto, y tras identificarse llega a la pantalla que pidió

#### Scenario: Datos sin sesión
- **WHEN** se piden datos del panel sin sesión válida
- **THEN** el sistema los rechaza indicando que hay que iniciar sesión

#### Scenario: Web pública
- **WHEN** cualquiera abre la portada
- **THEN** la ve completa sin necesidad de sesión

### Requirement: Una sola cuenta por navegador
La sesión es del navegador, no de la pestaña: entrar como otra cuenta o iniciar otra sesión en una pestaña
cambia la cuenta de todas.
Si una pestaña abierta en una sección sigue mostrando la cuenta anterior
y una acción es rechazada por falta de permiso,
el sistema MUST comprobar de quién es la sesión
y, si ha cambiado, pasar a esa cuenta y recolocar la pestaña en la pantalla que le corresponde,
sin mostrar el aviso de permiso.
Si la cuenta es la misma, el aviso de permiso se muestra como siempre.

#### Scenario: Suplantación abierta en otra pestaña
- **WHEN** administración descarta un hallazgo del diagnóstico en una pestaña mientras en otra ha entrado como una profesora
- **THEN** esa pestaña pasa a la cuenta de la profesora y sale de Contabilidad, sin aviso de permiso

### Requirement: Caducidad de la sesión
Una sesión MUST caducar tras 2 horas sin actividad y, en cualquier caso, a las 12 horas de iniciarse.
No existe la opción «mantener la sesión iniciada».

#### Scenario: Inactividad
- **WHEN** pasan 2 horas sin actividad en una sesión
- **THEN** la siguiente acción exige volver a identificarse

#### Scenario: Duración máxima
- **WHEN** una sesión cumple 12 horas desde que se inició, aunque haya tenido actividad
- **THEN** la siguiente acción exige volver a identificarse

### Requirement: Cierre de sesión
Cerrar sesión MUST invalidar la sesión de inmediato y borrar los datos del panel del navegador.

#### Scenario: Salir y volver atrás
- **WHEN** una persona cierra sesión y luego vuelve atrás en el navegador o reabre el panel
- **THEN** no ve datos del panel y se le pide identificarse

### Requirement: Contraseñas
Las contraseñas MUST tener al menos 12 caracteres y ser distintas del email.
Nunca se guardan ni se muestran en claro.

#### Scenario: Cambio de la propia contraseña
- **WHEN** una persona con sesión indica su contraseña actual y una nueva que cumple las reglas
- **THEN** la nueva contraseña queda guardada y el resto de sus sesiones abiertas se cierran

#### Scenario: Cambio rechazado
- **WHEN** la contraseña actual no es correcta o la nueva no cumple las reglas
- **THEN** el sistema rechaza el cambio y explica el motivo

### Requirement: Contraseña temporal
Las cuentas recién creadas o restablecidas MUST recibir una contraseña temporal,
y su titular MUST elegir una nueva antes de usar el panel.

#### Scenario: Primera entrada
- **WHEN** una persona entra con una contraseña temporal
- **THEN** solo puede elegir su nueva contraseña o cerrar sesión, y cualquier otra pantalla o dato del panel le exige hacerlo antes

#### Scenario: Contraseña elegida
- **WHEN** guarda una nueva contraseña válida
- **THEN** entra al panel con normalidad

### Requirement: Roles
Cada cuenta MUST tener un rol: superadministración, administración, profesorado o asistente.
Las secciones reservadas a administración MUST rechazar al profesorado.
Superadministración puede todo lo que puede administración y, además, es la única que accede al historial
(ver quién hizo qué, deshacer y volver a un punto) y a la importación de hojas de cálculo,
y la única que pasa la lista de cualquier clase (ver la spec de asistencia).
El asistente es la cuenta con la que la inteligencia artificial consulta y cambia datos a petición de la
junta: MUST tener los mismos permisos que administración (sin importación), MUST poder además consultar el
historial (quién hizo qué y el detalle de cada cambio) sin deshacer ni volver a un punto, y todo lo que hace
MUST quedar en el historial a su nombre, como el resto de cuentas.

#### Scenario: Asistente en el historial
- **WHEN** la cuenta de asistente consulta el historial
- **THEN** ve las acciones y su detalle como superadministración
- **WHEN** intenta deshacer una acción o volver a un punto
- **THEN** el sistema se lo impide indicando que no tiene permiso

#### Scenario: Profesorado en una sección de administración
- **WHEN** una cuenta de profesorado intenta acceder a una sección reservada a administración
- **THEN** el sistema se lo impide indicando que no tiene permiso, y en la aplicación vuelve a sus clases

### Requirement: Cuenta de profesorado vinculada a su profesor
Una cuenta de profesorado MUST vincularse a la ficha de un profesor para ver lo suyo: sus clases, sus grupos y sus
pagos (ver la spec de profesorado); además consulta, de solo lectura, «Clases» y «Alumnos» del club (ver las specs de
clases y alumnos). Su menú tiene solo esas secciones. Un profesor MUST tener
como mucho una cuenta vinculada. Se vinculan las cuentas de profesorado, administración y superadministración,
nunca la de asistente; al cambiar una cuenta a asistente se desvincula. Una cuenta de profesorado sin vincular
entra y ve un aviso para que administración la vincule, sin ningún dato.

#### Scenario: Vincular al crear la cuenta
- **WHEN** superadministración crea una cuenta con rol profesorado y elige a Lucía Moreno Gil como profesor
- **THEN** esa cuenta ve las clases de Lucía al entrar

#### Scenario: Una cuenta de asistente
- **WHEN** superadministración intenta vincular la cuenta de asistente a un profesor
- **THEN** el sistema lo rechaza

#### Scenario: Un profesor ya vinculado
- **WHEN** superadministración vincula a Lucía a una segunda cuenta
- **THEN** el sistema lo rechaza: ese profesor ya tiene otra cuenta vinculada

### Requirement: Administración que también da clases
Una cuenta de administración o de superadministración vinculada a un profesor MUST tener, abajo a la izquierda del
menú (en el móvil, en la barra de arriba), un botón para cambiar entre su espacio de administración y su espacio de
profesor. En el espacio de profesor funciona como cualquier cuenta de profesorado vinculada a ese profesor (su menú,
sus clases, sus listas, sus alumnos y sus pagos, y las secciones de administración la devuelven a sus clases), con
el botón para volver a administración. Al iniciar sesión, al cerrarla y al entrar como otra cuenta o volver a la
propia, empieza siempre en administración; al recargar la página sigue en el espacio en que estaba. Sin profesor
vinculado no hay botón.

#### Scenario: Pasar lista desde administración
- **WHEN** Ana, de administración y vinculada a su ficha de profesora, pulsa «Cambiar a profesor»
- **THEN** ve «Mis clases» con sus clases y puede pasar sus listas; con «Cambiar a administración» vuelve al resumen

#### Scenario: Al entrar
- **WHEN** Ana cierra sesión en su espacio de profesor y vuelve a entrar
- **THEN** entra en administración

### Requirement: Sección Usuarios
La sección «Usuarios» MUST tener dos pestañas: «Personal», con las cuentas del panel, y «Alumnos», con las cuentas de
los alumnos para la web del club (ver la spec de cuentas de alumnos). Superadministración ve las dos; administración
solo ve «Alumnos»; el profesorado y el asistente no ven la sección.
En «Personal», que solo ve superadministración, MUST estar todas las cuentas del panel: nombre, email,
rol, estado (activa o desactivada, y si tiene contraseña temporal) y última conexión (último inicio de sesión
o actividad; «Nunca» si no ha entrado). Por defecto muestra las activas, con filtros Activos, Desactivados y
Todos. La lista MUST poder ordenarse desde las cabeceras por usuario (por defecto, de la A a la Z), rol, estado o
última conexión, en ambos sentidos. Desde ella MUST poder crear cuentas, restablecer contraseñas (se muestra una contraseña temporal una
sola vez y se cierran sus sesiones), desactivar y reactivar cuentas, cambiar su rol y, en las de profesorado, administración y superadministración (también la suya),
elegir el profesor al que corresponden («Sin vincular» si ninguno). Nadie MUST poder
desactivar su propia cuenta ni cambiar su propio rol. Cada acción queda en el historial.

#### Scenario: Restablecer una contraseña
- **WHEN** superadministración restablece la contraseña de una cuenta y lo confirma
- **THEN** ve una contraseña temporal para entregarla en persona, y esa persona tendrá que cambiarla al entrar

#### Scenario: Su propia cuenta
- **WHEN** superadministración intenta desactivarse o quitarse el rol
- **THEN** no puede: en su fila no aparece «Desactivar» ni el selector de rol, y la API lo rechaza

### Requirement: Emails adicionales de una cuenta
Superadministración MUST poder añadir a cualquier cuenta, de forma opcional, otros emails («Emails» en su fila de la
sección Usuarios) y quitarlos, tras confirmarlo. Con cualquiera de ellos se entra en la misma cuenta, con la misma contraseña y el mismo
perfil (su email principal no cambia). Ningún email puede ser de dos cuentas, ni como principal ni como adicional. La
lista de Usuarios muestra los adicionales debajo del principal. Cada cambio queda en el historial.

#### Scenario: Entrar con el email personal
- **WHEN** superadministración añade «lucia.personal@gmail.com» a la cuenta de Lucía y Lucía entra con ese email y su
  contraseña
- **THEN** entra en su cuenta de siempre

#### Scenario: Un email de otra cuenta
- **WHEN** superadministración intenta añadir a una cuenta el email de otra
- **THEN** el sistema lo rechaza: ya existe una cuenta con ese email

### Requirement: Entrar como otra cuenta
Superadministración MUST poder entrar como otra cuenta desde la sección Usuarios, tras confirmarlo, para ver y
usar la aplicación como esa persona. No se puede entrar como uno mismo, como otra superadministración ni como
una cuenta desactivada. Mientras dura, un aviso fijo indica como quién se está usando y ofrece «Volver a mi
cuenta»; no se puede cambiar la contraseña de esa persona. El inicio y el fin quedan en el historial, y cada
acción se firma con la cuenta y con quien la suplanta («Junta (suplantada por Ana)»). Si quien suplanta deja de
poder entrar o de ser superadministración, la suplantación termina.

#### Scenario: Ver la aplicación como administración
- **WHEN** superadministración pulsa «Entrar como» en una cuenta de administración y lo confirma
- **THEN** ve el panel como esa cuenta, con el aviso arriba, y al pulsar «Volver a mi cuenta» vuelve a la suya, en el resumen, sea cual sea la sección en la que estuviera

### Requirement: Gestión técnica de cuentas
Quien mantiene la aplicación MUST poder, mediante un procedimiento técnico:
dar de alta cuentas con rol y contraseña temporal, desactivarlas y reactivarlas,
cambiar su rol y restablecer su contraseña.

#### Scenario: Alta
- **WHEN** se da de alta una cuenta con un email nuevo
- **THEN** se muestra una única vez su contraseña temporal

#### Scenario: Email repetido
- **WHEN** se intenta dar de alta un email que ya tiene cuenta
- **THEN** el alta se rechaza indicando que ya existe

#### Scenario: Desactivación
- **WHEN** se desactiva una cuenta
- **THEN** sus sesiones abiertas dejan de funcionar en su siguiente acción y no puede volver a entrar hasta que se reactive

#### Scenario: Restablecimiento
- **WHEN** se restablece la contraseña de una cuenta
- **THEN** se muestra una nueva contraseña temporal y se cierran todas sus sesiones

### Requirement: Registro de eventos de seguridad
Los inicios y cierres de sesión, los cambios de contraseña y las operaciones de gestión de cuentas
MUST quedar registrados con su resultado y la cuenta afectada,
sin incluir nunca emails ni contraseñas.

#### Scenario: Intento fallido
- **WHEN** falla un inicio de sesión
- **THEN** queda registrado como fallido, con la cuenta si existe, y sin el email ni la contraseña
