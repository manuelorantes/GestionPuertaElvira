import type { EmailAddress } from '../../domain/common/mod.ts';
import type {
  PasswordHash,
  PlainPassword,
  Session,
  SessionId,
  SessionTokenHash,
  StudentAccount,
  StudentAccountId,
  StudentLink,
  TeacherLink,
  User,
  UserId,
  Username,
} from '../../domain/identity/mod.ts';

export interface UserRepository {
  find(id: UserId): Promise<User | null>;
  findByEmail(email: EmailAddress): Promise<User | null>;
  save(user: User): Promise<void>;
}

/** Fichas de profesores a las que se puede vincular una cuenta de profesorado. */
export interface TeacherAccounts {
  exists(teacher: TeacherLink): Promise<boolean>;
  /** Cuenta ya vinculada a ese profesor, o null. */
  linkedUser(teacher: TeacherLink): Promise<UserId | null>;
}

export interface SessionRepository {
  findByTokenHash(tokenHash: SessionTokenHash): Promise<Session | null>;
  save(session: Session): Promise<void>;
  remove(id: SessionId): Promise<void>;
  removeAllForUser(userId: UserId, except?: SessionId): Promise<void>;
}

export interface PasswordHasher {
  hash(password: PlainPassword): Promise<PasswordHash>;
  verify(hash: PasswordHash, password: PlainPassword): Promise<boolean>;
  needsRehash(hash: PasswordHash): boolean;
}

/** Token de sesión en claro: solo existe en memoria y en la cookie del navegador. */
export class SessionToken {
  constructor(readonly value: string) {}

  toString(): string {
    return '[oculto]';
  }

  toJSON(): string {
    return '[oculto]';
  }
}

export interface SessionTokenGenerator {
  generate(): SessionToken;
  hash(token: SessionToken): SessionTokenHash;
}

export interface TemporaryPasswordGenerator {
  /** Genera una contraseña que cumple la política y es fácil de dictar. */
  generate(): PlainPassword;
}

/** Con qué se intenta entrar: el email de una cuenta del personal o el usuario de un alumno. */
export interface LoginIdentifier {
  readonly value: string;
}

export interface LoginAttemptLimiter {
  /** @throws TooManyLoginAttempts */
  assertCanAttempt(identifier: LoginIdentifier, clientIp: string): Promise<void>;
  recordFailure(identifier: LoginIdentifier, clientIp: string): Promise<void>;
  reset(identifier: LoginIdentifier): Promise<void>;
}

export type SecurityOutcome = 'success' | 'failure';

/** Registro de eventos de seguridad. Nunca recibe emails ni contraseñas. */
export interface SecurityEventLog {
  record(event: string, outcome: SecurityOutcome, userId?: UserId | null): Promise<void>;
}

export interface StudentAccountRepository {
  find(id: StudentAccountId): Promise<StudentAccount | null>;
  findByStudent(student: StudentLink): Promise<StudentAccount | null>;
  findByUsername(username: Username): Promise<StudentAccount | null>;
  save(account: StudentAccount): Promise<void>;
}

/** Alumno de alta del club: no es socio provisional y no se ha dado de baja. */
export interface ClubMember {
  student: StudentLink;
  fullName: string;
  memberNumber: number;
}

/** Fichas de alumnos (contexto de alumnado) vistas desde las cuentas de la web del club. */
export interface ClubStudents {
  /** El alumno si está de alta en ese momento; null si es provisional, está de baja o no existe. */
  activeMember(student: StudentLink, at: Date): Promise<ClubMember | null>;
  /** Alumnos de alta en ese momento que todavía no tienen cuenta, por número de socio. */
  activeWithoutAccount(at: Date): Promise<ClubMember[]>;
}

/** Último acceso de cada cuenta de alumno (fuera del historial: entrar no es un cambio de datos). */
export interface StudentAccountActivity {
  recordLogin(account: StudentAccountId, at: Date): Promise<void>;
}

/**
 * Registro de lo que pasa con los accesos a la web del club. Solo va al log: nunca recibe usuarios, emails ni
 * contraseñas, solo el identificador del alumno o del profesor.
 */
export interface ClubWebAccessLog {
  record(event: string, outcome: SecurityOutcome, subject?: string | null): void;
}
