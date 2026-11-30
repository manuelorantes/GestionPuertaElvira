# Acceso de servicio para la web del club

## Context

La web del club (Next.js y Payload en Vercel) tiene que comprobar el usuario y la contraseña de alumnos y
profesores contra Gestión, cambiar contraseñas y saber si una cuenta sigue valiendo. La API de Gestión solo
autenticaba personas con la cookie de sesión del panel
([Sesiones opacas en base de datos](specs/decisions/sesiones-opacas-en-base-de-datos.md)), que dejó pendiente
«un mecanismo de tokens aparte» para clientes de terceros.

## Decision

- Nuevo nivel de acceso **`service`** en la API, solo para las rutas `/api/club-web/*`. Se pasa con una **clave
  secreta compartida** en `Authorization: Bearer <clave>` (variable `CLUB_WEB_SERVICE_KEY` en Gestión y
  `GESTION_SERVICE_KEY` en la web). Se compara su SHA-256 en tiempo constante. Sin clave configurada, nadie pasa.
- Esas rutas **no aceptan la cookie del panel** ni dan acceso a nada más. Siguen exigiendo JSON (defensa CSRF) y
  respondiendo `no-store`.
- **Gestión no abre sesión** para la web: comprueba credenciales y responde quién es (alumno o profesor, con el id
  de su ficha, su nombre, con qué entra, si tiene contraseña temporal y desde cuándo vale su contraseña). La sesión
  es de la web, que pregunta de vez en cuando si la cuenta sigue valiendo (`GET /api/club-web/accounts/:kind/:id`) y
  la cierra si no, o si la contraseña cambió después de entrar.
- La web envía la **IP de quien intenta entrar** (`clientIp`): el freno por IP es por persona y no bloquea la web
  entera. Se confía en ella porque solo la manda quien tiene la clave.
- Los accesos van al log estructurado con el id del alumno o profesor, nunca con usuarios, emails ni contraseñas. No
  van al historial (serían cientos de entradas sin cambios de datos); el cambio de contraseña sí, firmado como «Web
  del club».
- La clave se genera aleatoria (al menos 32 caracteres), se guarda en los secretos de GitHub (`produccion`) y de
  Vercel, y se cambia en los dos sitios a la vez.

## Consequences

- Es una sola clave para un solo cliente. Si hubiera más clientes, cada uno tendría la suya (y su nivel de acceso).
- Si se filtra la clave, quien la tenga puede probar contraseñas (con el mismo freno de intentos) y saber si una
  cuenta está activa, pero no leer datos del club: hay que rotarla.
- La documentación de uso para la web vive en su repositorio: `club-ajedrez-puerta-elvira/docs/gestion-api.md`.
