# Cuentas de alumnos separadas de las cuentas del personal

## Context

La web del club (`club-ajedrez-puerta-elvira`, Payload) quiere que cada alumno y cada profesor entre con un usuario
y una contraseña para ver contenido según quién sea. El club quiere gestionar esos usuarios y contraseñas desde
Gestión, que ya conoce a todos sus alumnos y profesores, en vez de que cada persona se registre sola en la web.

Gestión solo tenía cuentas del personal (`User`): entran en el panel, con rol, y sus datos son de menores.
Muchos alumnos son menores sin email propio, y los hermanos comparten el email de la familia.

## Decision

- Los alumnos tienen una **cuenta propia** (`StudentAccount`, tabla `identity_student_account`), una por alumno y
  separada de `User`. **Nunca da acceso al panel**: no tiene rol, no abre sesión en Gestión y la API no la acepta
  en ninguna ruta del panel.
- Se entra con un **usuario**, no con un email: `nombre.apellido` (la primera palabra del nombre completo y la
  siguiente, en minúsculas, sin tildes ni símbolos). Si ya existe, el siguiente lleva detrás su número de socio
  (`lucia.moreno14`); al crearlas en bloque se reparten por número de socio, así que el usuario sin número es para
  el socio más antiguo. Administración puede cambiar el usuario, y Gestión rechaza uno que ya tenga otra cuenta.
  El usuario nunca lleva «@», así que no se confunde con el email de una cuenta del personal.
- Solo tienen cuenta los alumnos de alta (no los socios provisionales). Si un alumno se da de baja, su cuenta deja
  de funcionar sin borrarse; si vuelve a darse de alta, vuelve a funcionar.
- Las contraseñas de los alumnos piden **al menos 8 caracteres** y distintas del usuario (las del personal, 12):
  los hay muy pequeños. Toda cuenta nace o se restablece con una contraseña temporal que hay que cambiar al entrar.
- Los **profesores** no tienen cuenta aparte: entran en la web del club con su cuenta de Gestión (email y
  contraseña), siempre que esté vinculada a su ficha de profesor. Cambiar la contraseña desde la web cambia la de
  Gestión.
- Las gestiona **administración y superadministración** desde Usuarios → Alumnos (las cuentas del personal siguen
  siendo solo de superadministración, en Usuarios → Personal).
- Crear, renombrar, restablecer, desactivar y reactivar quedan en el historial, como las cuentas del personal.
  El último acceso va en una tabla aparte sin historial (`identity_student_account_login`), porque entrar no es un
  cambio de datos.

## Consequences

- Un fallo en la web del club o una contraseña de alumno filtrada no da acceso a datos del panel.
- Dos tipos de cuenta en el contexto Identity, con su propia política de contraseñas; el freno de intentos repetidos
  es el mismo para emails y usuarios.
- Si el club quiere un día una cuenta por familia (que vea a todos sus hijos), sería otro agregado; hoy es una por
  alumno, también entre hermanos.
- Cómo las usa la web: [Acceso de servicio para la web del club](specs/decisions/acceso-de-servicio-para-la-web-del-club.md).
