import {
  type AccountStatus,
  PasswordHash,
  StudentAccount,
  StudentAccountId,
  StudentLink,
  Username,
} from '../../domain/identity/mod.ts';
import type {
  ClubMember,
  ClubStudents,
  StudentAccountActivity,
  StudentAccountDirectory,
  StudentAccountListItem,
  StudentAccountRepository,
} from '../../application/identity/mod.ts';
import { Row, type Sql } from './sql.ts';

function toAccount(row: Row): StudentAccount {
  return StudentAccount.restore({
    id: StudentAccountId.fromString(row.string('id')),
    student: StudentLink.fromString(row.string('student_id')),
    username: Username.fromString(row.string('username')),
    passwordHash: new PasswordHash(row.string('password_hash')),
    status: row.string('status') as AccountStatus,
    mustChangePassword: row.bool('must_change_password'),
    createdAt: row.date('created_at'),
    passwordChangedAt: row.date('password_changed_at'),
  });
}

/** Tabla `identity_student_account`. */
export class SqlStudentAccountRepository implements StudentAccountRepository {
  constructor(private readonly sql: Sql) {}

  async find(id: StudentAccountId): Promise<StudentAccount | null> {
    const rows = await this.sql`SELECT * FROM identity_student_account WHERE id = ${id.value}`;
    return rows[0] ? toAccount(new Row(rows[0])) : null;
  }

  async findByStudent(student: StudentLink): Promise<StudentAccount | null> {
    const rows = await this
      .sql`SELECT * FROM identity_student_account WHERE student_id = ${student.value}`;
    return rows[0] ? toAccount(new Row(rows[0])) : null;
  }

  async findByUsername(username: Username): Promise<StudentAccount | null> {
    const rows = await this
      .sql`SELECT * FROM identity_student_account WHERE username = ${username.value}`;
    return rows[0] ? toAccount(new Row(rows[0])) : null;
  }

  async save(account: StudentAccount): Promise<void> {
    const record = {
      id: account.id.value,
      student_id: account.student.value,
      username: account.username().value,
      password_hash: account.passwordHash().value,
      status: account.status(),
      must_change_password: account.mustChangePassword(),
      created_at: account.createdAt,
      password_changed_at: account.passwordChangedAt(),
    };
    await this.sql`
      INSERT INTO identity_student_account ${this.sql(record)}
      ON CONFLICT (id) DO UPDATE SET ${
      this.sql(
        record,
        'username',
        'password_hash',
        'status',
        'must_change_password',
        'password_changed_at',
      )
    }`;
  }
}

/**
 * De alta en ese momento: socio de pleno derecho (no provisional, con número) y sin una baja ya efectiva.
 * El día se toma en Madrid, como el resto de fechas del club.
 */
const activeOn = (sql: Sql, at: Date) =>
  sql`NOT s.provisional AND s.member_number IS NOT NULL
    AND (s.withdrawn_on IS NULL
         OR s.withdrawn_on > (${at}::timestamptz AT TIME ZONE 'Europe/Madrid')::date)`;

function toMember(row: Row): ClubMember {
  return {
    student: StudentLink.fromString(row.string('id')),
    fullName: row.string('full_name'),
    memberNumber: row.int('member_number'),
  };
}

/** Fichas de `students_student` vistas desde las cuentas de la web del club. */
export class SqlClubStudents implements ClubStudents {
  constructor(private readonly sql: Sql) {}

  async activeMember(student: StudentLink, at: Date): Promise<ClubMember | null> {
    const rows = await this.sql`SELECT s.id, s.full_name, s.member_number FROM students_student s
      WHERE s.id = ${student.value} AND ${activeOn(this.sql, at)}`;
    return rows[0] ? toMember(new Row(rows[0])) : null;
  }

  async activeWithoutAccount(at: Date): Promise<ClubMember[]> {
    const rows = await this.sql`SELECT s.id, s.full_name, s.member_number FROM students_student s
      WHERE ${activeOn(this.sql, at)}
        AND NOT EXISTS (SELECT 1 FROM identity_student_account a WHERE a.student_id = s.id)
      ORDER BY s.member_number`;
    return Row.all(rows).map(toMember);
  }
}

/** Tabla `identity_student_account_login`: sin historial. */
export class SqlStudentAccountActivity implements StudentAccountActivity {
  constructor(private readonly sql: Sql) {}

  async recordLogin(account: StudentAccountId, at: Date): Promise<void> {
    await this.sql`INSERT INTO identity_student_account_login (account_id, last_login_at)
      VALUES (${account.value}, ${at})
      ON CONFLICT (account_id) DO UPDATE SET last_login_at = EXCLUDED.last_login_at`;
  }
}

/** Alumnos de alta, con o sin cuenta, y los de baja que conservan la suya. */
export class SqlStudentAccountDirectory implements StudentAccountDirectory {
  constructor(private readonly sql: Sql) {}

  async list(at: Date): Promise<StudentAccountListItem[]> {
    const rows = await this.sql`
      SELECT s.id AS student_id, s.full_name, s.member_number,
             (${activeOn(this.sql, at)}) AS student_active,
             a.id AS account_id, a.username, a.status, a.must_change_password, l.last_login_at
        FROM students_student s
        LEFT JOIN identity_student_account a ON a.student_id = s.id
        LEFT JOIN identity_student_account_login l ON l.account_id = a.id
       WHERE NOT s.provisional AND s.member_number IS NOT NULL
         AND (a.id IS NOT NULL OR ${activeOn(this.sql, at)})
       ORDER BY s.full_name, s.member_number`;
    return Row.all(rows).map((r) => ({
      studentId: r.string('student_id'),
      fullName: r.string('full_name'),
      memberNumber: r.int('member_number'),
      studentActive: r.bool('student_active'),
      account: r.nullableString('account_id') === null ? null : {
        id: r.string('account_id'),
        username: r.string('username'),
        status: r.string('status') === 'disabled' ? 'disabled' : 'active',
        mustChangePassword: r.bool('must_change_password'),
        lastLoginAt: r.nullableDate('last_login_at')?.toISOString() ?? null,
      },
    }));
  }
}
