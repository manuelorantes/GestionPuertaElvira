import { assert, assertEquals, assertFalse, assertThrows } from '@std/assert';

import { InvalidValue } from '../../../src/domain/common/mod.ts';
import {
  PasswordHash,
  PlainPassword,
  StudentAccount,
  StudentAccountId,
  StudentLink,
  StudentPasswordPolicy,
  Username,
  WeakPassword,
} from '../../../src/domain/identity/mod.ts';

const NOW = new Date('2026-11-30T10:00:00+01:00');
const LATER = new Date('2026-12-01T10:00:00+01:00');

Deno.test('Username should be suggested as name.surname, lower case and without accents', () => {
  assertEquals(Username.suggestedFor('Lucía Moreno Gil').value, 'lucia.moreno');
  assertEquals(Username.suggestedFor('  ÁLVARO   Núñez  ').value, 'alvaro.nunez');
  assertEquals(Username.suggestedFor("Íñigo O'Neill-Pérez").value, 'inigo.oneillperez');
  assertEquals(Username.suggestedFor('Zoe').value, 'zoe');
});

Deno.test('Username should add the member number when the suggestion is already taken', () => {
  assertEquals(
    Username.suggestedFor('Lucía Moreno Gil').withMemberNumber(14).value,
    'lucia.moreno14',
  );
});

Deno.test('Username should accept edited names and reject the ones that cannot be typed safely', () => {
  assertEquals(Username.fromString('  Maria.Jose.Garcia ').value, 'maria.jose.garcia');
  assertEquals(Username.fromString('lucia.moreno2').value, 'lucia.moreno2');
  for (
    const invalid of ['ab', 'lucía.moreno', 'lucia..moreno', '.lucia', 'lucia.', 'lu cia', 'a@b.es']
  ) {
    assertThrows(() => Username.fromString(invalid), InvalidValue);
  }
  assertThrows(() => Username.fromString('a'.repeat(41)), InvalidValue);
});

Deno.test('Username suggestion should fall back to "alumno" when the name has no usable letters', () => {
  assertEquals(Username.suggestedFor('---').value, 'alumno');
});

Deno.test('StudentPasswordPolicy should require eight characters and differ from the username', () => {
  const owner = Username.fromString('lucia.moreno');
  new StudentPasswordPolicy().assertAcceptable(PlainPassword.fromString('alfil-c4'), owner);
  assertThrows(
    () => new StudentPasswordPolicy().assertAcceptable(PlainPassword.fromString('alfil'), owner),
    WeakPassword,
    'La contraseña debe tener al menos 8 caracteres.',
  );
  assertThrows(
    () =>
      new StudentPasswordPolicy().assertAcceptable(PlainPassword.fromString('Lucia.Moreno'), owner),
    WeakPassword,
    'La contraseña no puede ser igual que tu usuario.',
  );
});

function newAccount(): StudentAccount {
  return StudentAccount.open(
    StudentAccountId.generate(),
    StudentLink.generate(),
    Username.fromString('lucia.moreno'),
    new PasswordHash('temporal'),
    NOW,
  );
}

Deno.test('StudentAccount should be born active with a temporary password', () => {
  const account = newAccount();
  assert(account.canAuthenticate());
  assert(account.mustChangePassword());
  assertEquals(account.passwordChangedAt(), NOW);
});

Deno.test('StudentAccount should keep the chosen password and ask for a new one after a reset', () => {
  const account = newAccount();
  account.changePassword(new PasswordHash('elegida'), LATER);
  assertFalse(account.mustChangePassword());
  assertEquals(account.passwordHash().value, 'elegida');
  assertEquals(account.passwordChangedAt(), LATER);

  account.resetPassword(new PasswordHash('otra-temporal'), LATER);
  assert(account.mustChangePassword());
});

Deno.test('StudentAccount should stop authenticating while disabled', () => {
  const account = newAccount();
  account.disable();
  assertFalse(account.canAuthenticate());
  assertEquals(account.status(), 'disabled');
  account.enable();
  assert(account.canAuthenticate());
});

Deno.test('StudentAccount should change its username', () => {
  const account = newAccount();
  account.rename(Username.fromString('lucia.gil'));
  assertEquals(account.username().value, 'lucia.gil');
});
