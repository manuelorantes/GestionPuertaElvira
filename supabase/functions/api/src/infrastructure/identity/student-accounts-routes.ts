import {
  CreateStudentAccounts,
  DisableStudentAccount,
  EnableStudentAccount,
  ListStudentAccounts,
  RenameStudentAccount,
  ResetStudentAccountPassword,
} from '../../application/identity/mod.ts';
import { type ApiApp, param, type RequestScope } from '../http/app.ts';
import { registerDomainErrors } from '../http/errors.ts';
import { JsonBody } from '../http/json-body.ts';
import {
  SqlClubStudents,
  SqlStudentAccountDirectory,
  SqlStudentAccountRepository,
} from '../persistence/student-accounts.ts';
import { LoggedClubWebAccessLog } from './access-log.ts';

/**
 * Sección Usuarios → Alumnos (administración y superadministración): /api/admin/student-accounts.
 * Las cuentas sirven para entrar en la web del club, nunca en el panel.
 */
export function registerStudentAccountRoutes(api: ApiApp): void {
  const { deps } = api;
  registerDomainErrors({
    StudentAccountNotFound: [404, 'not_found'],
    StudentAccountAlreadyExists: [409, 'student_account_exists'],
    StudentNotEligible: [409, 'student_not_eligible'],
    UsernameAlreadyTaken: [409, 'username_taken'],
  });
  const route = (method: 'GET' | 'POST' | 'PUT', path: string) =>
    ({ method, path, access: 'admin' }) as const;
  const accounts = (scope: RequestScope) => new SqlStudentAccountRepository(scope.tx);
  const log = (scope: RequestScope) => new LoggedClubWebAccessLog(scope.log);
  const create = (scope: RequestScope) =>
    new CreateStudentAccounts(
      accounts(scope),
      new SqlClubStudents(scope.tx),
      deps.hasher,
      deps.temporaryPasswords,
      log(scope),
      deps.clock,
    );

  api.defineRoute(route('GET', '/api/admin/student-accounts'), async (c, scope) => {
    const list = new ListStudentAccounts(new SqlStudentAccountDirectory(scope.tx), deps.clock);
    return c.json({ items: await list.execute() });
  });

  // Las contraseñas temporales solo se muestran en esta respuesta: hay que entregarlas en persona.
  api.defineRoute(route('POST', '/api/admin/student-accounts'), async (c, scope) => {
    const body = await JsonBody.from(c.req.raw);
    const created = await create(scope).forStudent(body.requiredString('studentId'));
    return c.json({ items: [created] }, 201);
  });

  api.defineRoute(route('POST', '/api/admin/student-accounts/pending'), async (c, scope) => {
    return c.json({ items: await create(scope).forAllPending() }, 201);
  });

  api.defineRoute(route('PUT', '/api/admin/student-accounts/:id/username'), async (c, scope) => {
    const body = await JsonBody.from(c.req.raw);
    const username = await new RenameStudentAccount(accounts(scope), log(scope)).execute(
      param(c, 'id'),
      body.requiredString('username'),
    );
    return c.json({ username });
  });

  api.defineRoute(
    route('POST', '/api/admin/student-accounts/:id/password-reset'),
    async (c, scope) => {
      const temporaryPassword = await new ResetStudentAccountPassword(
        accounts(scope),
        deps.hasher,
        deps.temporaryPasswords,
        log(scope),
        deps.clock,
      ).execute(param(c, 'id'));
      return c.json({ temporaryPassword });
    },
  );

  api.defineRoute(route('POST', '/api/admin/student-accounts/:id/disable'), async (c, scope) => {
    await new DisableStudentAccount(accounts(scope), log(scope)).execute(param(c, 'id'));
    return c.body(null, 204);
  });

  api.defineRoute(route('POST', '/api/admin/student-accounts/:id/enable'), async (c, scope) => {
    await new EnableStudentAccount(accounts(scope), log(scope)).execute(param(c, 'id'));
    return c.body(null, 204);
  });
}
