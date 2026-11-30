import { assert, assertEquals, assertMatch, assertNotEquals } from '@std/assert';

import { LocalDate } from '../../src/domain/common/mod.ts';
import {
  ApiClient,
  type ApiResponse,
  assertError,
  CLUB_WEB_SERVICE_KEY,
  createUser,
  db,
  PASSWORD,
  resetDatabase,
} from '../support/http.ts';
import { newTeacher } from '../support/classes-http.ts';

interface Created {
  accountId: string;
  studentId: string;
  fullName: string;
  memberNumber: number;
  username: string;
  temporaryPassword: string;
}

interface Listed {
  studentId: string;
  fullName: string;
  studentActive: boolean;
  account: {
    id: string;
    username: string;
    status: string;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
  } | null;
}

const items = <T>(response: ApiResponse) => (response.body as { items: T[] }).items;

async function admin(): Promise<ApiClient> {
  await resetDatabase();
  await createUser('junta@club.es');
  const client = new ApiClient();
  await client.logIn('junta@club.es');
  return client;
}

async function newStudent(client: ApiClient, fullName: string): Promise<string> {
  const response = await client.json('POST', '/api/admin/students', { fullName, groupIds: [] });
  assertEquals(response.status, 201, JSON.stringify(response.body));
  return (response.body as { id: string }).id;
}

/** La web del club: llama con su clave, sin cookie. */
function clubWeb(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  return new ApiClient().request(method, path, {
    headers: {
      Authorization: `Bearer ${CLUB_WEB_SERVICE_KEY}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

Deno.test('student accounts should be created for every active student, named name.surname or with the member number', async () => {
  const client = await admin();
  const first = await newStudent(client, 'Lucía Moreno Gil');
  await newStudent(client, 'Lucía Moreno Pérez');
  await newStudent(client, 'Pablo Ruiz');

  const listed = items<Listed>(await client.get('/api/admin/student-accounts'));
  assertEquals(listed.map((s) => s.account), [null, null, null]);

  const created = await client.json('POST', '/api/admin/student-accounts/pending');
  assertEquals(created.status, 201);
  const accounts = items<Created>(created);
  assertEquals(accounts.map((a) => a.username), ['lucia.moreno', 'lucia.moreno2', 'pablo.ruiz']);
  for (const account of accounts) assertMatch(account.temporaryPassword, /^\S{12,}$/);
  assertEquals(accounts[0]?.studentId, first);

  const after = items<Listed>(await client.get('/api/admin/student-accounts'));
  assertEquals(after.map((s) => s.account?.username), [
    'lucia.moreno',
    'lucia.moreno2',
    'pablo.ruiz',
  ]);
  assert(after.every((s) => s.account?.mustChangePassword && s.account.lastLoginAt === null));
  assertEquals(items(await client.json('POST', '/api/admin/student-accounts/pending')), []);
  assertError(
    await client.json('POST', '/api/admin/student-accounts', { studentId: first }),
    409,
    'student_account_exists',
  );
});

Deno.test('a student account should be renamed only to a free username, reset, disabled and enabled', async () => {
  const client = await admin();
  await newStudent(client, 'María José García');
  await newStudent(client, 'María García');
  const [maria, other] = items<Created>(
    await client.json('POST', '/api/admin/student-accounts/pending'),
  );
  assert(maria && other);

  assertError(
    await client.json('PUT', `/api/admin/student-accounts/${maria.accountId}/username`, {
      username: other.username,
    }),
    409,
    'username_taken',
  );
  assertError(
    await client.json('PUT', `/api/admin/student-accounts/${maria.accountId}/username`, {
      username: 'maría josé',
    }),
    422,
    'unprocessable',
  );
  const renamed = await client.json(
    'PUT',
    `/api/admin/student-accounts/${maria.accountId}/username`,
    {
      username: 'Maria.Jose.Garcia',
    },
  );
  assertEquals(renamed.body, { username: 'maria.jose.garcia' });

  const reset = await client.json(
    'POST',
    `/api/admin/student-accounts/${maria.accountId}/password-reset`,
  );
  assertNotEquals(
    (reset.body as { temporaryPassword: string }).temporaryPassword,
    maria.temporaryPassword,
  );
  assertEquals(
    (await client.json('POST', `/api/admin/student-accounts/${maria.accountId}/disable`)).status,
    204,
  );
  const disabled = items<Listed>(await client.get('/api/admin/student-accounts'))
    .find((s) => s.account?.id === maria.accountId);
  assertEquals(disabled?.account?.status, 'disabled');
  assertEquals(
    (await client.json('POST', `/api/admin/student-accounts/${maria.accountId}/enable`)).status,
    204,
  );
  assertError(
    await client.json(
      'POST',
      '/api/admin/student-accounts/01900000-0000-7000-8000-000000000000/disable',
    ),
    404,
    'not_found',
  );
});

Deno.test('student accounts should be managed by administration and superadministration, not by teachers', async () => {
  await admin();
  await createUser('super@club.es', 'superadministrator');
  await createUser('profe@club.es', 'teacher');
  const superadmin = new ApiClient();
  await superadmin.logIn('super@club.es');
  assertEquals((await superadmin.get('/api/admin/student-accounts')).status, 200);
  const teacher = new ApiClient();
  await teacher.logIn('profe@club.es');
  assertError(await teacher.get('/api/admin/student-accounts'), 403, 'forbidden');
});

Deno.test('the club website should log a student in with the service key and never with a panel session', async () => {
  const client = await admin();
  const studentId = await newStudent(client, 'Lucía Moreno Gil');
  const [created] = items<Created>(
    await client.json('POST', '/api/admin/student-accounts/pending'),
  );
  assert(created);

  const withoutKey = await new ApiClient().json('POST', '/api/club-web/login', {
    login: 'lucia.moreno',
    password: created.temporaryPassword,
  });
  assertError(withoutKey, 401, 'unauthorized');
  assertError(
    await client.json('POST', '/api/club-web/login', { login: 'lucia.moreno', password: 'x' }),
    401,
    'unauthorized',
  );
  const wrongKey = await new ApiClient().request('POST', '/api/club-web/login', {
    headers: { Authorization: 'Bearer otra-clave', 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: 'lucia.moreno', password: created.temporaryPassword }),
  });
  assertError(wrongKey, 401, 'unauthorized');

  const login = await clubWeb('/api/club-web/login', {
    login: 'lucia.moreno',
    password: created.temporaryPassword,
    clientIp: '203.0.113.7',
  });
  assertEquals(login.status, 200, JSON.stringify(login.body));
  const member = (login.body as { member: Record<string, unknown> }).member;
  assertEquals(member.kind, 'student');
  assertEquals(member.id, studentId);
  assertEquals(member.login, 'lucia.moreno');
  assertEquals(member.mustChangePassword, true);
  assertEquals(login.headers.get('set-cookie'), null, 'Gestión no abre sesión para la web');

  const listed = items<Listed>(await client.get('/api/admin/student-accounts'))[0];
  assert(listed?.account?.lastLoginAt !== null, 'se apunta el último acceso');

  assertError(
    await clubWeb('/api/club-web/login', { login: 'lucia.moreno', password: 'mala-clave' }),
    401,
    'invalid_credentials',
  );
});

Deno.test('the club website should change a student password and stop when the student is withdrawn', async () => {
  const client = await admin();
  const studentId = await newStudent(client, 'Lucía Moreno Gil');
  const [created] = items<Created>(
    await client.json('POST', '/api/admin/student-accounts/pending'),
  );
  assert(created);

  const change = (currentPassword: string, newPassword: string) =>
    clubWeb(
      '/api/club-web/password',
      { login: 'lucia.moreno', currentPassword, newPassword },
      'PUT',
    );
  assertError(await change('no-es-esta', 'torre-h8'), 422, 'current_password_mismatch');
  assertError(await change(created.temporaryPassword, 'corta'), 422, 'weak_password');
  const changed = await change(created.temporaryPassword, 'torre-h8');
  assertEquals(changed.status, 200, JSON.stringify(changed.body));
  assertEquals(
    (changed.body as { member: { mustChangePassword: boolean } }).member.mustChangePassword,
    false,
  );
  assertEquals(
    (await clubWeb('/api/club-web/login', { login: 'lucia.moreno', password: 'torre-h8' })).status,
    200,
  );

  const status = await clubWeb(`/api/club-web/accounts/student/${studentId}`);
  assertEquals((status.body as { active: boolean }).active, true);

  const today = LocalDate.fromInstant(new Date()).toString();
  assertEquals(
    (await client.json('POST', `/api/admin/students/${studentId}/withdrawal`, { date: today }))
      .status,
    204,
  );
  assertEquals((await clubWeb(`/api/club-web/accounts/student/${studentId}`)).body, {
    active: false,
  });
  assertError(
    await clubWeb('/api/club-web/login', { login: 'lucia.moreno', password: 'torre-h8' }),
    401,
    'invalid_credentials',
  );
  const withdrawn = items<Listed>(await client.get('/api/admin/student-accounts'))[0];
  assertEquals(withdrawn?.studentActive, false, 'sigue en la lista, como de baja');
});

Deno.test('the club website should let a teacher in with their Gestión account, but not other staff', async () => {
  const client = await admin();
  const teacherId = await newTeacher(client);
  const teacher = await createUser('profe@club.es', 'teacher');
  await db()`UPDATE identity_user SET teacher_id = ${teacherId}, teacher_linked_at = now()
    WHERE id = ${teacher.id.value}`;

  const login = await clubWeb('/api/club-web/login', {
    login: 'profe@club.es',
    password: PASSWORD,
  });
  assertEquals(login.status, 200, JSON.stringify(login.body));
  assertEquals((login.body as { member: { kind: string; id: string } }).member, {
    ...(login.body as { member: Record<string, unknown> }).member,
    kind: 'teacher',
    id: teacherId,
  });
  assertEquals(
    ((await clubWeb(`/api/club-web/accounts/teacher/${teacherId}`)).body as { active: boolean })
      .active,
    true,
  );
  assertError(
    await clubWeb('/api/club-web/login', { login: 'junta@club.es', password: PASSWORD }),
    401,
    'invalid_credentials',
  );
});

Deno.test('student accounts should be recorded in the history with their own label', async () => {
  const client = await admin();
  await newStudent(client, 'Lucía Moreno Gil');
  await client.json('POST', '/api/admin/student-accounts/pending');
  const rows = await db()`SELECT label FROM audit_action WHERE label LIKE '%cuentas de alumnos%'`;
  assertEquals(rows.map((r) => r.label), ['Crear las cuentas de alumnos pendientes']);
});
