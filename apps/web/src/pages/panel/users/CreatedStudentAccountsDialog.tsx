import { Copy, Printer } from 'lucide-react';
import { useState } from 'react';

import type { CreatedStudentAccount } from '@/features/users/studentAccounts';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

/** Hoja para recortar y entregar a cada alumno su usuario y su contraseña temporal. */
function printableSheet(accounts: CreatedStudentAccount[]): string {
  const rows = accounts
    .map(
      (a) => `<tr><td>${escapeHtml(a.fullName)}<br><small>Socio nº ${a.memberNumber}</small></td>
        <td><code>${escapeHtml(a.username)}</code></td><td><code>${escapeHtml(a.temporaryPassword)}</code></td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cuentas de la web del club</title>
    <style>body{font-family:system-ui,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}
    td,th{border:1px dashed #999;padding:10px;text-align:left;vertical-align:top}code{font-size:16px}
    p{font-size:13px;color:#444}</style></head><body>
    <h1>Web del club · usuario y contraseña</h1>
    <p>Entra en clubajedrezpuertaelvira.eu → «Entrar» → «Alumno o profesor del club». La contraseña es temporal:
    al entrar tendrás que elegir otra.</p>
    <table><thead><tr><th>Alumno</th><th>Usuario</th><th>Contraseña temporal</th></tr></thead>
    <tbody>${rows}</tbody></table></body></html>`;
}

/**
 * Cuentas de alumnos recién creadas, con sus contraseñas temporales: solo se ven ahora. Se pueden imprimir (una
 * fila por alumno, para recortar) o copiar para entregarlas en persona.
 */
export function CreatedStudentAccountsDialog({
  accounts,
  onClose,
}: {
  accounts: CreatedStudentAccount[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  function print() {
    const sheet = window.open('', '_blank');
    if (!sheet) return;
    sheet.document.write(printableSheet(accounts));
    sheet.document.close();
    sheet.focus();
    sheet.print();
  }

  function copy() {
    const text = accounts
      .map((a) => `${a.fullName}\t${a.username}\t${a.temporaryPassword}`)
      .join('\n');
    void navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  }

  return (
    <Dialog open onClose={onClose} labelledBy="created-student-accounts-title" size="large">
      <div className="border-b border-line px-6 py-5">
        <h2
          id="created-student-accounts-title"
          className="font-display text-2xl font-bold tracking-[0.04em] uppercase"
        >
          {accounts.length === 1 ? 'Cuenta creada' : `${accounts.length} cuentas creadas`}
        </h2>
      </div>
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-6 py-5">
        <p className="text-sm">
          Las contraseñas temporales <strong>solo se muestran ahora</strong>: imprímelas o cópialas
          para entregarlas en persona. Cada alumno tendrá que elegir otra al entrar en la web del
          club.
        </p>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Cuentas creadas</caption>
          <thead className="border-b border-line text-xs font-semibold tracking-[0.06em] text-ink-muted uppercase">
            <tr>
              <th scope="col" className="py-2 pr-4">
                Alumno
              </th>
              <th scope="col" className="py-2 pr-4">
                Usuario
              </th>
              <th scope="col" className="py-2">
                Contraseña temporal
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.accountId} className="border-b border-line-soft last:border-b-0">
                <td className="py-2 pr-4">
                  <span className="block font-medium">{account.fullName}</span>
                  <span className="block text-[13px] text-ink-muted">
                    Socio nº {account.memberNumber}
                  </span>
                </td>
                <td className="py-2 pr-4 font-mono">{account.username}</td>
                <td className="py-2 font-mono">{account.temporaryPassword}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="secondary" onClick={copy}>
          <Copy aria-hidden size={16} />
          {copied ? 'Copiadas' : 'Copiar'}
        </Button>
        <Button variant="secondary" onClick={print}>
          <Printer aria-hidden size={16} />
          Imprimir
        </Button>
        <Button onClick={onClose}>Hecho</Button>
      </div>
    </Dialog>
  );
}
