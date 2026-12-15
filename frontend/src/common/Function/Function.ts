import { ICreateState } from "@/interfaces";
import { sharedSession } from "@/lib/shared-session";
import { ApiConfig, ApiHeaders } from "../StandardApi/interfaces/common";

class CommonFunction {
  private static readonly instance: CommonFunction = new CommonFunction();

  public static getInstance(): CommonFunction {
    return CommonFunction.instance;
  }

  private constructor() {
  }

  public truncateTextAtWord(text: string, maxChars: number): string {
    if (text.length <= maxChars) return text
    const truncated = text.slice(0, maxChars)
    const lastSpaceIndex = truncated.lastIndexOf(' ')
    return truncated.slice(0, lastSpaceIndex) + ' ...'
  };

  static readonly createHeaders = async ({
    withToken = true,
    contentType = "application/json",
    customToken = ''
  }: ApiConfig) => {
    const header: ApiHeaders = {};

    if (contentType) {
      header["Content-Type"] = contentType;
      header["Accept"] = contentType;
    }

    if (withToken) {
      // On the server there is no one to ask: the token is the one the browser sent.
      const authorization = customToken || (typeof window === 'undefined' ? '' : 'Bearer ' + (await sharedSession())?.accessToken);
      if (authorization) header['Authorization'] = authorization;
    }

    return header;
  };

  static handleStateValidation(isReadModeOnly: boolean | undefined) {
    let validationState = {}
    if (isReadModeOnly) {
      validationState = {
        isInvalid: false,
        isValid: false,
      }
    }
    return validationState
  }

  public createState({
    value = "",
    disabled = false,
    label = "",
    required = false,
  }: Partial<Pick<ICreateState, "value" | "disabled" | "label" | "required">>): ICreateState {
    let state: ICreateState = {
      value: value,
      isValid: true,
      hintText: "",
      disabled: disabled,
      required,
    }
    if (label) {
      state = {
        ...state,
        label
      }
    }
    return state
  }

  public toLowerCaseKeys = <T,>(obj: Record<string, T>): Record<string, T> => {
    return Object.entries(obj).reduce((acc, [key, value]) => {
      acc[key.toLowerCase()] = value;
      return acc;
    }, {} as Record<string, T>);
  };

  public scrollTopAndValidation(ref: React.RefObject<HTMLDivElement | null>) {
    ref?.current?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  public capitalizeFirstLetter(str: string): string {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  public isTokenExpiringSoon = (expiresAt: number) => {
    const currentTime = Math.floor(Date.now() / 1000);
    return expiresAt - currentTime < 60;
  };

  public refreshAccessToken = async <T extends { refreshToken?: string }>(token: T) => {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refreshToken: token.refreshToken,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to refresh token');
    }

    return {
      ...token,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken || token.refreshToken,
      expiresAt: data.expiresAt,
    };
  }

  public getValidAccessToken = async (session: {
    expires_at: number;
    accessToken: { refreshToken?: string };
  }) => {
    if (this.isTokenExpiringSoon(session.expires_at)) {
      try {
        const refreshedToken = await this.refreshAccessToken(session.accessToken);
        return refreshedToken.accessToken;
      } catch (error) {
        console.error('Error refreshing token:', error);
        throw new Error('Unable to refresh token');
      }
    }
    return session.accessToken;
  };


  public deepEqual = (obj1: unknown, obj2: unknown): boolean => {
    if (obj1 === obj2) return true;

    if (
      typeof obj1 !== 'object' ||
      obj1 === null ||
      typeof obj2 !== 'object' ||
      obj2 === null
    ) {
      return false;
    }

    const keys1 = Object.keys(obj1);
    const keys2 = Object.keys(obj2);

    if (keys1.length !== keys2.length) return false;

    for (const key of keys1) {
      if (!keys2.includes(key) || !this.deepEqual((obj1 as Record<string, unknown>)[key], (obj2 as Record<string, unknown>)[key])) {
        return false;
      }
    }

    return true;
  };

  public getInitials = (name?: string) => {
    if (!name) return "?";
    const parts = name.trim().split(/\s+/);
    const first = parts[0]?.[0] ?? "";
    const last = parts.length > 1 ? parts.at(-1)?.[0] ?? "" : "";
    return (first + last).toUpperCase();
  };

}
export { CommonFunction }