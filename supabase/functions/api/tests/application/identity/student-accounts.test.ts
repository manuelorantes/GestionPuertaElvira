import { assert, assertEquals, assertFalse, assertRejects } from '@std/assert';

import { InvalidValue } from '../../../src/domain/common/mod.ts';
import {
  ClubWebAccountStatus,
  ClubWebChangePassword,
  ClubWebLogIn,
  CreateStudentAccounts,
  CurrentPasswordMismatch,
  DisableStudentAccount,
  EnableStudentAccount,
  InvalidClubWebCredentials,
  RenameStudentAccount,
  ResetStudentAccountPassword,
  StudentAccountAlreadyExists,
  StudentNotEligible,
  TooManyLoginAttempts,
  UsernameAlreadyTaken,
} from '../../../src/application/identity/mod.ts';
import { WeakPassword } from '../../../src/domain/identity/mod.ts';
import { FixedTemporaryPasswordGenerator, IdentityFixture } from '../../support/identity.ts';
import { StudentAccountsFixture } from '../../support/student-accounts.ts';

const IP = '10.0.0.1';
const TEMPORARY = FixedTemporaryPasswordGenerator.PASSWORD;

function create(fx: StudentAccountsFixture): CreateStudentAccounts {
  return new CreateStudentAccounts(
    fx.accounts,
    fx.students,
    fx.hasher,
    fx.temporaryPasswords,
    fx.accessLog,
    fx.clock,
  );
}

Deno.test('CreateStudentAccounts should open an account named name.surname with a temporary password', async () => {
  const fx = new StudentAccountsFixture();
  const lucia = fx.students.add('Lucía Moreno Gil', 7);

  const created = await create(fx).forStudent(lucia.value);

  assertEquals(created.username, 'lucia.moreno');
  assertEquals(created.temporaryPassword, TEMPORARY);
  assertEquals(created.memberNumber, 7);
  const [account] = fx.accounts.all();
  assert(account?.mustChangePassword());
  assertEquals(fx.accessLog.events, [
    { event: 'student_account_created', outcome: 'success', subject: lucia.value },
  ]);
});

Deno.test('CreateStudentAccounts should add the member number to the second student with the same name', async () => {
  const fx = new StudentAccountsFixture();
  fx.students.add('Lucía Moreno Gil', 14);
  fx.students.add('Lucía Moreno Pérez', 3);
  fx.students.add('Pablo Ruiz', 9);

  const created = await create(fx).forAllPending();

  assertEquals(created.map((c) => [c.memberNumber, c.username]), [
    [3, 'lucia.moreno'],
    [9, 'pablo.ruiz'],
    [14, 'lucia.moreno14'],
  ]);
  assertEquals(await create(fx).forAllPending(), [], 'ya no queda ninguno sin cuenta');
});

Deno.test('CreateStudentAccounts should refuse withdrawn students and students that already have one', async () => {
  const fx = new StudentAccountsFixture();
  const gone = fx.students.add('Ana Gil', 2, false);
  const lucia = fx.students.add('Lucía Moreno Gil', 7);
  await create(fx).forStudent(lucia.value);

  await assertRejects(() => create(fx).forStudent(gone.value), StudentNotEligible);
  await assertRejects(() => create(fx).forStudent(lucia.value), StudentAccountAlreadyExists);
});

Deno.test('RenameStudentAccount should change the username unless another account has it', async () => {
  const fx = new StudentAccountsFixture();
  const { account } = await fx.studentWithAccount('María José García', 1, 'maria.jose');
  await fx.studentWithAccount('María García', 2, 'maria.garcia');
  const rename = new RenameStudentAccount(fx.accounts, fx.accessLog);

  await assertRejects(
    () => rename.execute(account.id.value, 'Maria.Garcia'),
    UsernameAlreadyTaken,
    'Ya hay otra cuenta con el usuario «maria.garcia».',
  );
  await assertRejects(() => rename.execute(account.id.value, 'maría'), InvalidValue);
  assertEquals(await rename.execute(account.id.value, 'maria.jose.garcia'), 'maria.jose.garcia');
  assertEquals(await rename.execute(account.id.value, 'maria.jose.garcia'), 'maria.jose.garcia');
});

Deno.test('CreateStudentAccounts should skip a username that was chosen by hand for another student', async () => {
  const fx = new StudentAccountsFixture();
  await fx.studentWithAccount('Pablo Ruiz Gómez', 1, 'pablo.ruiz');
  const other = fx.students.add('Pablo Ruiz Sánchez', 5);

  assertEquals((await create(fx).forStudent(other.value)).username, 'pablo.ruiz5');
});

Deno.test('ResetStudentAccountPassword, Disable and Enable should manage an existing account', async () => {
  const fx = new StudentAccountsFixture();
  const { account } = await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');

  const temporary = await new ResetStudentAccountPassword(
    fx.accounts,
    fx.hasher,
    fx.temporaryPasswords,
    fx.accessLog,
    fx.clock,
  ).execute(account.id.value);
  assertEquals(temporary, TEMPORARY);
  assert(account.mustChangePassword());

  await new DisableStudentAccount(fx.accounts, fx.accessLog).execute(account.id.value);
  assertFalse(account.canAuthenticate());
  await new EnableStudentAccount(fx.accounts, fx.accessLog).execute(account.id.value);
  assert(account.canAuthenticate());
});

Deno.test('ClubWebLogIn should let a student in with the username and record the access', async () => {
  const fx = new StudentAccountsFixture();
  const { student, account } = await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');

  const member = await new ClubWebLogIn(fx.clubWeb()).execute(' Lucia.Moreno ', 'alfil-c4-d5', IP);

  assertEquals(member.kind, 'student');
  assertEquals(member.id, student.value);
  assertEquals(member.fullName, 'Lucía Moreno Gil');
  assertEquals(member.login, 'lucia.moreno');
  assertFalse(member.mustChangePassword);
  assertEquals(fx.activity.logins.map((l) => l.account), [account.id.value]);
  assertEquals(fx.accessLog.events.at(-1), {
    event: 'club_web_login',
    outcome: 'success',
    subject: student.value,
  });
});

Deno.test('ClubWebLogIn should let a teacher in with the email and password of their Gestión account', async () => {
  const fx = new StudentAccountsFixture();
  const { teacher } = await fx.linkedTeacher();

  const member = await new ClubWebLogIn(fx.clubWeb()).execute(
    'profe@club.es',
    IdentityFixture.PASSWORD,
    IP,
  );

  assertEquals(member.kind, 'teacher');
  assertEquals(member.id, teacher.value);
  assertEquals(member.login, 'profe@club.es');
});

Deno.test('ClubWebLogIn should reject staff accounts that are not linked to a teacher', async () => {
  const fx = new StudentAccountsFixture();
  await fx.existingUser();

  await assertRejects(
    () =>
      new ClubWebLogIn(fx.clubWeb()).execute(IdentityFixture.EMAIL, IdentityFixture.PASSWORD, IP),
    InvalidClubWebCredentials,
    'Usuario o contraseña incorrectos.',
  );
});

Deno.test('ClubWebLogIn should reject wrong passwords, disabled accounts and withdrawn students alike', async () => {
  const fx = new StudentAccountsFixture();
  const { student, account } = await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');
  const logIn = new ClubWebLogIn(fx.clubWeb());

  await assertRejects(
    () => logIn.execute('lucia.moreno', 'otra-cosa', IP),
    InvalidClubWebCredentials,
  );
  await assertRejects(
    () => logIn.execute('nadie.nadie', 'alfil-c4-d5', IP),
    InvalidClubWebCredentials,
  );
  await assertRejects(() => logIn.execute('no vale', 'alfil-c4-d5', IP), InvalidClubWebCredentials);

  account.disable();
  await assertRejects(
    () => logIn.execute('lucia.moreno', 'alfil-c4-d5', IP),
    InvalidClubWebCredentials,
  );
  account.enable();
  fx.students.withdraw(student);
  await assertRejects(
    () => logIn.execute('lucia.moreno', 'alfil-c4-d5', IP),
    InvalidClubWebCredentials,
  );
  assertEquals(fx.activity.logins, []);
});

Deno.test('ClubWebLogIn should stop after too many failed attempts with the same username', async () => {
  const fx = new StudentAccountsFixture();
  await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');
  const logIn = new ClubWebLogIn(fx.clubWeb());
  for (let i = 0; i < 5; i++) {
    await assertRejects(() => logIn.execute('lucia.moreno', 'mala', IP), InvalidClubWebCredentials);
  }
  await assertRejects(() => logIn.execute('lucia.moreno', 'alfil-c4-d5', IP), TooManyLoginAttempts);
});

Deno.test('ClubWebChangePassword should let a student choose a password of eight characters', async () => {
  const fx = new StudentAccountsFixture();
  const { account } = await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');
  account.resetPassword(account.passwordHash(), fx.clock.now());
  const change = new ClubWebChangePassword(fx.clubWeb());

  await assertRejects(
    () => change.execute('lucia.moreno', 'equivocada', 'torre-h8', IP),
    CurrentPasswordMismatch,
  );
  await assertRejects(
    () => change.execute('lucia.moreno', 'alfil-c4-d5', 'corta', IP),
    WeakPassword,
    'La contraseña debe tener al menos 8 caracteres.',
  );
  const member = await change.execute('lucia.moreno', 'alfil-c4-d5', 'torre-h8', IP);

  assertFalse(member.mustChangePassword);
  assertEquals(account.passwordHash().value, 'hashed:torre-h8');
});

Deno.test('ClubWebChangePassword should change the Gestión password of a teacher and close their panel sessions', async () => {
  const fx = new StudentAccountsFixture();
  const { user } = await fx.linkedTeacher();
  await fx.sessionFor(user, 'panel');
  const change = new ClubWebChangePassword(fx.clubWeb());

  await assertRejects(
    () => change.execute('profe@club.es', IdentityFixture.PASSWORD, 'corta-c4', IP),
    WeakPassword,
    'La contraseña debe tener al menos 12 caracteres.',
  );
  await change.execute('profe@club.es', IdentityFixture.PASSWORD, 'enroque-largo-o-o-o', IP);

  assertEquals(user.passwordHash().value, 'hashed:enroque-largo-o-o-o');
  assertEquals(fx.sessions.forUser(user.id), []);
});

Deno.test('ClubWebAccountStatus should tell whether a student or teacher can stay in the club website', async () => {
  const fx = new StudentAccountsFixture();
  const { student, account } = await fx.studentWithAccount('Lucía Moreno Gil', 7, 'lucia.moreno');
  const { user, teacher } = await fx.linkedTeacher();
  const status = new ClubWebAccountStatus(fx.clubWeb());

  assertEquals((await status.execute('student', student.value))?.login, 'lucia.moreno');
  assertEquals((await status.execute('teacher', teacher.value))?.login, 'profe@club.es');

  account.disable();
  user.disable();
  assertEquals(await status.execute('student', student.value), null);
  assertEquals(await status.execute('teacher', teacher.value), null);

  account.enable();
  fx.students.withdraw(student);
  assertEquals(await status.execute('student', student.value), null);
  await assertRejects(() => status.execute('family', student.value), InvalidValue);
});
