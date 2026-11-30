import { useSearchParams } from 'react-router';

import { useSession } from '@/features/auth/useSession';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { Tabs } from '@/shared/ui/Tabs';

import { StaffAccountsTab } from './StaffAccountsTab';
import { StudentAccountsTab } from './StudentAccountsTab';

const TABS = [
  { id: 'personal', label: 'Personal' },
  { id: 'alumnos', label: 'Alumnos' },
];

/**
 * Usuarios: «Personal» (cuentas de Gestión, solo superadministración) y «Alumnos» (cuentas de la web del club, también
 * administración). Administración ve directamente la de alumnos.
 */
export function UsersPage() {
  const session = useSession().data;
  const [params, setParams] = useSearchParams();
  const isSuperadmin = session?.role === 'superadministrator';
  const tab = isSuperadmin && params.get('pestana') !== 'alumnos' ? 'personal' : 'alumnos';

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
      <SectionHeader
        eyebrow={isSuperadmin ? 'Cuentas del personal y de los alumnos' : 'Cuentas de los alumnos'}
        title="Usuarios"
      />
      {isSuperadmin ? (
        <Tabs
          label="Usuarios"
          tabs={TABS}
          value={tab}
          onChange={(id) => setParams(id === 'personal' ? {} : { pestana: id }, { replace: true })}
        >
          {tab === 'personal' ? <StaffAccountsTab /> : <StudentAccountsTab />}
        </Tabs>
      ) : (
        <StudentAccountsTab />
      )}
    </main>
  );
}
