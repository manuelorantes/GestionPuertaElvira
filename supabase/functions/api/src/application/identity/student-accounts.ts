import type { Clock } from '../../domain/common/mod.ts';
import {
  StudentAccount,
  StudentAccountId,
  StudentLink,
  Username,
} from '../../domain/identity/mod.ts';
import {
  StudentAccountAlreadyExists,
  StudentAccountNotFound,
  StudentNotEligible,
  UsernameAlreadyTaken,
} from './errors.ts';
import type {
  ClubMember,
  ClubStudents,
  ClubWebAccessLog,
  PasswordHasher,
  StudentAccountRepository,
  TemporaryPasswordGenerator,
} from './ports.ts';

/** Cuenta recién creada: la contraseña temporal solo se muestra esta vez. */
export interface CreatedStudentAccount {
  accountId: string;
  studentId: string;
  fullName: string;
  memberNumber: number;
  username: string;
  temporaryPassword: string;
}

/** Cada alumno de alta en la sección Usuarios → Alumnos, tenga o no cuenta (nunca con la contraseña). */
export interface StudentAccountListItem {
  studentId: string;
  fullName: string;
  memberNumber: number;
  /** false si el alumno se ha dado de baja (su cuenta, si la tiene, deja de funcionar). */
  studentActive: boolean;
  account: {
    id: string;
    username: string;
    status: 'active' | 'disabled';
    mustChangePassword: boolean;
    lastLoginAt: string | null;
  } | null;
}

export interface StudentAccountDirectory {
  /** Alumnos de alta y los de baja que conservan cuenta, por nombre. */
  list(at: Date): Promise<StudentAccountListItem[]>;
}

export class ListStudentAccounts {
  constructor(
    private readonly directory: StudentAccountDirectory,
    private readonly clock: Clock,
  ) {}

  execute(): Promise<StudentAccountListItem[]> {
    return this.directory.list(this.clock.now());
  }
}

/**
 * Abre cuentas de alumnos con usuario «nombre.apellido» y, si ya está cogido, seguido del número de socio.
 * Al crearlas en bloque van por número de socio, así que el usuario sin número es para el socio más antiguo.
 */
export class CreateStudentAccounts {
  constructor(
    private readonly accounts: StudentAccountRepository,
    private readonly students: ClubStudents,
    private readonly hasher: PasswordHasher,
    private readonly temporaryPasswords: TemporaryPasswordGenerator,
    private readonly log: ClubWebAccessLog,
    private readonly clock: Clock,
  ) {}

  /** @throws StudentNotEligible @throws StudentAccountAlreadyExists @throws UsernameAlreadyTaken */
  async forStudent(studentId: string): Promise<CreatedStudentAccount> {
    const student = StudentLink.fromString(studentId);
    const member = await this.students.activeMember(student, this.clock.now());
    if (member === null) throw new StudentNotEligible();
    if ((await this.accounts.findByStudent(student)) !== null) {
      throw new StudentAccountAlreadyExists();
    }
    return await this.open(member);
  }

  /** Todos los alumnos de alta que aún no tienen cuenta. */
  async forAllPending(): Promise<CreatedStudentAccount[]> {
    const created: CreatedStudentAccount[] = [];
    for (const member of await this.students.activeWithoutAccount(this.clock.now())) {
      created.push(await this.open(member));
    }
    return created;
  }

  private async open(member: ClubMember): Promise<CreatedStudentAccount> {
    const username = await this.freeUsernameFor(member);
    const temporary = this.temporaryPasswords.generate();
    const account = StudentAccount.open(
      StudentAccountId.generate(),
      member.student,
      username,
      await this.hasher.hash(temporary),
      this.clock.now(),
    );
    await this.accounts.save(account);
    this.log.record('student_account_created', 'success', member.student.value);
    return {
      accountId: account.id.value,
      studentId: member.student.value,
      fullName: member.fullName,
      memberNumber: member.memberNumber,
      username: username.value,
      temporaryPassword: temporary.reveal(),
    };
  }

  private async freeUsernameFor(member: ClubMember): Promise<Username> {
    const suggested = Username.suggestedFor(member.fullName);
    const candidates = [suggested, suggested.withMemberNumber(member.memberNumber)];
    for (const candidate of candidates) {
      if ((await this.accounts.findByUsername(candidate)) === null) return candidate;
    }
    // Solo pasa si alguien eligió a mano justo ese usuario con número: hay que cambiar uno de los dos.
    throw new UsernameAlreadyTaken(candidates[1]?.value ?? suggested.value);
  }
}

async function lookUpAccount(
  accounts: StudentAccountRepository,
  id: string,
): Promise<StudentAccount> {
  const account = await accounts.find(StudentAccountId.fromString(id));
  if (account === null) throw new StudentAccountNotFound();
  return account;
}

/** Cambia el usuario de una cuenta, comprobando antes que no lo tenga ya otra. */
export class RenameStudentAccount {
  constructor(
    private readonly accounts: StudentAccountRepository,
    private readonly log: ClubWebAccessLog,
  ) {}

  /** @throws UsernameAlreadyTaken @throws InvalidValue */
  async execute(accountId: string, username: string): Promise<string> {
    const account = await lookUpAccount(this.accounts, accountId);
    const wanted = Username.fromString(username);
    const owner = await this.accounts.findByUsername(wanted);
    if (owner !== null && !owner.id.equals(account.id)) {
      throw new UsernameAlreadyTaken(wanted.value);
    }
    account.rename(wanted);
    await this.accounts.save(account);
    this.log.record('student_account_renamed', 'success', account.student.value);
    return wanted.value;
  }
}

/** Contraseña temporal nueva (que el alumno cambia al entrar); la sesión de la web se cierra sola. */
export class ResetStudentAccountPassword {
  constructor(
    private readonly accounts: StudentAccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly temporaryPasswords: TemporaryPasswordGenerator,
    private readonly log: ClubWebAccessLog,
    private readonly clock: Clock,
  ) {}

  async execute(accountId: string): Promise<string> {
    const account = await lookUpAccount(this.accounts, accountId);
    const temporary = this.temporaryPasswords.generate();
    account.resetPassword(await this.hasher.hash(temporary), this.clock.now());
    await this.accounts.save(account);
    this.log.record('student_password_reset', 'success', account.student.value);
    return temporary.reveal();
  }
}

export class DisableStudentAccount {
  constructor(
    private readonly accounts: StudentAccountRepository,
    private readonly log: ClubWebAccessLog,
  ) {}

  async execute(accountId: string): Promise<void> {
    const account = await lookUpAccount(this.accounts, accountId);
    account.disable();
    await this.accounts.save(account);
    this.log.record('student_account_disabled', 'success', account.student.value);
  }
}

export class EnableStudentAccount {
  constructor(
    private readonly accounts: StudentAccountRepository,
    private readonly log: ClubWebAccessLog,
  ) {}

  async execute(accountId: string): Promise<void> {
    const account = await lookUpAccount(this.accounts, accountId);
    account.enable();
    await this.accounts.save(account);
    this.log.record('student_account_enabled', 'success', account.student.value);
  }
}
