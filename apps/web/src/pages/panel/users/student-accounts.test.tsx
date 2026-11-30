import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ADMIN, SUPERADMIN, mockApi, renderApp } from '@/test/render';

const ROWS = [
  {
    studentId: 's1',
    fullName: 'Lucía Moreno Gil',
    memberNumber: 7,
    studentActive: true,
    account: {
      id: 'a1',
      username: 'lucia.moreno',
      status: 'active',
      mustChangePassword: false,
      lastLoginAt: '2026-11-28T17:30:00.000Z',
    },
  },
  {
    studentId: 's2',
    fullName: 'Pablo Ruiz Gómez',
    memberNumber: 9,
    studentActive: true,
    account: null,
  },
  {
    studentId: 's3',
    fullName: 'Ana Gil Pérez',
    memberNumber: 3,
    studentActive: false,
    account: {
      id: 'a3',
      username: 'ana.gil',
      status: 'active',
      mustChangePassword: true,
      lastLoginAt: null,
    },
  },
];

const CREATED = {
  accountId: 'a2',
  studentId: 's2',
  fullName: 'Pablo Ruiz Gómez',
  memberNumber: 9,
  username: 'pablo.ruiz',
  temporaryPassword: 'abcd-efgh-jkmn-pqrs',
};

function api(extra: Parameters<typeof mockApi>[0] = {}, user: object = ADMIN) {
  return mockApi({
    'GET /api/auth/me': [200, { user }],
    'GET /api/admin/student-accounts': [200, { items: ROWS }],
    ...extra,
  });
}

const sentBody = (spy: ReturnType<typeof mockApi>, url: string) =>
  JSON.parse(
    String(
      spy.mock.calls.find(([u, init]) => u === url && init?.method && init.method !== 'GET')?.[1]
        ?.body ?? 'null',
    ),
  ) as unknown;

describe('Usuarios → Alumnos', () => {
  it('shows administration only the student accounts, with their status and last access', async () => {
    api();
    renderApp('/panel/usuarios');

    const table = await screen.findByRole('table', { name: 'Cuentas de alumnos' });
    expect(screen.queryByRole('tab', { name: 'Personal' })).not.toBeInTheDocument();
    const lucia = within(table).getByRole('row', { name: /Lucía Moreno Gil/ });
    expect(lucia).toHaveTextContent('lucia.moreno');
    expect(lucia).toHaveTextContent('Activa');
    expect(lucia).toHaveTextContent('28/11/2026 18:30');
    expect(within(table).getByRole('row', { name: /Pablo Ruiz/ })).toHaveTextContent('Sin cuenta');
    const ana = within(table).getByRole('row', { name: /Ana Gil/ });
    expect(ana).toHaveTextContent('De baja');
    expect(ana).toHaveTextContent('Contraseña temporal');
    expect(screen.getByText(/1 alumno puede entrar · 1 sin cuenta/)).toBeInTheDocument();
  });

  it('filters and searches students', async () => {
    const user = userEvent.setup();
    api();
    renderApp('/panel/usuarios');
    const table = await screen.findByRole('table', { name: 'Cuentas de alumnos' });

    await user.click(screen.getByRole('button', { name: 'Sin cuenta' }));
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Desactivadas o de baja' }));
    expect(screen.getByRole('row', { name: /Ana Gil/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Todos' }));
    await user.type(screen.getByRole('searchbox', { name: 'Buscar alumno' }), 'lucia');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('row', { name: /Lucía Moreno/ })).toBeInTheDocument();
  });

  it('creates the pending accounts and shows their temporary passwords once', async () => {
    const user = userEvent.setup();
    const spy = api({ 'POST /api/admin/student-accounts/pending': [201, { items: [CREATED] }] });
    renderApp('/panel/usuarios');

    await user.click(await screen.findByRole('button', { name: 'Crear cuentas pendientes' }));
    const confirm = screen.getByRole('dialog', { name: 'Crear cuentas pendientes' });
    await user.click(within(confirm).getByRole('button', { name: 'Crear' }));

    const sheet = await screen.findByRole('dialog', { name: 'Cuenta creada' });
    expect(within(sheet).getByRole('row', { name: /Pablo Ruiz Gómez/ })).toHaveTextContent(
      'pablo.ruizabcd-efgh-jkmn-pqrs',
    );
    expect(within(sheet).getByText(/solo se muestran ahora/)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(
      '/api/admin/student-accounts/pending',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('creates one account from its row', async () => {
    const user = userEvent.setup();
    const spy = api({ 'POST /api/admin/student-accounts': [201, { items: [CREATED] }] });
    renderApp('/panel/usuarios');

    await user.click(
      await screen.findByRole('button', { name: 'Crear cuenta para Pablo Ruiz Gómez' }),
    );

    expect(await screen.findByRole('dialog', { name: 'Cuenta creada' })).toBeInTheDocument();
    expect(sentBody(spy, '/api/admin/student-accounts')).toEqual({ studentId: 's2' });
  });

  it('renames a username and explains when another account already has it', async () => {
    const user = userEvent.setup();
    const spy = api({
      'PUT /api/admin/student-accounts/a1/username': [
        [
          409,
          {
            error: {
              code: 'username_taken',
              message: 'Ya hay otra cuenta con el usuario «ana.gil».',
            },
          },
        ],
        [200, { username: 'lucia.moreno.gil' }],
      ],
    });
    renderApp('/panel/usuarios');

    await user.click(
      await screen.findByRole('button', { name: 'Cambiar el usuario de Lucía Moreno Gil' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Usuario de Lucía Moreno Gil' });
    const field = within(dialog).getByLabelText('Usuario');
    await user.clear(field);
    await user.type(field, 'ana.gil');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Ya hay otra cuenta con el usuario «ana.gil».',
    );

    await user.clear(field);
    await user.type(field, 'lucia.moreno.gil');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Usuario de/ })).not.toBeInTheDocument(),
    );
    expect(sentBody(spy, '/api/admin/student-accounts/a1/username')).toEqual({
      username: 'ana.gil',
    });
  });

  it('resets a password and shows it with the username', async () => {
    const user = userEvent.setup();
    api({
      'POST /api/admin/student-accounts/a1/password-reset': [
        200,
        { temporaryPassword: 'wxyz-2345-6789-abcd' },
      ],
    });
    renderApp('/panel/usuarios');

    await user.click(
      await screen.findByRole('button', { name: 'Restablecer la contraseña de Lucía Moreno Gil' }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Restablecer contraseña' })).getByRole('button', {
        name: 'Restablecer',
      }),
    );
    const shown = await screen.findByRole('dialog', { name: 'Contraseña temporal' });
    expect(within(shown).getByLabelText('Contraseña temporal')).toHaveTextContent(
      'wxyz-2345-6789-abcd',
    );
    expect(shown).toHaveTextContent('Usuario: lucia.moreno');
  });

  it('disables an account after confirming', async () => {
    const user = userEvent.setup();
    const spy = api({ 'POST /api/admin/student-accounts/a1/disable': [204] });
    renderApp('/panel/usuarios');

    await user.click(
      await screen.findByRole('button', { name: 'Desactivar la cuenta de Lucía Moreno Gil' }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Desactivar cuenta' })).getByRole('button', {
        name: 'Desactivar',
      }),
    );
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        '/api/admin/student-accounts/a1/disable',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('lets superadministration switch between staff and students', async () => {
    const user = userEvent.setup();
    api({ 'GET /api/admin/users': [200, { items: [] }] }, SUPERADMIN);
    renderApp('/panel/usuarios');

    expect(await screen.findByRole('tab', { name: 'Personal' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('tab', { name: 'Alumnos' }));
    expect(await screen.findByRole('table', { name: 'Cuentas de alumnos' })).toBeInTheDocument();
  });
});
