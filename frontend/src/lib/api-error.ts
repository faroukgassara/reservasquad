/** A refused or failed API call. The status tells whether trying again can help (see QueryProvider). */
export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}
