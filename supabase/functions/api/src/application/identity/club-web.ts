import { type Clock, EmailAddress, InvalidValue } from '../../domain/common/mod.ts';
import {
  type PasswordHash,
  PasswordPolicy,
  PlainPassword,
  type StudentAccount,
  StudentLink,
  StudentPasswordPolicy,
  TeacherLink,
  type User,
  Username,
} from '../../domain/identity/mod.ts';
import { CurrentPasswordMismatch, InvalidClubWebCredentials } from './errors.ts';
import type {
  ClubMember,
  ClubStudents,
  ClubWebAccessLog,
  LoginAttemptLimiter,
  PasswordHasher,
  SessionRepository,
  StudentAccountActivity,
  StudentAccountRepository,
  TeacherAccounts,
  UserRepository,
} from './ports.ts';

export type ClubWebMemberKind = 'student' | 'teacher';

/**
 * Quién entra en la web del club, tal y como se le devuelve a la web: un alumno (por el id de su ficha) o un profesor
 * (por el id de su ficha de profesor). Nunca lleva la contraseña ni datos de contacto.
 */
export interface ClubWebMember {
  kind: ClubWebMemberKind;
  id: string;
  fullName: string;
  /** Con qué entra: el usuario del alumno o el email de la cuenta del profesor. */
  login: string;
  mustChangePassword: boolean;
  /** Desde cuándo vale su contraseña: si cambia, la web cierra las sesiones que abrió antes. */
  passwordChangedAt: string;
}

type Credential =
  | { kind: 'student'; account: StudentAccount; member: ClubMember }
  | { kind: 'teacher'; user: User; teacher: TeacherLink };

function memberOf(credential: Credential): ClubWebMember {
  if (credential.kind === 'student') {
    const { account, member } = credential;
    return {
      kind: 'student',
      id: member.student.value,
      fullName: member.fullName,
      login: account.username().value,
      mustChangePassword: account.mustChangePassword(),
      passwordChangedAt: account.passwordChangedAt().toISOString(),
    };
  }
  const { user, teacher } = credential;
  return {
    kind: 'teacher',
    id: teacher.value,
    fullName: user.fullName.value,
    login: user.email.value,
    mustChangePassword: user.mustChangePassword(),
    passwordChangedAt: user.passwordChangedAt().toISOString(),
  };
}

/**
 * Comprueba un usuario (alumno) o un email (cuenta del personal vinculada a un profesor) y su contraseña, con el freno
 * de intentos repetidos. Verifica siempre un hash, aunque la cuenta no exista, para no revelarla por el tiempo.
 */
class ClubWebCredentials {
  private decoyHash: PasswordHash | null = null;

  constructor(
    private readonly users: UserRepository,
    private readonly accounts: StudentAccountRepository,
    private readonly students: ClubStudents,
    private readonly hasher: PasswordHasher,
    private readonly limiter: LoginAttemptLimiter,
    private readonly log: ClubWebAccessLog,
    private readonly clock: Clock,
  ) {}

  /** @throws InvalidClubWebCredentials @throws TooManyLoginAttempts */
  async authenticate(
    login: string,
    password: string,
    clientIp: string,
    event: string,
  ): Promise<Credential> {
    const identifier = parseLogin(login);
    let plain: PlainPassword;
    try {
      plain = PlainPassword.fromString(password);
    } catch (error) {
      if (!(error instanceof InvalidValue)) throw error;
      plain = PlainPassword.fromString('');
    }
    if (identifier === null) {
      await this.hasher.verify(await this.decoy(), plain);
      this.log.record(event, 'failure');
      throw new InvalidClubWebCredentials();
    }
    await this.limiter.assertCanAttempt(identifier, clientIp);
    const found = identifier instanceof Username
      ? await this.student(identifier)
      : await this.teacher(identifier);
    const matches = await this.hasher.verify(found?.hash ?? (await this.decoy()), plain);
    if (found === null || !matches || found.credential === null) {
      await this.limiter.recordFailure(identifier, clientIp);
      this.log.record(event, 'failure', found?.subject ?? null);
      throw new InvalidClubWebCredentials();
    }
    await this.limiter.reset(identifier);
    return found.credential;
  }

  private async student(username: Username) {
    const account = await this.accounts.findByUsername(username);
    if (account === null) return null;
    const member = account.canAuthenticate()
      ? await this.students.activeMember(account.student, this.clock.now())
      : null;
    return {
      hash: account.passwordHash(),
      subject: account.student.value,
      credential: member === null ? null : { kind: 'student' as const, account, member },
    };
  }

  private async teacher(email: EmailAddress) {
    const user = await this.users.findByEmail(email);
    if (user === null) return null;
    const teacher = user.linkedTeacher();
    return {
      hash: user.passwordHash(),
      subject: teacher?.value ?? null,
      credential: teacher === null || !user.canAuthenticate()
        ? null
        : { kind: 'teacher' as const, user, teacher },
    };
  }

  private async decoy(): Promise<PasswordHash> {
    this.decoyHash ??= await this.hasher.hash(PlainPassword.fromString(crypto.randomUUID()));
    return this.decoyHash;
  }
}

/** Con «@» es el email de una cuenta del personal; si no, el usuario de un alumno. null si no es ninguno. */
function parseLogin(login: string): Username | EmailAddress | null {
  try {
    return login.includes('@') ? EmailAddress.fromString(login) : Username.fromString(login);
  } catch (error) {
    if (error instanceof InvalidValue) return null;
    throw error;
  }
}

/** Dependencias comunes de los casos de uso de la web del club. */
export interface ClubWebDeps {
  users: UserRepository;
  accounts: StudentAccountRepository;
  students: ClubStudents;
  teachers: TeacherAccounts;
  sessions: SessionRepository;
  activity: StudentAccountActivity;
  hasher: PasswordHasher;
  limiter: LoginAttemptLimiter;
  log: ClubWebAccessLog;
  clock: Clock;
}

function credentials(deps: ClubWebDeps): ClubWebCredentials {
  return new ClubWebCredentials(
    deps.users,
    deps.accounts,
    deps.students,
    deps.hasher,
    deps.limiter,
    deps.log,
    deps.clock,
  );
}

/**
 * La web del club pregunta si un alumno (usuario) o un profesor (email de su cuenta) puede entrar. Gestión no abre
 * ninguna sesión: la sesión es de la web.
 */
export class ClubWebLogIn {
  constructor(private readonly deps: ClubWebDeps) {}

  /** @throws InvalidClubWebCredentials @throws TooManyLoginAttempts */
  async execute(login: string, password: string, clientIp: string): Promise<ClubWebMember> {
    const credential = await credentials(this.deps).authenticate(
      login,
      password,
      clientIp,
      'club_web_login',
    );
    if (credential.kind === 'student') {
      await this.deps.activity.recordLogin(credential.account.id, this.deps.clock.now());
    }
    const member = memberOf(credential);
    this.deps.log.record('club_web_login', 'success', member.id);
    return member;
  }
}

/**
 * Cambio de contraseña desde la web del club, con la actual. A un profesor le cambia la de su cuenta de Gestión
 * (es la misma) y le cierra las sesiones abiertas del panel.
 */
export class ClubWebChangePassword {
  constructor(private readonly deps: ClubWebDeps) {}

  /** @throws CurrentPasswordMismatch @throws WeakPassword @throws TooManyLoginAttempts */
  async execute(
    login: string,
    currentPassword: string,
    newPassword: string,
    clientIp: string,
  ): Promise<ClubWebMember> {
    let credential: Credential;
    try {
      credential = await credentials(this.deps).authenticate(
        login,
        currentPassword,
        clientIp,
        'club_web_password_change',
      );
    } catch (error) {
      if (error instanceof InvalidClubWebCredentials) throw new CurrentPasswordMismatch();
      throw error;
    }
    const fresh = PlainPassword.fromString(newPassword);
    const now = this.deps.clock.now();
    if (credential.kind === 'student') {
      new StudentPasswordPolicy().assertAcceptable(fresh, credential.account.username());
      credential.account.changePassword(await this.deps.hasher.hash(fresh), now);
      await this.deps.accounts.save(credential.account);
    } else {
      new PasswordPolicy().assertAcceptable(fresh, credential.user.email);
      credential.user.changePassword(await this.deps.hasher.hash(fresh), now);
      await this.deps.users.save(credential.user);
      await this.deps.sessions.removeAllForUser(credential.user.id);
    }
    const member = memberOf(credential);
    this.deps.log.record('club_web_password_change', 'success', member.id);
    return member;
  }
}

/**
 * Si un alumno o profesor que entró en la web del club puede seguir dentro: la web lo pregunta de vez en cuando y
 * cierra la sesión si la cuenta se desactivó, el alumno se dio de baja o la contraseña cambió después de entrar.
 */
export class ClubWebAccountStatus {
  constructor(private readonly deps: ClubWebDeps) {}

  /** El alumno o profesor si sigue pudiendo entrar; null si no. */
  async execute(kind: string, id: string): Promise<ClubWebMember | null> {
    if (kind === 'student') return await this.student(StudentLink.fromString(id));
    if (kind === 'teacher') return await this.teacher(TeacherLink.fromString(id));
    throw new InvalidValue('kind', 'El tipo de cuenta debe ser student o teacher.');
  }

  private async student(student: StudentLink): Promise<ClubWebMember | null> {
    const account = await this.deps.accounts.findByStudent(student);
    if (account === null || !account.canAuthenticate()) return null;
    const member = await this.deps.students.activeMember(student, this.deps.clock.now());
    return member === null ? null : memberOf({ kind: 'student', account, member });
  }

  private async teacher(teacher: TeacherLink): Promise<ClubWebMember | null> {
    const userId = await this.deps.teachers.linkedUser(teacher);
    const user = userId === null ? null : await this.deps.users.find(userId);
    if (user === null || !user.canAuthenticate()) return null;
    return memberOf({ kind: 'teacher', user, teacher });
  }
}
