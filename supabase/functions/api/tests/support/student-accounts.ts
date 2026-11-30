import {
  PlainPassword,
  StudentAccount,
  StudentAccountId,
  StudentLink,
  TeacherLink,
  type User,
  type UserId,
  Username,
} from '../../src/domain/identity/mod.ts';
import type {
  ClubMember,
  ClubStudents,
  ClubWebAccessLog,
  ClubWebDeps,
  SecurityOutcome,
  StudentAccountActivity,
  StudentAccountRepository,
  TeacherAccounts,
} from '../../src/application/identity/mod.ts';
import { IdentityFixture } from './identity.ts';

export class InMemoryStudentAccountRepository implements StudentAccountRepository {
  private accounts = new Map<string, StudentAccount>();

  find(id: StudentAccountId): Promise<StudentAccount | null> {
    return Promise.resolve(this.accounts.get(id.value) ?? null);
  }

  findByStudent(student: StudentLink): Promise<StudentAccount | null> {
    return Promise.resolve(
      [...this.accounts.values()].find((a) => a.student.equals(student)) ?? null,
    );
  }

  findByUsername(username: Username): Promise<StudentAccount | null> {
    return Promise.resolve(
      [...this.accounts.values()].find((a) => a.username().equals(username)) ?? null,
    );
  }

  save(account: StudentAccount): Promise<void> {
    this.accounts.set(account.id.value, account);
    return Promise.resolve();
  }

  all(): StudentAccount[] {
    return [...this.accounts.values()];
  }
}

/** Alumnos del club: los de alta y los de baja, con su número de socio. */
export class FakeClubStudents implements ClubStudents {
  private members: (ClubMember & { active: boolean })[] = [];

  constructor(private readonly accounts: InMemoryStudentAccountRepository) {}

  add(fullName: string, memberNumber: number, active = true): StudentLink {
    const student = StudentLink.generate();
    this.members.push({ student, fullName, memberNumber, active });
    return student;
  }

  withdraw(student: StudentLink): void {
    const member = this.members.find((m) => m.student.equals(student));
    if (member) member.active = false;
  }

  activeMember(student: StudentLink): Promise<ClubMember | null> {
    const member = this.members.find((m) => m.student.equals(student) && m.active);
    return Promise.resolve(member ? toMember(member) : null);
  }

  async activeWithoutAccount(): Promise<ClubMember[]> {
    const pending: ClubMember[] = [];
    for (const member of [...this.members].sort((a, b) => a.memberNumber - b.memberNumber)) {
      if (member.active && (await this.accounts.findByStudent(member.student)) === null) {
        pending.push(toMember(member));
      }
    }
    return pending;
  }
}

const toMember = ({ student, fullName, memberNumber }: ClubMember): ClubMember => ({
  student,
  fullName,
  memberNumber,
});

export class InMemoryStudentAccountActivity implements StudentAccountActivity {
  logins: { account: string; at: Date }[] = [];

  recordLogin(account: StudentAccountId, at: Date): Promise<void> {
    this.logins.push({ account: account.value, at });
    return Promise.resolve();
  }
}

export class InMemoryClubWebAccessLog implements ClubWebAccessLog {
  events: { event: string; outcome: SecurityOutcome; subject: string | null }[] = [];

  record(event: string, outcome: SecurityOutcome, subject?: string | null): void {
    this.events.push({ event, outcome, subject: subject ?? null });
  }
}

export class InMemoryTeacherAccounts implements TeacherAccounts {
  constructor(private readonly users: () => Promise<User[]>) {}

  exists(): Promise<boolean> {
    return Promise.resolve(true);
  }

  async linkedUser(teacher: TeacherLink): Promise<UserId | null> {
    const linked = (await this.users()).find((u) => u.linkedTeacher()?.equals(teacher));
    return linked?.id ?? null;
  }
}

/** Dobles de Identity más los de las cuentas de alumnos. */
export class StudentAccountsFixture extends IdentityFixture {
  readonly accounts = new InMemoryStudentAccountRepository();
  readonly students = new FakeClubStudents(this.accounts);
  readonly activity = new InMemoryStudentAccountActivity();
  readonly accessLog = new InMemoryClubWebAccessLog();
  readonly teachers = new InMemoryTeacherAccounts(() => this.users.all());

  clubWeb(): ClubWebDeps {
    return {
      users: this.users,
      accounts: this.accounts,
      students: this.students,
      teachers: this.teachers,
      sessions: this.sessions,
      activity: this.activity,
      hasher: this.hasher,
      limiter: this.limiter,
      log: this.accessLog,
      clock: this.clock,
    };
  }

  /** Cuenta de alumno con la contraseña ya elegida (`hashed:<password>`). */
  async studentWithAccount(
    fullName: string,
    memberNumber: number,
    username: string,
    password = 'alfil-c4-d5',
  ): Promise<{ student: StudentLink; account: StudentAccount }> {
    const student = this.students.add(fullName, memberNumber);
    const account = StudentAccount.open(
      StudentAccountId.generate(),
      student,
      Username.fromString(username),
      await this.hasher.hash(PlainPassword.fromString(password)),
      this.clock.now(),
    );
    account.changePassword(account.passwordHash(), this.clock.now());
    await this.accounts.save(account);
    return { student, account };
  }

  async linkedTeacher(email = 'profe@club.es'): Promise<{ user: User; teacher: TeacherLink }> {
    const user = await this.existingUser({ email, role: 'teacher' });
    const teacher = TeacherLink.generate();
    user.linkTeacher(teacher, this.clock.now());
    await this.users.save(user);
    return { user, teacher };
  }
}
