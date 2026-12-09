import { AppError } from '@/lib/db/errors';
import type { AuthSessionUser, UserRole } from '@/types/hospital';

export function assertAuthenticated(user: AuthSessionUser | null): AuthSessionUser {
  if (!user) {
    throw new AppError('Authentication required. Please log in at /portal/login.', 401, 'UNAUTHORIZED');
  }
  return user;
}

export function assertRoles(user: AuthSessionUser | null, allowed: UserRole[]): AuthSessionUser {
  const authed = assertAuthenticated(user);
  if (!allowed.includes(authed.role)) {
    throw new AppError(
      `Access denied for role ${authed.role}. Required: ${allowed.join(' or ')}.`,
      403,
      'FORBIDDEN'
    );
  }
  return authed;
}

export function assertDoctorRoomAccess(
  user: AuthSessionUser,
  targetRoomNo: string,
  targetDoctorId: string
): void {
  if (user.role === 'ADMIN') return;
  if (user.role !== 'DOCTOR') {
    throw new AppError('Only assigned doctors can control OPD queues.', 403, 'FORBIDDEN');
  }
  if (user.id !== targetDoctorId && user.room_no !== targetRoomNo) {
    throw new AppError(
      'Doctors cannot view or control queues outside their assigned room/department.',
      403,
      'FORBIDDEN_CROSS_DEPARTMENT'
    );
  }
}

export function assertDoctorCanWritePrescription(
  user: AuthSessionUser,
  appointmentDoctorId: string,
  appointmentDepartmentId: string
): void {
  if (user.role !== 'DOCTOR') {
    throw new AppError(
      `Role ${user.role} is not permitted to author prescriptions. Only licensed doctors may write Rx.`,
      403,
      'FORBIDDEN_RX_WRITE'
    );
  }
  if (
    appointmentDoctorId !== user.id &&
    (!user.department_id || appointmentDepartmentId !== user.department_id)
  ) {
    throw new AppError(
      'Doctors cannot write prescriptions for patients outside their department/room.',
      403,
      'FORBIDDEN_CROSS_DEPARTMENT'
    );
  }
}

export function assertCanReadMedicalHistory(
  user: AuthSessionUser
): void {
  if (user.role === 'NURSE' || user.role === 'RECEPTIONIST') {
    throw new AppError(
      `${user.role} role cannot read historical EMR prescriptions.`,
      403,
      'FORBIDDEN_EMR_READ'
    );
  }
}
