import { EmailAddress, FullName } from '../../domain/common/mod.ts';
import {
  type AccountStatus,
  PasswordHash,
  roleFromName,
  Session,
  SessionId,
  SessionTokenHash,
  TeacherLink,
  User,
  UserId,
} from '../../domain/identity/mod.ts';
import {
  type LoginAttemptLimiter,
  type LoginIdentifier,
  type SessionRepository,
  type TeacherAccounts,
  TooManyLoginAttempts,
  type UserDirectory,
  type UserListItem,
  type UserRepository,
} from '../../application/identity/mod.ts';
import { AuditLabels } from '../audit/mod.ts';
import { Row, type Sql } from './sql.ts';

function toUser(row: Row): User {
  return User.restore({
    id: UserId.fromString(row.string('id')),
    email: EmailAddress.fromString(row.string('email')),
    fullName: FullName.fromString(row.string('full_name')),
    role: roleFromName(row.string('role')),
    passwordHash: new PasswordHash(row.string('password_hash')),
    status: row.string('status') as AccountStatus,
    mustChangePassword: row.bool('must_change_password'),
    createdAt: row.date('created_at'),
    passwordChangedAt: row.date('password_changed_at'),
    teacher: row.nullableString('teacher_id') === null
      ? null
      : TeacherLink.fromString(row.string('teacher_id')),
    teacherLinkedAt: row.json('teacher_linked_at') === null ? null : row.date('teacher_linked_at'),
    otherEmails: row.stringList('other_emails').map((e) => EmailAddress.fromString(e)),
  });
}

/** La cuenta con sus emails adicionales (`other_emails`). */
const USER_COLUMNS =
  `u.*, COALESCE((SELECT json_agg(e.email ORDER BY e.email) FROM identity_user_email e
  WHERE e.user_id = u.id), '[]'::json) AS other_emails`;

export class SqlUserRepository implements UserRepository {
  constructor(private readonly sql: Sql) {}

  async find(id: UserId): Promise<User | null> {
    const rows = await this.sql`SELECT ${this.sql.unsafe(USER_COLUMNS)}
      FROM identity_user u WHERE u.id = ${id.value}`;
    return rows[0] ? toUser(new Row(rows[0])) : null;
  }

  /** Por su email principal o por uno de sus emails adicionales. */
  async findByEmail(email: EmailAddress): Promise<User | null> {
    const rows = await this.sql`SELECT ${this.sql.unsafe(USER_COLUMNS)} FROM identity_user u
      WHERE u.email = ${email.value}
         OR u.id = (SELECT e.user_id FROM identity_user_email e WHERE e.email = ${email.value})`;
    return rows[0] ? toUser(new Row(rows[0])) : null;
  }

  async save(user: User): Promise<void> {
    user.releaseEvents();
    const record = {
      id: user.id.value,
      email: user.email.value,
      full_name: user.fullName.value,
      role: user.role(),
      password_hash: user.passwordHash().value,
      status: user.status(),
      must_change_password: user.mustChangePassword(),
      created_at: user.createdAt,
      password_changed_at: user.passwordChangedAt(),
      teacher_id: user.linkedTeacher()?.value ?? null,
      teacher_linked_at: user.linkedSince(),
    };
    await this.sql`
      INSERT INTO identity_user ${this.sql(record)}
      ON CONFLICT (id) DO UPDATE SET ${
      this.sql(
        record,
        'email',
        'full_name',
        'role',
        'password_hash',
        'status',
        'must_change_password',
        'password_changed_at',
        'teacher_id',
        'teacher_linked_at',
      )
    }`;
    const others = user.otherEmails().map((e) => e.value);
    await this.sql`DELETE FROM identity_user_email
      WHERE user_id = ${record.id} AND NOT (email = ANY(${others}))`;
    for (const email of others) {
      await this
        .sql`INSERT INTO identity_user_email (email, user_id) VALUES (${email}, ${record.id})
        ON CONFLICT DO NOTHING`;
    }
  }
}

function toSession(row: Row): Session {
  return Session.restore(
    SessionId.fromString(row.string('id')),
    new SessionTokenHash(row.string('token_hash')),
    UserId.fromString(row.string('user_id')),
    row.date('started_at'),
    row.date('last_activity_at'),
    row.nullableString('impersonator_id') === null
      ? null
      : UserId.fromString(row.string('impersonator_id')),
  );
}

export class SqlSessionRepository implements SessionRepository {
  constructor(private readonly sql: Sql) {}

  async findByTokenHash(tokenHash: SessionTokenHash): Promise<Session | null> {
    const rows = await this
      .sql`SELECT * FROM identity_session WHERE token_hash = ${tokenHash.value}`;
    return rows[0] ? toSession(new Row(rows[0])) : null;
  }

  async save(session: Session): Promise<void> {
    const record = {
      id: session.id.value,
      token_hash: session.tokenHash.value,
      user_id: session.userId.value,
      started_at: session.startedAt,
      last_activity_at: session.lastActivityAt(),
      impersonator_id: session.impersonator?.value ?? null,
    };
    await this.sql`
      INSERT INTO identity_session ${this.sql(record)}
      ON CONFLICT (id) DO UPDATE SET last_activity_at = EXCLUDED.last_activity_at`;
  }

  async remove(id: SessionId): Promise<void> {
    await this.sql`DELETE FROM identity_session WHERE id = ${id.value}`;
  }

  async removeAllForUser(userId: UserId, except?: SessionId): Promise<void> {
    await this.sql`DELETE FROM identity_session WHERE user_id = ${userId.value}
      AND id <> ${except?.value ?? '00000000-0000-0000-0000-000000000000'}`;
  }
}

/**
 * Intentos de acceso fallidos por email o usuario (hash, nunca en claro) y por IP, en ventanas de 15 minutos:
 * 5 por email y 30 por IP (frena el «password spraying»). Tabla `identity_login_attempt`.
 */
export class SqlLoginAttemptLimiter implements LoginAttemptLimiter {
  static readonly WINDOW_SECONDS = 15 * 60;
  static readonly PER_EMAIL = 5;
  static readonly PER_IP = 30;

  constructor(
    private readonly sql: Sql,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async assertCanAttempt(identifier: LoginIdentifier, clientIp: string): Promise<void> {
    for (
      const [key, limit] of [
        [await identifierKey(identifier), SqlLoginAttemptLimiter.PER_EMAIL],
        [ipKey(clientIp), SqlLoginAttemptLimiter.PER_IP],
      ] as const
    ) {
      const rows = await this
        .sql`SELECT failures, window_started_at FROM identity_login_attempt WHERE key = ${key}`;
      const row = rows[0] ? new Row(rows[0]) : null;
      if (row === null) continue;
      const resetsAt = row.date('window_started_at').getTime() +
        SqlLoginAttemptLimiter.WINDOW_SECONDS * 1000;
      const remaining = Math.ceil((resetsAt - this.now().getTime()) / 1000);
      if (row.int('failures') >= limit && remaining > 0) throw new TooManyLoginAttempts(remaining);
    }
  }

  async recordFailure(identifier: LoginIdentifier, clientIp: string): Promise<void> {
    const now = this.now();
    const windowStart = new Date(now.getTime() - SqlLoginAttemptLimiter.WINDOW_SECONDS * 1000);
    for (const key of [await identifierKey(identifier), ipKey(clientIp)]) {
      await this.sql`
        INSERT INTO identity_login_attempt (key, failures, window_started_at) VALUES (${key}, 1, ${now})
        ON CONFLICT (key) DO UPDATE SET
          failures = CASE WHEN identity_login_attempt.window_started_at < ${windowStart} THEN 1 ELSE identity_login_attempt.failures + 1 END,
          window_started_at = CASE WHEN identity_login_attempt.window_started_at < ${windowStart} THEN ${now} ELSE identity_login_attempt.window_started_at END`;
    }
  }

  async reset(identifier: LoginIdentifier): Promise<void> {
    await this.sql`DELETE FROM identity_login_attempt WHERE key = ${await identifierKey(
      identifier,
    )}`;
  }

  /** Las pruebas repetidas no deben quedar bloqueadas por intentos de ejecuciones anteriores. */
  async clear(): Promise<void> {
    await this.sql`DELETE FROM identity_login_attempt`;
  }
}

/** Email o usuario de alumno (nunca coinciden: el usuario no lleva «@»), siempre como hash. */
async function identifierKey(identifier: LoginIdentifier): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identifier.value));
  return `email:${
    [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }`;
}

function ipKey(clientIp: string): string {
  return `ip:${clientIp}`.slice(0, 80);
}

/** Cuentas para la sección Usuarios, con su última conexión (último inicio de sesión o actividad de sesión). */
export class SqlUserDirectory implements UserDirectory {
  constructor(private readonly sql: Sql) {}

  async list(): Promise<UserListItem[]> {
    const rows = await this.sql`
      SELECT u.id, u.email, u.full_name, u.role, u.status, u.must_change_password, u.created_at, u.teacher_id,
             t.full_name AS teacher_name,
             COALESCE((SELECT json_agg(e.email ORDER BY e.email) FROM identity_user_email e
                        WHERE e.user_id = u.id), '[]'::json) AS other_emails,
             GREATEST(
               (SELECT max(s.last_activity_at) FROM identity_session s WHERE s.user_id = u.id),
               (SELECT max(a.occurred_at) FROM audit_action a
                 WHERE a.kind = 'security' AND a.user_id = u.id AND a.label = ${LOGIN_LABEL})
             ) AS last_seen_at
        FROM identity_user u LEFT JOIN teachers_teacher t ON t.id = u.teacher_id
       ORDER BY u.full_name, u.email`;
    return Row.all(rows).map((r) => ({
      id: r.string('id'),
      email: r.string('email'),
      fullName: r.string('full_name'),
      role: roleFromName(r.string('role')),
      status: r.string('status') === 'disabled' ? 'disabled' : 'active',
      mustChangePassword: r.bool('must_change_password'),
      createdAt: r.date('created_at').toISOString(),
      otherEmails: r.stringList('other_emails'),
      teacher: r.nullableString('teacher_id') === null
        ? null
        : { id: r.string('teacher_id'), name: r.string('teacher_name') },
      lastSeenAt: r.json('last_seen_at') === null ? null : r.date('last_seen_at').toISOString(),
    }));
  }

  async emailOf(id: string): Promise<string | null> {
    const rows = await this.sql`SELECT email FROM identity_user WHERE id::text = ${id}`;
    return rows[0] ? new Row(rows[0]).string('email') : null;
  }
}

const LOGIN_LABEL = AuditLabels.security('login', 'success');

/** Fichas de profesores y la cuenta vinculada a cada una (tablas `teachers_teacher` e `identity_user`). */
export class SqlTeacherAccounts implements TeacherAccounts {
  constructor(private readonly sql: Sql) {}

  async exists(teacher: TeacherLink): Promise<boolean> {
    const rows = await this.sql`SELECT 1 FROM teachers_teacher WHERE id = ${teacher.value}`;
    return rows.length > 0;
  }

  async linkedUser(teacher: TeacherLink): Promise<UserId | null> {
    const rows = await this.sql`SELECT id FROM identity_user WHERE teacher_id = ${teacher.value}`;
    return rows[0] ? UserId.fromString(new Row(rows[0]).string('id')) : null;
  }
}
