import {
  ClubWebAccountStatus,
  ClubWebChangePassword,
  type ClubWebDeps,
  ClubWebLogIn,
} from '../../application/identity/mod.ts';
import { type ApiApp, param, type RequestScope } from '../http/app.ts';
import { registerDomainErrors } from '../http/errors.ts';
import { JsonBody } from '../http/json-body.ts';
import {
  SqlLoginAttemptLimiter,
  SqlSessionRepository,
  SqlTeacherAccounts,
  SqlUserRepository,
} from '../persistence/identity.ts';
import {
  SqlClubStudents,
  SqlStudentAccountActivity,
  SqlStudentAccountRepository,
} from '../persistence/student-accounts.ts';
import { LoggedClubWebAccessLog } from './access-log.ts';

/**
 * Rutas que usa la web del club (Payload, de servidor a servidor) para que alumnos y profesores entren con las
 * cuentas de Gestión: /api/club-web/*. Solo con la clave de servicio. Gestión no abre sesión: la sesión es de la web.
 * Documentación para la web: club-ajedrez-puerta-elvira/docs/gestion-api.md.
 */
export function registerClubWebRoutes(api: ApiApp): void {
  const { deps } = api;
  registerDomainErrors({ InvalidClubWebCredentials: [401, 'invalid_credentials'] });
  const route = (method: 'GET' | 'POST' | 'PUT', path: string) =>
    ({ method, path, access: 'service' }) as const;
  const clubWeb = (scope: RequestScope): ClubWebDeps => ({
    users: new SqlUserRepository(scope.tx),
    accounts: new SqlStudentAccountRepository(scope.tx),
    students: new SqlClubStudents(scope.tx),
    teachers: new SqlTeacherAccounts(scope.tx),
    sessions: new SqlSessionRepository(scope.tx),
    activity: new SqlStudentAccountActivity(scope.tx),
    hasher: deps.hasher,
    limiter: new SqlLoginAttemptLimiter(scope.tx, () => deps.clock.now()),
    log: new LoggedClubWebAccessLog(scope.log),
    clock: deps.clock,
  });
  /**
   * La IP de quien intenta entrar la pone la web (la petición llega desde su servidor): así el freno por IP es por
   * persona y no por la web entera.
   */
  const visitorIp = (body: JsonBody, scope: RequestScope) =>
    (body.optionalString('clientIp') ?? '').trim().slice(0, 64) || scope.clientIp;

  api.defineRoute(route('POST', '/api/club-web/login'), async (c, scope) => {
    const body = await JsonBody.from(c.req.raw);
    const member = await new ClubWebLogIn(clubWeb(scope)).execute(
      body.requiredString('login'),
      body.requiredString('password'),
      visitorIp(body, scope),
    );
    return c.json({ member });
  });

  api.defineRoute(route('PUT', '/api/club-web/password'), async (c, scope) => {
    const body = await JsonBody.from(c.req.raw);
    const member = await new ClubWebChangePassword(clubWeb(scope)).execute(
      body.requiredString('login'),
      body.requiredString('currentPassword'),
      body.requiredString('newPassword'),
      visitorIp(body, scope),
    );
    return c.json({ member });
  });

  api.defineRoute(route('GET', '/api/club-web/accounts/:kind/:id'), async (c, scope) => {
    const member = await new ClubWebAccountStatus(clubWeb(scope)).execute(
      param(c, 'kind'),
      param(c, 'id'),
    );
    return c.json(member === null ? { active: false } : { active: true, member });
  });
}
