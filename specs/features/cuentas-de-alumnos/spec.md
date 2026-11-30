# Cuentas de alumnos y acceso a la web del club

Cada alumno de alta MAY tener una cuenta para entrar en la web del club, que gestiona el club desde la aplicación.
Los profesores entran en la web del club con su propia cuenta de la aplicación.
Estas cuentas de alumnos nunca dan acceso al panel de gestión.
Decisiones: [cuentas separadas del personal](../../decisions/cuentas-de-alumnos-separadas-del-personal.md) y
[acceso de servicio para la web del club](../../decisions/acceso-de-servicio-para-la-web-del-club.md).

### Requirement: Usuario de cada alumno
Cada cuenta de alumno MUST tener un usuario único, formado por la primera palabra de su nombre completo y la
siguiente, unidas por un punto, en minúsculas y sin tildes ni símbolos («nombre.apellido»).
Si ese usuario ya lo tiene otra cuenta, MUST llevar detrás el número de socio del alumno.
Al crear varias a la vez, se reparten por número de socio, del más antiguo al más nuevo.

#### Scenario: Dos alumnos con el mismo nombre
- **WHEN** se crean las cuentas de Lucía Moreno Pérez (socia nº 3) y Lucía Moreno Gil (socia nº 14)
- **THEN** la primera recibe el usuario «lucia.moreno» y la segunda «lucia.moreno14»

#### Scenario: Tildes y nombres de una palabra
- **WHEN** se crea la cuenta de «Álvaro Núñez» y la de «Zoe»
- **THEN** sus usuarios son «alvaro.nunez» y «zoe»

### Requirement: Cambiar el usuario
Administración MUST poder cambiar el usuario de una cuenta de alumno por otro que solo lleve letras sin tilde,
números y puntos entre palabras, de 3 a 40 caracteres. El sistema MUST comprobar antes que ninguna otra cuenta de
alumno lo tenga, y MUST rechazarlo si la tiene. La contraseña no cambia.

#### Scenario: Un nombre compuesto
- **WHEN** administración cambia el usuario «maria.jose» por «maria.jose.garcia»
- **THEN** la alumna entra desde entonces con «maria.jose.garcia» y su contraseña de siempre

#### Scenario: Un usuario ocupado
- **WHEN** administración intenta poner a una cuenta el usuario de otra
- **THEN** el sistema lo rechaza indicando que ya hay otra cuenta con ese usuario

### Requirement: Sección Usuarios → Alumnos
Administración y superadministración MUST tener en «Usuarios» la pestaña «Alumnos» con los alumnos de alta y los de
baja que conservan su cuenta: nombre, número de socio, usuario, estado (sin cuenta, activa, desactivada, contraseña
temporal, de baja) y último acceso a la web del club («Nunca» si no ha entrado). MUST poder filtrarse (todos, sin
cuenta, con cuenta, desactivadas o de baja) y buscarse por nombre, usuario o número de socio.
Superadministración ve además la pestaña «Personal» (ver la spec de autenticación); administración solo ve «Alumnos».
El profesorado no ve la sección.

#### Scenario: Administración entra en Usuarios
- **WHEN** una cuenta de administración abre «Usuarios»
- **THEN** ve las cuentas de los alumnos y no las del personal

### Requirement: Crear cuentas de alumnos
Desde la pestaña «Alumnos» MUST poder crearse la cuenta de un alumno de alta o, de una vez, las de todos los alumnos
de alta que aún no la tienen. Los socios provisionales y los alumnos de baja MUST NOT recibir cuenta, y un alumno MUST
NOT tener más de una. Cada cuenta nace con una contraseña temporal que se muestra una sola vez, junto al usuario, en
una lista que se puede imprimir o copiar para entregarla en persona.

#### Scenario: Cuentas pendientes
- **WHEN** administración pulsa «Crear cuentas pendientes» y lo confirma
- **THEN** cada alumno de alta sin cuenta recibe una, y se muestra la lista de usuarios y contraseñas temporales

#### Scenario: Un alumno con cuenta
- **WHEN** se intenta crear otra cuenta para un alumno que ya tiene una
- **THEN** el sistema lo rechaza

### Requirement: Restablecer, desactivar y reactivar
Administración MUST poder restablecer la contraseña de una cuenta de alumno (se muestra una contraseña temporal
nueva una sola vez, con su usuario), desactivarla y reactivarla, tras confirmarlo. Cada acción queda en el historial.

#### Scenario: Restablecer
- **WHEN** administración restablece la contraseña de Lucía
- **THEN** ve una contraseña temporal para entregársela, Lucía tendrá que cambiarla al entrar y su sesión en la web
  del club se cierra

### Requirement: Entrar en la web del club
La web del club MUST poder comprobar en la aplicación el usuario y la contraseña de un alumno, o el email y la
contraseña de una cuenta del personal vinculada a un profesor, y saber quién es: alumno o profesor, su nombre y si
tiene que cambiar la contraseña. MUST NOT dejar entrar con una cuenta desactivada, de un alumno de baja o del
personal sin profesor vinculado, y MUST responder igual en todos esos casos y con una contraseña incorrecta.
Los intentos fallidos repetidos MUST frenarse como en el inicio de sesión del panel.
Solo la web del club, identificada con su clave, MAY hacer estas consultas.

#### Scenario: Un alumno entra
- **WHEN** Lucía escribe en la web del club «lucia.moreno» y su contraseña
- **THEN** entra como alumna, y su último acceso queda en la pestaña «Alumnos»

#### Scenario: Un profesor entra
- **WHEN** un profesor escribe en la web del club el email y la contraseña de su cuenta de la aplicación
- **THEN** entra como profesor

#### Scenario: Un alumno de baja
- **WHEN** un alumno que se ha dado de baja intenta entrar en la web del club
- **THEN** no puede entrar, con el mismo mensaje que si la contraseña fuera incorrecta

### Requirement: Cambiar la contraseña desde la web del club
Un alumno o profesor MUST poder cambiar su contraseña desde la web del club indicando la actual. Para un alumno,
la nueva MUST tener al menos 8 caracteres y ser distinta de su usuario; para un profesor se aplican las reglas de
contraseñas del panel, y la que cambia es la de su cuenta de la aplicación (se le cierran las sesiones del panel).
Quien tiene una contraseña temporal MUST cambiarla antes de seguir en la web del club.

#### Scenario: Primera entrada de un alumno
- **WHEN** un alumno entra con su contraseña temporal y elige una nueva de 8 caracteres
- **THEN** su contraseña queda cambiada y sigue en la web del club

### Requirement: La sesión de la web del club sigue a la cuenta
La web del club MUST poder preguntar si un alumno o profesor que entró sigue pudiendo hacerlo, y MUST cerrar su
sesión si su cuenta se desactivó, el alumno se dio de baja o la contraseña cambió después de entrar.

#### Scenario: Cuenta desactivada
- **WHEN** administración desactiva la cuenta de un alumno que está dentro de la web del club
- **THEN** su sesión en la web se cierra como mucho en una hora
