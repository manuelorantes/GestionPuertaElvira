import { KeyRound, Pencil, Power, Search, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';

import { apiErrorMessage } from '@/features/auth/apiErrorMessage';
import {
  createPendingStudentAccounts,
  createStudentAccount,
  type CreatedStudentAccount,
  resetStudentPassword,
  setStudentAccountEnabled,
  type StudentAccountRow,
  useStudentAccountMutation,
  useStudentAccounts,
} from '@/features/users/studentAccounts';
import { madridDateTime } from '@/shared/dateTime';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ToggleButton } from '@/shared/ui/ToggleButton';
import { useToast } from '@/shared/ui/Toast';

import { CreatedStudentAccountsDialog } from './CreatedStudentAccountsDialog';
import { TemporaryPasswordDialog } from './TemporaryPasswordDialog';
import { UsernameDialog } from './UsernameDialog';

type Filter = 'all' | 'without' | 'active' | 'blocked';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'without', label: 'Sin cuenta' },
  { id: 'active', label: 'Con cuenta' },
  { id: 'blocked', label: 'Desactivadas o de baja' },
];

/** Puede entrar en la web del club: tiene cuenta activa y sigue de alta. */
const canEnter = (row: StudentAccountRow) => row.studentActive && row.account?.status === 'active';

function matches(row: StudentAccountRow, filter: Filter): boolean {
  switch (filter) {
    case 'without':
      return row.account === null;
    case 'active':
      return canEnter(row);
    case 'blocked':
      return row.account !== null && !canEnter(row);
    default:
      return true;
  }
}

const normalised = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function searched(row: StudentAccountRow, query: string): boolean {
  const q = normalised(query.trim());
  if (q === '') return true;
  return (
    normalised(row.fullName).includes(q) ||
    (row.account?.username.includes(q) ?? false) ||
    String(row.memberNumber) === q
  );
}

const ROW_ACTION =
  'inline-flex size-9 cursor-pointer items-center justify-center rounded-sm border border-line-strong hover:bg-surface-muted';

type Account = NonNullable<StudentAccountRow['account']>;
type Pending =
  | { type: 'pending'; count: number }
  | { type: 'reset'; row: StudentAccountRow; account: Account }
  | { type: 'toggle'; row: StudentAccountRow; account: Account }
  | null;

function dialogFor(pending: NonNullable<Pending>): {
  title: string;
  message: string;
  confirm: string;
} {
  if (pending.type === 'pending') {
    return {
      title: 'Crear cuentas pendientes',
      message: `Se creará una cuenta para ${pending.count === 1 ? 'el alumno' : `los ${pending.count} alumnos`} de alta sin cuenta, con usuario «nombre.apellido» (si se repite, seguido del número de socio) y una contraseña temporal que solo verás ahora.`,
      confirm: 'Crear',
    };
  }
  const name = pending.row.fullName;
  if (pending.type === 'reset') {
    return {
      title: 'Restablecer contraseña',
      message: `${name} recibirá una contraseña temporal que tendrá que cambiar al entrar en la web del club. Su sesión en la web se cerrará.`,
      confirm: 'Restablecer',
    };
  }
  return pending.account.status === 'active'
    ? {
        title: 'Desactivar cuenta',
        message: `${name} no podrá entrar en la web del club hasta que la reactives.`,
        confirm: 'Desactivar',
      }
    : {
        title: 'Reactivar cuenta',
        message: `${name} podrá volver a entrar en la web del club con su contraseña.`,
        confirm: 'Reactivar',
      };
}

/**
 * Usuarios → Alumnos (administración y superadministración): cuentas con las que los alumnos entran en la web del
 * club. Nunca dan acceso a Gestión.
 */
export function StudentAccountsTab() {
  const accounts = useStudentAccounts();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [created, setCreated] = useState<CreatedStudentAccount[] | null>(null);
  const [renaming, setRenaming] = useState<{ row: StudentAccountRow; account: Account } | null>(
    null,
  );
  const [temporary, setTemporary] = useState<{
    user: string;
    username: string;
    password: string;
  } | null>(null);
  const createPending = useStudentAccountMutation(createPendingStudentAccounts);
  const createOne = useStudentAccountMutation(createStudentAccount);
  const reset = useStudentAccountMutation(resetStudentPassword);
  const toggle = useStudentAccountMutation((account: Account) =>
    setStudentAccountEnabled(account.id, account.status === 'disabled'),
  );

  const all = accounts.data ?? [];
  const shown = all.filter((row) => matches(row, filter) && searched(row, query));
  const withoutAccount = all.filter((row) => row.studentActive && row.account === null).length;
  const withAccess = all.filter(canEnter).length;
  const mutations = [createPending, reset, toggle];
  const failed = mutations.find((m) => m.isError);

  function confirm() {
    if (pending?.type === 'pending') {
      void createPending.mutateAsync().then(
        (items) => {
          setPending(null);
          setCreated(items);
        },
        () => undefined,
      );
    } else if (pending?.type === 'reset') {
      const { row, account } = pending;
      void reset.mutateAsync(account.id).then(
        (password) => {
          setPending(null);
          setTemporary({ user: row.fullName, username: account.username, password });
        },
        () => undefined,
      );
    } else if (pending?.type === 'toggle') {
      const { account } = pending;
      void toggle.mutateAsync(account).then(
        () => {
          setPending(null);
          toast(account.status === 'active' ? 'Cuenta desactivada' : 'Cuenta reactivada');
        },
        () => undefined,
      );
    }
  }

  function closePending() {
    for (const mutation of mutations) mutation.reset();
    setPending(null);
  }

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4">
          <p className="text-sm text-ink-muted">
            Con estas cuentas los alumnos entran en la web del club (nunca en Gestión). {withAccess}{' '}
            {withAccess === 1 ? 'alumno puede entrar' : 'alumnos pueden entrar'} · {withoutAccount}{' '}
            sin cuenta.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Cuentas" className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <ToggleButton
                  key={f.id}
                  tone="ink"
                  pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className="h-9 rounded-full font-medium"
                >
                  {f.label}
                </ToggleButton>
              ))}
            </div>
            <Button
              disabled={withoutAccount === 0}
              onClick={() => setPending({ type: 'pending', count: withoutAccount })}
            >
              <Users aria-hidden size={18} />
              Crear cuentas pendientes
            </Button>
          </div>
          <label className="flex h-10 max-w-sm items-center gap-2 rounded-sm border border-line-strong bg-surface px-3 focus-within:border-brand">
            <Search aria-hidden size={16} className="text-ink-muted" />
            <span className="sr-only">Buscar alumno</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre, usuario o nº de socio"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        {(createOne.isError || (failed && !pending)) && (
          <div className="px-5 pt-4">
            <Alert>{apiErrorMessage(createOne.isError ? createOne.error : failed?.error)}</Alert>
          </div>
        )}
        {accounts.isPending ? (
          <p className="p-5 text-ink-muted">Cargando alumnos…</p>
        ) : accounts.isError ? (
          <div className="p-5">
            <Alert>{apiErrorMessage(accounts.error)}</Alert>
          </div>
        ) : shown.length === 0 ? (
          <p className="px-5 py-12 text-center text-ink-muted">No hay alumnos con este filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <caption className="sr-only">Cuentas de alumnos</caption>
              <thead className="border-b border-line text-xs font-semibold tracking-[0.06em] text-ink-muted uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Alumno
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Usuario
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Estado
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Último acceso
                  </th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const account = row.account;
                  return (
                    <tr key={row.studentId} className="border-b border-line-soft last:border-b-0">
                      <td className="px-5 py-3">
                        <span className="block font-medium">{row.fullName}</span>
                        <span className="block text-[13px] text-ink-muted">
                          Socio nº {row.memberNumber}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono">{account?.username ?? '—'}</td>
                      <td className="px-5 py-3">
                        <span className="flex flex-wrap gap-1.5">
                          {account === null ? (
                            <Badge>Sin cuenta</Badge>
                          ) : (
                            <Badge tone={account.status === 'active' ? 'success' : 'neutral'}>
                              {account.status === 'active' ? 'Activa' : 'Desactivada'}
                            </Badge>
                          )}
                          {account?.mustChangePassword && <Badge>Contraseña temporal</Badge>}
                          {!row.studentActive && <Badge tone="warning">De baja</Badge>}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-ink-soft">
                        {account === null
                          ? '—'
                          : account.lastLoginAt
                            ? madridDateTime(account.lastLoginAt)
                            : 'Nunca'}
                      </td>
                      <td className="px-5 py-3">
                        <span className="flex justify-end gap-2">
                          {account === null ? (
                            row.studentActive && (
                              <button
                                type="button"
                                className={ROW_ACTION}
                                disabled={createOne.isPending}
                                onClick={() =>
                                  void createOne.mutateAsync(row.studentId).then(
                                    (items) => setCreated(items),
                                    () => undefined,
                                  )
                                }
                                title="Crear cuenta"
                                aria-label={`Crear cuenta para ${row.fullName}`}
                              >
                                <UserPlus aria-hidden size={15} />
                              </button>
                            )
                          ) : (
                            <>
                              <button
                                type="button"
                                className={ROW_ACTION}
                                onClick={() => setRenaming({ row, account })}
                                title="Cambiar usuario"
                                aria-label={`Cambiar el usuario de ${row.fullName}`}
                              >
                                <Pencil aria-hidden size={15} />
                              </button>
                              <button
                                type="button"
                                className={ROW_ACTION}
                                onClick={() => setPending({ type: 'reset', row, account })}
                                title="Contraseña"
                                aria-label={`Restablecer la contraseña de ${row.fullName}`}
                              >
                                <KeyRound aria-hidden size={15} />
                              </button>
                              <button
                                type="button"
                                className={ROW_ACTION}
                                onClick={() => setPending({ type: 'toggle', row, account })}
                                title={account.status === 'active' ? 'Desactivar' : 'Reactivar'}
                                aria-label={`${account.status === 'active' ? 'Desactivar' : 'Reactivar'} la cuenta de ${row.fullName}`}
                              >
                                <Power aria-hidden size={15} />
                              </button>
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {pending && (
        <ConfirmDialog
          title={dialogFor(pending).title}
          message={dialogFor(pending).message}
          confirmLabel={dialogFor(pending).confirm}
          busy={mutations.some((m) => m.isPending)}
          error={failed ? apiErrorMessage(failed.error) : null}
          onCancel={closePending}
          onConfirm={confirm}
        />
      )}
      {created && (
        <CreatedStudentAccountsDialog accounts={created} onClose={() => setCreated(null)} />
      )}
      {renaming && (
        <UsernameDialog
          accountId={renaming.account.id}
          fullName={renaming.row.fullName}
          username={renaming.account.username}
          onClose={() => setRenaming(null)}
        />
      )}
      {temporary && (
        <TemporaryPasswordDialog
          user={temporary.user}
          username={temporary.username}
          password={temporary.password}
          onClose={() => setTemporary(null)}
        />
      )}
    </>
  );
}
