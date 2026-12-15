import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export async function activateAccount(token: string, password?: string): Promise<{ email: string }> {
    const headers = await CommonFunction.createHeaders({ withToken: false });
    const res = await api.post('/api/auth/activate', { token, ...(password && { password }) }, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const message =
            (res.data as { error?: string; message?: string })?.error ||
            (res.data as { message?: string })?.message ||
            'Activation failed';
        // The status tells a refused link apart from a server that could not answer.
        throw Object.assign(new Error(message), { status: res.status });
    }
    const payload = res.data as { data?: { email: string } };
    return payload.data ?? (res.data as { email: string });
}

export async function registerStudent(body: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    cin?: string;
    password: string;
    /** From a friend's share link; unknown or ineligible codes are ignored by the server. */
    referralCode?: string;
}): Promise<{ email: string; activated: boolean }> {
    const headers = await CommonFunction.createHeaders({ withToken: false });
    const res = await api.post('/api/auth/register-student', body, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const message =
            (res.data as { error?: string; message?: string })?.error ||
            (res.data as { message?: string })?.message ||
            'Registration failed';
        throw new ApiError(message, res.status);
    }
    // activated: a new student is active at once (sign in now); an existing till customer
    // confirms by email first.
    const payload = res.data as { data?: { email: string; activated?: boolean } };
    return { email: payload.data?.email ?? body.email, activated: payload.data?.activated === true };
}
