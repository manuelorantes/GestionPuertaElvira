import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiGet, apiSend } from '@/shared/api/client';

/** Alumno de alta (o de baja que conserva su cuenta) en Usuarios → Alumnos. Nunca con la contraseña. */
export interface StudentAccountRow {
  studentId: string;
  fullName: string;
  memberNumber: number;
  /** false si se ha dado de baja: su cuenta deja de funcionar en la web del club. */
  studentActive: boolean;
  account: {
    id: string;
    username: string;
    status: 'active' | 'disabled';
    mustChangePassword: boolean;
    /** Último acceso a la web del club, o null si nunca ha entrado. */
    lastLoginAt: string | null;
  } | null;
}

/** Cuenta recién creada: su contraseña temporal solo se ve ahora. */
export interface CreatedStudentAccount {
  accountId: string;
  studentId: string;
  fullName: string;
  memberNumber: number;
  username: string;
  temporaryPassword: string;
}

const BASE = '/api/admin/student-accounts';
const STUDENT_ACCOUNTS_KEY = ['student-accounts'] as const;

async function fetchStudentAccounts(): Promise<StudentAccountRow[]> {
  return (await apiGet<{ items: StudentAccountRow[] }>(BASE)).items;
}

export async function createStudentAccount(studentId: string): Promise<CreatedStudentAccount[]> {
  return (await apiSend<{ items: CreatedStudentAccount[] }>('POST', BASE, { studentId })).items;
}

/** Cuentas para todos los alumnos de alta que aún no la tienen. */
export async function createPendingStudentAccounts(): Promise<CreatedStudentAccount[]> {
  return (await apiSend<{ items: CreatedStudentAccount[] }>('POST', `${BASE}/pending`)).items;
}

export async function renameStudentAccount(id: string, username: string): Promise<string> {
  return (await apiSend<{ username: string }>('PUT', `${BASE}/${id}/username`, { username }))
    .username;
}

export async function resetStudentPassword(id: string): Promise<string> {
  return (await apiSend<{ temporaryPassword: string }>('POST', `${BASE}/${id}/password-reset`))
    .temporaryPassword;
}

export function setStudentAccountEnabled(id: string, enabled: boolean): Promise<void> {
  return apiSend('POST', `${BASE}/${id}/${enabled ? 'enable' : 'disable'}`);
}

export function useStudentAccounts() {
  return useQuery({ queryKey: STUDENT_ACCOUNTS_KEY, queryFn: fetchStudentAccounts });
}

/** Acción sobre las cuentas de alumnos: al terminar se recarga la lista (sin esperar a que acabe). */
export function useStudentAccountMutation<TInput, TResult>(
  action: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: STUDENT_ACCOUNTS_KEY }),
  });
}
