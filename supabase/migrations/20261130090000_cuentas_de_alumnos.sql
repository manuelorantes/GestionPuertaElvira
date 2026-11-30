-- Cuentas de alumnos para la web del club (ver specs/decisions/cuentas-de-alumnos-separadas-del-personal.md).
-- Una por alumno, con un usuario único («lucia.moreno») y su contraseña; nunca dan acceso al panel.
-- Si se borra la ficha del alumno, su cuenta desaparece con ella.
CREATE TABLE public.identity_student_account (
    id uuid PRIMARY KEY,
    student_id uuid NOT NULL UNIQUE REFERENCES public.students_student (id) ON DELETE CASCADE,
    username character varying(40) NOT NULL UNIQUE
        CHECK (username ~ '^[a-z0-9]+(\.[a-z0-9]+)*$' AND length(username) >= 3),
    password_hash character varying(255) NOT NULL,
    status character varying(20) NOT NULL CHECK (status IN ('active', 'disabled')),
    must_change_password boolean NOT NULL,
    created_at timestamp(0) with time zone NOT NULL,
    password_changed_at timestamp(0) with time zone NOT NULL
);
ALTER TABLE public.identity_student_account ENABLE ROW LEVEL SECURITY;

-- Crear, renombrar, restablecer, desactivar y reactivar quedan en el historial, como las cuentas del personal.
CREATE TRIGGER identity_student_account_audit AFTER INSERT OR DELETE OR UPDATE ON public.identity_student_account
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('id');

-- Último acceso a la web del club, aparte y sin historial: entrar no es un cambio de datos.
CREATE TABLE public.identity_student_account_login (
    account_id uuid PRIMARY KEY REFERENCES public.identity_student_account (id) ON DELETE CASCADE,
    last_login_at timestamp(0) with time zone NOT NULL
);
ALTER TABLE public.identity_student_account_login ENABLE ROW LEVEL SECURITY;
