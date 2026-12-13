import type { useTranslations } from 'next-intl';
import { formatDateTimeNumeric } from '@/lib/date-utils';

type ReservationsT = ReturnType<typeof useTranslations<'admin.reservations'>>;

/** Bookings made by a student follow their till order. */
type StudentRefusal = 'NoProfessor' | 'Paid' | 'OrderGone' | 'Deposit' | 'Invoice' | 'Repaid' | 'InvoicePrice' | 'Changed' | 'PaidDelete';
const STUDENT_BOOKING_REFUSALS: Record<string, `conflicts.student${StudentRefusal}`> = {
    'This room was booked by a student: it has no professor': 'conflicts.studentNoProfessor',
    'This booking is paid at the till, with its order': 'conflicts.studentPaid',
    'Its order was cancelled: make a new booking': 'conflicts.studentOrderGone',
    'Refund the deposit of this booking at the till before cancelling it': 'conflicts.studentDeposit',
    'This order has a posted invoice': 'conflicts.studentInvoice',
    'Part of this booking was repaid on the client account: undo that repayment first': 'conflicts.studentRepaid',
    'Cancel the invoice of this booking before changing its price': 'conflicts.studentInvoicePrice',
    'This booking changed meanwhile: reload it': 'conflicts.studentChanged',
    'This booking is paid: refund it at the till before deleting it for good': 'conflicts.studentPaidDelete',
};

/** Map Nest ConflictException messages to localized reservation conflict copy. */
export function mapReservationConflictMessage(message: string, t: ReservationsT): string {
    if (message === 'This room is already reserved for the selected time range') {
        return t('conflicts.room');
    }
    if (message === 'This professor is already booked for the selected time range') {
        return t('conflicts.professor');
    }

    const studentKey = STUDENT_BOOKING_REFUSALS[message];
    if (studentKey) return t(studentKey);

    const roomOn = /^This room is already reserved on (.+)$/.exec(message);
    if (roomOn?.[1]) {
        return t('conflicts.roomOn', { at: formatConflictAt(roomOn[1]) });
    }

    const professorOn = /^This professor is already booked on (.+)$/.exec(message);
    if (professorOn?.[1]) {
        return t('conflicts.professorOn', { at: formatConflictAt(professorOn[1]) });
    }

    return message;
}

function formatConflictAt(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return formatDateTimeNumeric(date);
}
