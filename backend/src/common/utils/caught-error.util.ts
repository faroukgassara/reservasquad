import { HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { logServerError } from './server-error-log';

/**
 * Safely extract a human-readable message from a caught `unknown` value.
 */
export function getErrorMessage(error: unknown): string {
    if (error instanceof HttpException) {
        const response = error.getResponse();
        if (typeof response === 'string') {
            return response;
        }
        if (typeof response === 'object' && response !== null && 'message' in response) {
            const message = (response as { message: unknown }).message;
            return Array.isArray(message) ? message.join(', ') : String(message);
        }
        return error.message;
    }

    if (error instanceof Error) {
        return error.message;
    }

    if (typeof error === 'object' && error !== null && 'message' in error) {
        return String((error as { message: unknown }).message);
    }

    return String(error);
}

/**
 * Safely extract an HTTP status from a caught `unknown` value.
 * Supports Nest `HttpException`, and plain objects with `status` / `statusCode`.
 */
export function getErrorStatus(
    error: unknown,
    fallback: number = HttpStatus.INTERNAL_SERVER_ERROR,
): number {
    if (error instanceof HttpException) {
        return error.getStatus();
    }

    if (typeof error === 'object' && error !== null) {
        const candidate = error as { status?: unknown; statusCode?: unknown };
        if (typeof candidate.statusCode === 'number') {
            return candidate.statusCode;
        }
        if (typeof candidate.status === 'number') {
            return candidate.status;
        }
    }

    return fallback;
}

/**
 * Respond to a controller `catch` with the correct status and payload.
 * - 4xx → `{ statusCode, message }`, plus `code` / `details` when the refusal sets them (so clients can translate it)
 * - 5xx → `{ statusCode, error }`, logged, with no internal details
 */
export function sendCaughtError(res: Response, error: unknown) {
    const statusCode = getErrorStatus(error);

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
        logServerError(error, res.req && `${res.req.method} ${res.req.path}`);
        return res.status(statusCode).json({
            statusCode,
            // Only a refusal we wrote ourselves may be shown; the rest stays in the log.
            error: error instanceof HttpException ? getErrorMessage(error) : 'Internal server error',
        });
    }

    return res.status(statusCode).json({
        statusCode,
        message: getErrorMessage(error),
        ...refusalCode(error),
    });
}

/** `{ code, details }` of a refusal thrown as `new XxxException({ message, code, details })`; empty otherwise. */
function refusalCode(error: unknown): { code?: string; details?: unknown } {
    if (!(error instanceof HttpException)) return {};
    const response = error.getResponse();
    if (typeof response !== 'object' || response === null) return {};
    const { code, details } = response as { code?: unknown; details?: unknown };
    if (typeof code !== 'string') return {};
    return details === undefined ? { code } : { code, details };
}
