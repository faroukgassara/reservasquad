import type { useTranslations } from 'next-intl';
import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from '@/lib/password-rules';

type AuthTranslateFn = ReturnType<typeof useTranslations<'auth'>>;

class FormSchema {
    private static instance: FormSchema
    private t: AuthTranslateFn

    constructor(t: AuthTranslateFn) {
        this.t = t
    }

    public static getInstance(t: AuthTranslateFn): FormSchema {
        if (!FormSchema.instance) {
            FormSchema.instance = new FormSchema(t)
        }
        return FormSchema.instance
    }

    public loginFormSchema() {
        return z.object({
            email: z
                .email(this.t('validation.invalidEmail'))
                .min(1, this.t('validation.emailRequired')),
            password: z
                .string()
                .min(1, this.t('validation.passwordRequired'))
                .max(120, this.t('validation.passwordTooLong')),
        });
    }

    public forgotPasswordFormSchema() {
        return z.object({
            email: z
                .email(this.t('validation.invalidEmail'))
                .min(1, this.t('validation.emailRequired')),
        });
    }

    public resetPasswordFormSchema() {
        return z.object({
            // Students only need a non-empty password; staff accounts still get the strong rules
            // from the server, which explains what is missing.
            newPassword: z
                .string()
                .min(1, this.t('validation.passwordRequired'))
                .max(PASSWORD_MAX_LENGTH, this.t('validation.passwordTooLong')),
            confirmPassword: z
                .string()
                .min(1, this.t('validation.confirmPasswordRequired')),
        }).refine((data) => data.newPassword === data.confirmPassword, {
            message: this.t('validation.passwordsDoNotMatch'),
            path: ['confirmPassword'],
        });
    }
}

export { FormSchema }
