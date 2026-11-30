import { generateUuidV7 } from '../../domain/common/mod.ts';
import type { AuditCategory } from '../../application/audit/mod.ts';
import type { UserId } from '../../domain/identity/mod.ts';
import type {
  AuthenticatedUser,
  SecurityEventLog,
  SecurityOutcome,
} from '../../application/identity/mod.ts';
import type { Sql } from '../persistence/sql.ts';
import type { Logger } from '../logging/mod.ts';

/** Nombres legibles de las acciones (por método y ruta) y de lo que tocan (por tabla). */
export class AuditLabels {
  private static readonly ROUTES: Record<string, string> = {
    'POST /api/admin/diagnostics/run': 'Diagnosticar',
    'POST /api/admin/diagnostics/findings/:id/accept': 'Aceptar hallazgo',
    'POST /api/admin/diagnostics/findings/:id/dismiss': 'Descartar hallazgo',
    'DELETE /api/admin/diagnostics/findings/:id': 'Quitar hallazgo',
    'POST /api/admin/accounting/entries': 'Añadir movimiento',
    'DELETE /api/admin/accounting/entries/:id': 'Quitar movimiento',
    'PUT /api/admin/accounting/movements': 'Corregir movimiento del libro',
    'POST /api/admin/accounting/categories': 'Crear categoría del club',
    'PUT /api/admin/accounting/categories/:code': 'Editar categoría del club',
    'DELETE /api/admin/accounting/categories/:code': 'Quitar categoría del club',
    'PUT /api/admin/accounting/monthly-categories': 'Elegir las categorías de cada mes',
    'POST /api/admin/accounting/transfers': 'Apuntar traspaso entre caja y banco',
    'DELETE /api/admin/accounting/transfers/:id': 'Quitar traspaso entre caja y banco',
    'POST /api/admin/accounting/reconciliation/accept': 'Conciliar con el banco',
    'POST /api/admin/accounting/reconciliation/release': 'Deshacer conciliación con el banco',
    'POST /api/admin/accounting/invoices': 'Registrar factura de proveedor',
    'POST /api/admin/accounting/invoices/:id/payment': 'Pagar factura de proveedor',
    'PUT /api/admin/accounting/invoices/:id': 'Editar factura de proveedor',
    'POST /api/admin/accounting/invoices/:id/attachment': 'Adjuntar documento a factura',
    'DELETE /api/admin/accounting/invoices/:id': 'Quitar factura de proveedor',
    'POST /api/admin/accounting/years/:year/closing': 'Cerrar temporada',
    'POST /api/admin/accounting/expected': 'Añadir gasto esperado',
    'PUT /api/admin/accounting/expected/:id': 'Editar gasto esperado',
    'DELETE /api/admin/accounting/expected/:id': 'Quitar gasto esperado',
    'POST /api/admin/accounting/expected/:id/months/:month/payment': 'Pagar gasto esperado',
    'POST /api/admin/accounting/expected/:id/months/:month/skip': 'Marcar «No hay este mes»',
    'DELETE /api/admin/accounting/expected/:id/months/:month/skip': 'Volver a esperar un gasto',
    'POST /api/admin/billing/charges/:id/reminded': 'Avisar por WhatsApp',
    'POST /api/admin/billing/charges/:id/cancel': 'Cancelar cuota',
    'POST /api/admin/billing/charges/:id/reactivate': 'Reactivar cuota',
    'POST /api/admin/billing/payments': 'Registrar cobro',
    'POST /api/admin/billing/payments/on-account': 'Añadir dinero a cuenta',
    'POST /api/admin/billing/payments/:id/invoice': 'Emitir factura',
    'PUT /api/admin/billing/payments/:id/date': 'Cambiar la fecha de un cobro',
    'PUT /api/admin/billing/payments/:id/amount': 'Cambiar el importe de un cobro',
    'PUT /api/admin/billing/payments/:id/method': 'Cambiar la forma de pago de un cobro',
    'PUT /api/admin/billing/payments/:id/months': 'Cambiar los meses de un cobro',
    'DELETE /api/admin/billing/payments/:id': 'Borrar cobro',
    'PUT /api/admin/billing/accounts/:id': 'Cambiar datos de cobro del alumno',
    'PUT /api/admin/billing/accounts/:id/price': 'Fijar el precio de un alumno',
    'PUT /api/admin/billing/groups/:id/price': 'Fijar el precio de una clase especial',
    'PUT /api/admin/points/fridays/:date/students/:id': 'Marcar asistencia de un viernes',
    'PUT /api/teacher/fridays/:dutyId/:date/students/:studentId': 'Marcar asistencia de un viernes',
    'POST /api/admin/points/adjustments': 'Ajustar puntos a mano',
    'POST /api/admin/points/photos': 'Añadir foto de torneo',
    'DELETE /api/admin/points/photos/:id': 'Quitar foto de torneo',
    'PUT /api/admin/billing/accounts/:id/membership': 'Cambiar la cuota de socio de un alumno',
    'POST /api/admin/billing/accounts/:id/membership/reset': 'Volver a la cuota de socio general',
    'PUT /api/admin/billing/accounts/:id/charges/:month': 'Editar cuota',
    'PUT /api/admin/billing/accounts/:id/charges/:month/discount': 'Cambiar descuento de una cuota',
    'POST /api/admin/billing/accounts/:id/charges/:month/reset': 'Volver a la cuota calculada',
    'PUT /api/admin/billing/settings': 'Cambiar tarifas y ajustes',
    'POST /api/admin/groups': 'Crear grupo',
    'PUT /api/admin/groups/:id': 'Editar grupo',
    'PUT /api/auth/password': 'Cambiar contraseña',
    'POST /api/admin/payroll/sessions': 'Registrar horas',
    'PUT /api/admin/payroll/sessions/:id': 'Editar sesión',
    'DELETE /api/admin/payroll/sessions/:id': 'Quitar sesión',
    'POST /api/admin/payroll/holidays': 'Añadir festivo',
    'POST /api/admin/payroll/teacher-substitutions': 'Sustituir a un profesor',
    'DELETE /api/admin/payroll/holidays/:date': 'Quitar festivo',
    'POST /api/admin/payroll/substitutions': 'Planificar sustitución',
    'DELETE /api/admin/payroll/substitutions/:id': 'Anular sustitución',
    'POST /api/admin/payroll/duties': 'Crear turno de encargado',
    'PUT /api/admin/payroll/duties/:id': 'Cambiar turno de encargado',
    'DELETE /api/admin/payroll/duties/:id': 'Quitar turno de encargado',
    'POST /api/admin/payroll/settlements/:teacherId/:month/payment': 'Pagar liquidación',
    'POST /api/admin/payroll/settlements/:month/payment': 'Pagar todas las liquidaciones',
    'PUT /api/admin/payroll/settlements/:teacherId/:month/payment':
      'Cambiar la fecha de pago de una liquidación',
    'POST /api/admin/payroll/advances': 'Apuntar un anticipo a un profesor',
    'PUT /api/admin/payroll/groups/:id/pay': 'Fijar la tarifa de una clase para el profesorado',
    'DELETE /api/admin/payroll/advances/:id': 'Quitar un anticipo',
    'POST /api/admin/students/:id/enrolments': 'Inscribir en grupo',
    'DELETE /api/admin/students/:id/enrolments/:groupId': 'Quitar de grupo',
    'PUT /api/admin/students/:id/enrolments/:groupId': 'Cambiar la asistencia a un grupo',
    'PUT /api/admin/students/member-numbers': 'Renumerar socios',
    'PUT /api/admin/students/:id/enrolments/:groupId/start':
      'Cambiar desde cuándo está en un grupo',
    'POST /api/admin/students/:id/enrolments/:groupId/move': 'Mover de grupo',
    'POST /api/admin/students': 'Dar de alta alumno',
    'PUT /api/admin/students/:id': 'Editar alumno',
    'POST /api/admin/students/:id/withdrawal': 'Dar de baja alumno',
    'POST /api/admin/students/:id/certificates': 'Emitir certificado de matrícula',
    'PUT /api/admin/students/certificate-settings': 'Cambiar el firmante de los certificados',
    'POST /api/admin/students/certificate-signature': 'Subir la firma de los certificados',
    'DELETE /api/admin/students/certificate-signature': 'Quitar la firma de los certificados',
    'POST /api/admin/students/:id/rejoin': 'Dar de alta de nuevo a un alumno',
    'POST /api/admin/students/:id/confirmation': 'Pasar a socio a un socio provisional',
    'PUT /api/admin/students/:id/joined-on': 'Cambiar la fecha de alta de un alumno',
    'POST /api/admin/students/:id/siblings': 'Vincular familia directa',
    'DELETE /api/admin/students/:id/siblings/:siblingId': 'Desvincular familia directa',
    'POST /api/admin/teachers': 'Crear profesor',
    'PUT /api/admin/teachers/:id': 'Editar profesor',
    'POST /api/admin/users': 'Crear cuenta de usuario',
    'POST /api/admin/users/:id/impersonate': 'Suplantar cuenta',
    'POST /api/auth/impersonation/stop': 'Volver a la cuenta propia',
    'POST /api/admin/users/:id/password-reset': 'Restablecer contraseña',
    'POST /api/admin/users/:id/disable': 'Desactivar cuenta',
    'POST /api/admin/users/:id/enable': 'Reactivar cuenta',
    'PUT /api/admin/users/:id/role': 'Cambiar rol de cuenta',
    'PUT /api/admin/users/:id/teacher': 'Vincular cuenta a un profesor',
    'POST /api/admin/users/:id/emails': 'Añadir email a una cuenta',
    'DELETE /api/admin/users/:id/emails': 'Quitar email de una cuenta',
    'POST /api/admin/student-accounts': 'Crear cuenta de alumno',
    'POST /api/admin/student-accounts/pending': 'Crear las cuentas de alumnos pendientes',
    'PUT /api/admin/student-accounts/:id/username': 'Cambiar el usuario de un alumno',
    'POST /api/admin/student-accounts/:id/password-reset': 'Restablecer la contraseña de un alumno',
    'POST /api/admin/student-accounts/:id/disable': 'Desactivar cuenta de alumno',
    'POST /api/admin/student-accounts/:id/enable': 'Reactivar cuenta de alumno',
    'PUT /api/club-web/password': 'Cambiar contraseña desde la web del club',
    'PUT /api/teacher/roll-calls/:groupId/:date': 'Pasar lista',
    'PUT /api/admin/roll-calls/:groupId/:date': 'Pasar lista',
    'POST /api/teacher/activities/:dutyId/:date/done': 'Confirmar una actividad del club',
    'POST /api/admin/attendance/pending/activities/:dutyId/:date/confirm':
      'Dar por buena una actividad sin confirmar',
    'POST /api/teacher/roll-calls/:groupId/:date/comments': 'Comentar una clase',
    'PUT /api/teacher/comments/:id': 'Cambiar comentario de una clase',
    'DELETE /api/teacher/comments/:id': 'Quitar comentario de una clase',
    'POST /api/admin/attendance/groups/:groupId/comments': 'Comentar una clase',
    'PUT /api/admin/attendance/comments/:id': 'Cambiar comentario de una clase',
    'DELETE /api/admin/attendance/comments/:id': 'Quitar comentario de una clase',
    'POST /api/admin/attendance/pending/:groupId/:date/confirm':
      'Dar por buena una clase sin lista',
    'POST /api/admin/attendance/pending/:groupId/:date/not-given': 'Quitar una clase que no se dio',
    'POST /api/admin/attendance/pending/activities/:dutyId/:date/not-given':
      'Quitar una actividad que no se dio',
    'POST /api/admin/import/rows': 'Importar fila de la hoja',
    'POST /api/admin/equipment/products': 'Crear producto de material',
    'PUT /api/admin/equipment/products/:id': 'Editar producto de material',
    'POST /api/admin/equipment/orders': 'Apuntar pedido de material',
    'PUT /api/admin/equipment/orders/:id': 'Corregir pedido de material',
    'POST /api/admin/equipment/orders/:id/place': 'Pasar a pedido el material',
    'PUT /api/admin/equipment/orders/:id/price': 'Cambiar el precio de un pedido de material',
    'POST /api/admin/equipment/orders/:id/unplace': 'Volver a reservado un pedido de material',
    'POST /api/admin/equipment/orders/:id/deliver': 'Entregar material',
    'POST /api/admin/equipment/orders/:id/undo-delivery': 'Deshacer la entrega de material',
    'POST /api/admin/equipment/orders/:id/cancel': 'Cancelar pedido de material',
    'POST /api/admin/equipment/orders/:id/reactivate': 'Reactivar pedido de material',
    'POST /api/admin/equipment/purchases': 'Registrar compra de material',
    'PUT /api/admin/equipment/purchases/:id': 'Corregir compra de material',
    'DELETE /api/admin/equipment/purchases/:id': 'Borrar compra de material',
  };

  private static readonly TABLES: Record<string, string> = {
    accounting_category: 'Categoría del club',
    accounting_closing: 'Cierre de temporada',
    accounting_entry: 'Movimiento manual',
    accounting_expected_expense: 'Gasto esperado',
    accounting_expected_month: 'Mes de un gasto esperado',
    accounting_invoice: 'Factura de proveedor',
    accounting_bank_match: 'Movimiento del banco conciliado',
    accounting_bank_rule: 'Categoría recordada al conciliar',
    accounting_bank_payer: 'Alumno recordado de quien transfiere',
    accounting_transfer: 'Traspaso entre caja y banco',
    attendance_absence: 'Falta a clase',
    attendance_comment: 'Comentario de clase',
    attendance_guest: 'Asistencia especial a clase',
    attendance_activity_check: 'Confirmación de actividad',
    attendance_roll_call: 'Lista de clase',
    attendance_missed_review: 'Lista sin pasar revisada',
    attendance_not_given: 'Clase no dada',
    points_movement: 'Movimiento de puntos',
    points_photo: 'Foto de torneo',
    billing_account: 'Datos de cobro del alumno',
    billing_charge: 'Cuota',
    billing_document_sequence: 'Numeración de documentos',
    billing_payment: 'Cobro',
    billing_settings: 'Tarifas y ajustes',
    billing_special_class_price: 'Precio de clase especial',
    classes_enrolment: 'Inscripción',
    equipment_order: 'Pedido de material',
    equipment_product: 'Producto de material',
    equipment_purchase: 'Compra de material',
    classes_group: 'Grupo',
    identity_user: 'Usuario',
    identity_student_account: 'Cuenta de alumno',
    payroll_proposed_month: 'Mes de horas propuesto',
    payroll_holiday: 'Festivo',
    payroll_duty: 'Turno de encargado',
    payroll_group_pay: 'Tarifa de una clase para el profesorado',
    payroll_substitution: 'Sustitución',
    payroll_advance: 'Anticipo a profesor',
    payroll_session: 'Sesión de profesor',
    payroll_settlement: 'Liquidación',
    students_student: 'Alumno',
    students_past_membership: 'Alta y baja anterior de un alumno',
    students_certificate: 'Certificado de matrícula',
    students_certificate_settings: 'Firmante de los certificados',
    teachers_teacher: 'Profesor',
  };

  private static readonly SECURITY: Record<string, string> = {
    'login.success': 'Inicio de sesión',
    'login.failure': 'Intento de acceso fallido',
    'logout.success': 'Cierre de sesión',
    'impersonation_start.success': 'Empieza a suplantar una cuenta',
    'impersonation_stop.success': 'Deja de suplantar una cuenta',
    'password_change.success': 'Cambio de contraseña',
    'password_change.failure': 'Cambio de contraseña fallido',
    'password_reset.success': 'Restablecer contraseña',
    'user_registered.success': 'Alta de usuario',
    'role_changed.success': 'Cambio de rol',
    'user_disabled.success': 'Desactivar usuario',
    'user_enabled.success': 'Activar usuario',
    'email_added.success': 'Añadir email a una cuenta',
    'email_removed.success': 'Quitar email de una cuenta',
  };

  /**
   * A qué categoría pertenece cada ruta, por su prefijo: la primera que encaja. Las inscripciones van con los grupos
   * (aunque cuelguen del alumno) y, en Profesorado, lo que se paga (liquidaciones y anticipos) va a Nóminas.
   */
  private static readonly CATEGORIES: [string, AuditCategory][] = [
    ['/api/admin/students/:id/enrolments', 'groups'],
    ['/api/admin/groups', 'groups'],
    ['/api/admin/students', 'students'],
    ['/api/admin/import', 'students'],
    ['/api/admin/billing/payments', 'payments'],
    ['/api/admin/billing', 'charges'],
    ['/api/teacher/fridays', 'points'],
    ['/api/admin/points', 'points'],
    ['/api/teacher', 'attendance'],
    ['/api/admin/attendance', 'attendance'],
    ['/api/admin/roll-calls', 'attendance'],
    ['/api/admin/payroll/settlements', 'payroll'],
    ['/api/admin/payroll/advances', 'payroll'],
    ['/api/admin/payroll', 'teachers'],
    ['/api/admin/teachers', 'teachers'],
    ['/api/admin/accounting', 'accounting'],
    ['/api/admin/equipment', 'equipment'],
  ];

  /** Nombre de la acción de una ruta; null si no tiene (las que no cambian datos). */
  static route(method: string, path: string): string | null {
    return AuditLabels.ROUTES[`${method} ${path}`] ?? null;
  }

  /** Cuentas, contraseñas, diagnóstico y lo demás van a «system». */
  static category(path: string): AuditCategory {
    return AuditLabels.CATEGORIES.find(([prefix]) => path.startsWith(prefix))?.[1] ?? 'system';
  }

  static table(table: string): string {
    return AuditLabels.TABLES[table] ?? table;
  }

  static security(event: string, outcome: string): string {
    return AuditLabels.SECURITY[`${event}.${outcome}`] ?? event;
  }
}

/**
 * Cada petición a la API es una acción del historial: quién la hace y qué hace se fijan como variables locales
 * de la transacción, y el trigger de captura las usa para agrupar y firmar los cambios
 * (ver historial-de-cambios-con-triggers.md).
 */
/** Firma del historial: la cuenta y, si alguien la suplanta, quién («Junta (suplantada por Ana)»). */
function signature(user: AuthenticatedUser | null): string {
  if (user === null) return '';
  const name = user.impersonatedBy === null
    ? user.fullName
    : `${user.fullName} (suplantada por ${user.impersonatedBy.fullName})`;
  return [...name].slice(0, 120).join('');
}

export async function startAuditAction(
  tx: Sql,
  user: AuthenticatedUser | null,
  action: { label: string; category: AuditCategory },
): Promise<void> {
  await tx`SELECT set_config('audit.action_id', ${generateUuidV7()}, true), set_config('audit.kind', 'change', true),
    set_config('audit.user_id', ${user?.id ?? ''}, true), set_config('audit.user_name', ${
    signature(user)
  }, true),
    set_config('audit.label', ${action.label}, true), set_config('audit.category', ${action.category}, true)`;
}

/** Firma la acción en curso en nombre de quien llama sin cuenta propia (p. ej. «Web del club»). */
export async function signAuditActionAs(tx: Sql, name: string): Promise<void> {
  await tx`SELECT set_config('audit.user_name', ${[...name].slice(0, 120).join('')}, true)`;
}

/** Precisa el nombre de la acción en curso con lo que solo se sabe dentro de la petición (p. ej. el motivo). */
export async function renameAuditAction(tx: Sql, label: string): Promise<void> {
  await tx`SELECT set_config('audit.label', ${[...label].slice(0, 160).join('')}, true)`;
}

/** Los eventos de seguridad van al log y, además, al historial como acciones sin cambios de datos. */
export class AuditedSecurityEventLog implements SecurityEventLog {
  constructor(
    private readonly logger: Logger,
    private readonly sql: Sql,
  ) {}

  async record(event: string, outcome: SecurityOutcome, userId?: UserId | null): Promise<void> {
    this.logger.log(outcome === 'success' ? 'info' : 'notice', `security.${event}`, {
      event,
      outcome,
      user_id: userId?.value ?? null,
    });
    const user = userId?.value ?? null;
    await this.sql`
      INSERT INTO audit_action (id, kind, user_id, user_name, label)
      VALUES (${generateUuidV7()}, 'security', ${user}::uuid,
              COALESCE((SELECT full_name FROM identity_user WHERE id = ${user}::uuid),
                       NULLIF(current_setting('audit.user_name', true), ''), 'Desconocido'),
              ${AuditLabels.security(event, outcome)})`;
  }
}
