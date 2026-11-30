import type { ClubWebAccessLog, SecurityOutcome } from '../../application/identity/mod.ts';
import type { Logger } from '../logging/mod.ts';

/**
 * Accesos a la web del club y gestión de cuentas de alumnos: al log estructurado, con el id del alumno o profesor y
 * nunca con usuarios, emails ni contraseñas. No van al historial: los cambios de datos ya quedan allí por la tabla.
 */
export class LoggedClubWebAccessLog implements ClubWebAccessLog {
  constructor(private readonly logger: Logger) {}

  record(event: string, outcome: SecurityOutcome, subject?: string | null): void {
    this.logger.log(outcome === 'success' ? 'info' : 'notice', `club_web.${event}`, {
      event,
      outcome,
      subject_id: subject ?? null,
    });
  }
}
