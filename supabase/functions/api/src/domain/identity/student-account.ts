import { InvalidValue, Uuid } from '../common/mod.ts';
import { type AccountStatus, type PasswordHash, type PlainPassword, WeakPassword } from './mod.ts';

export class StudentAccountId extends Uuid {}

/** Alumno al que corresponde una cuenta de la web del club (la ficha vive en el contexto de alumnado). */
export class StudentLink extends Uuid {}

/**
 * Usuario con el que un alumno entra en la web del club: minúsculas, cifras y puntos entre palabras
 * («lucia.moreno»). Nunca lleva «@», así que no se confunde con el email de una cuenta del personal.
 */
export class Username {
  static readonly MIN_LENGTH = 3;
  static readonly MAX_LENGTH = 40;
  private static readonly PATTERN = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
  private static readonly FALLBACK = 'alumno';

  private constructor(readonly value: string) {}

  static fromString(raw: string): Username {
    const value = raw.trim().toLowerCase();
    if (value.length < Username.MIN_LENGTH || value.length > Username.MAX_LENGTH) {
      throw new InvalidValue(
        'username',
        `El usuario debe tener entre ${Username.MIN_LENGTH} y ${Username.MAX_LENGTH} caracteres.`,
      );
    }
    if (!Username.PATTERN.test(value)) {
      throw new InvalidValue(
        'username',
        'El usuario solo puede llevar letras sin tilde, números y puntos entre palabras.',
      );
    }
    return new Username(value);
  }

  /** «nombre.apellido»: la primera palabra del nombre completo y la siguiente, sin tildes ni símbolos. */
  static suggestedFor(fullName: string): Username {
    const words = fullName
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/[^a-z0-9]/g, ''))
      .filter((word) => word !== '');
    const base = words.slice(0, 2).join('.').slice(0, Username.MAX_LENGTH - 6);
    return new Username(base.length >= Username.MIN_LENGTH ? base : Username.FALLBACK);
  }

  /** El mismo usuario seguido del número de socio, para el segundo, tercero… que se llamen igual. */
  withMemberNumber(memberNumber: number): Username {
    return Username.fromString(`${this.value}${memberNumber}`);
  }

  equals(other: Username): boolean {
    return this.value === other.value;
  }
}

/** Contraseñas de los alumnos: al menos 8 caracteres (los hay muy pequeños) y distinta de su usuario. */
export class StudentPasswordPolicy {
  static readonly MIN_LENGTH = 8;

  assertAcceptable(password: PlainPassword, owner: Username): void {
    if (password.length() < StudentPasswordPolicy.MIN_LENGTH) {
      throw WeakPassword.tooShort(StudentPasswordPolicy.MIN_LENGTH);
    }
    if (password.reveal().trim().toLowerCase() === owner.value) {
      throw WeakPassword.sameAsUsername();
    }
  }
}

/**
 * Cuenta con la que un alumno entra en la web del club. Separada de las cuentas del personal (`User`):
 * nunca da acceso al panel de gestión (ver specs/decisions/cuentas-de-alumnos-separadas-del-personal.md).
 */
export class StudentAccount {
  private constructor(
    readonly id: StudentAccountId,
    readonly student: StudentLink,
    private name: Username,
    private hash: PasswordHash,
    private currentStatus: AccountStatus,
    private passwordChangePending: boolean,
    readonly createdAt: Date,
    private passwordChanged: Date,
  ) {}

  /** Toda cuenta nace con una contraseña temporal que el alumno cambia al entrar. */
  static open(
    id: StudentAccountId,
    student: StudentLink,
    username: Username,
    temporaryPassword: PasswordHash,
    now: Date,
  ): StudentAccount {
    return new StudentAccount(id, student, username, temporaryPassword, 'active', true, now, now);
  }

  static restore(fields: {
    id: StudentAccountId;
    student: StudentLink;
    username: Username;
    passwordHash: PasswordHash;
    status: AccountStatus;
    mustChangePassword: boolean;
    createdAt: Date;
    passwordChangedAt: Date;
  }): StudentAccount {
    return new StudentAccount(
      fields.id,
      fields.student,
      fields.username,
      fields.passwordHash,
      fields.status,
      fields.mustChangePassword,
      fields.createdAt,
      fields.passwordChangedAt,
    );
  }

  rename(username: Username): void {
    this.name = username;
  }

  changePassword(newPassword: PasswordHash, now: Date): void {
    this.hash = newPassword;
    this.passwordChangePending = false;
    this.passwordChanged = now;
  }

  resetPassword(temporaryPassword: PasswordHash, now: Date): void {
    this.hash = temporaryPassword;
    this.passwordChangePending = true;
    this.passwordChanged = now;
  }

  disable(): void {
    this.currentStatus = 'disabled';
  }

  enable(): void {
    this.currentStatus = 'active';
  }

  canAuthenticate(): boolean {
    return this.currentStatus === 'active';
  }

  username(): Username {
    return this.name;
  }

  passwordHash(): PasswordHash {
    return this.hash;
  }

  status(): AccountStatus {
    return this.currentStatus;
  }

  mustChangePassword(): boolean {
    return this.passwordChangePending;
  }

  passwordChangedAt(): Date {
    return this.passwordChanged;
  }
}
