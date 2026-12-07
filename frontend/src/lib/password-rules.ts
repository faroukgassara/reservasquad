/**
 * A new password only has to be filled in and repeated the same way.
 * There is no minimum length and no character-class rule.
 */
export const PASSWORD_MAX_LENGTH = 120;

/** Keys under `auth.validation`. */
export type PasswordRuleError =
    | 'passwordRequired'
    | 'passwordTooLong'
    | 'confirmPasswordRequired'
    | 'passwordsDoNotMatch';

export function checkNewPassword(
    password: string,
    confirm: string,
): PasswordRuleError | null {
    if (!password.trim()) return 'passwordRequired';
    if (password.length > PASSWORD_MAX_LENGTH) return 'passwordTooLong';
    if (!confirm.trim()) return 'confirmPasswordRequired';
    if (confirm !== password) return 'passwordsDoNotMatch';
    return null;
}
