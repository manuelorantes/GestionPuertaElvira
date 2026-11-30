import { useState, type FormEvent } from 'react';

import { apiErrorMessage } from '@/features/auth/apiErrorMessage';
import { renameStudentAccount, useStudentAccountMutation } from '@/features/users/studentAccounts';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/TextField';
import { useToast } from '@/shared/ui/Toast';

/**
 * Cambia el usuario con el que un alumno entra en la web del club. Gestión rechaza el cambio si otra cuenta ya lo
 * tiene, y el mensaje lo dice.
 */
export function UsernameDialog({
  accountId,
  fullName,
  username,
  onClose,
}: {
  accountId: string;
  fullName: string;
  username: string;
  onClose: () => void;
}) {
  const [value, setValue] = useState(username);
  const toast = useToast();
  const rename = useStudentAccountMutation((wanted: string) =>
    renameStudentAccount(accountId, wanted),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (value.trim() === '') return;
    void rename.mutateAsync(value.trim()).then(
      () => {
        toast('Usuario cambiado');
        onClose();
      },
      () => undefined,
    );
  }

  return (
    <Dialog open onClose={onClose} labelledBy="username-title">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4 p-6">
        <h2
          id="username-title"
          className="font-display text-2xl font-bold tracking-[0.04em] uppercase"
        >
          Usuario de {fullName}
        </h2>
        {rename.isError && <Alert>{apiErrorMessage(rename.error)}</Alert>}
        <TextField
          label="Usuario"
          autoComplete="off"
          spellCheck={false}
          help="Letras sin tilde, números y puntos entre palabras (p. ej. maria.jose.garcia). Avísale del cambio: la contraseña sigue siendo la misma."
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" busy={rename.isPending} busyLabel="Guardando…">
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
