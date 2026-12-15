import { ApiResponse, RequestHeaders } from "../types";
import { IRefreshApiResponse } from "@/interfaces";
import { IApi } from "../interfaces/IApi";
import { HttpStatus } from "../interfaces/EHttpStatus";
import { Method } from "../interfaces/EMethod";
import { forceSignOut, hasAuthorizationHeader, refreshSessionOrSignOut } from "@/lib/auth-session";
import { CommonFunction } from "@/common/Function/Function";

type AuthRetryOptions = {
  skipAuthRetry?: boolean;
};

export class Api implements IApi {
  private readonly apiURL: string;

  constructor(apiURL = process.env.NEXT_PUBLIC_FRONT_URL) {
    this.apiURL = `${apiURL}`;
    this.isFormData = this.isFormData.bind(this);
    this.standardApi = this.standardApi.bind(this);
    this.post = this.post.bind(this);
    this.get = this.get.bind(this);
    this.delete = this.delete.bind(this);
    this.patch = this.patch.bind(this);
    this.put = this.put.bind(this);
  }

  private isFormData(body: unknown): body is FormData {
    return typeof FormData !== 'undefined' && body instanceof FormData;
  }

  private async rebuildAuthHeaders(headers: RequestHeaders) {
    const isContentTypeFormData =
      headers["Content-Type"] === undefined ||
      (typeof headers["Content-Type"] === 'string' &&
        headers["Content-Type"].includes('multipart/form-data'));

    return CommonFunction.createHeaders({
      withToken: true,
      contentType: isContentTypeFormData ? null : "application/json",
    });
  }

  private async handleUnauthorizedResponse(
    response: Response,
    headers: RequestHeaders,
    retry: (newHeaders: RequestHeaders) => Promise<ApiResponse>,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse | null> {
    if (
      response.status !== HttpStatus.Unauthorized ||
      !hasAuthorizationHeader(headers) ||
      options.skipAuthRetry ||
      // Only the browser holds the session; a server route passes the refusal on.
      typeof window === 'undefined'
    ) {
      return null;
    }

    const canRetry = await refreshSessionOrSignOut();
    if (!canRetry) {
      const data = await this._getData(response);
      return { status: HttpStatus.Unauthorized, data };
    }

    const newHeaders = await this.rebuildAuthHeaders(headers);
    const retryResponse = await retry(newHeaders);
    if (retryResponse.status === HttpStatus.Unauthorized) {
      await forceSignOut();
    }
    return retryResponse;
  }

  private async standardApi(
    method: Method,
    endPoint: string,
    body: unknown,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    const isBodyFormData = this.isFormData(body);
    const bodyToSend = isBodyFormData ? body : JSON.stringify(body);

    const response = await fetch(this.apiURL + endPoint, {
      method,
      headers: headers as HeadersInit,
      body: bodyToSend,
    });

    if (refrechCallback) {
      return this.processResponse(response, (header: RequestHeaders) =>
        this.standardApi(method, endPoint, body, header, refrechCallback, options),
        refrechCallback,
        headers
      );
    }

    const unauthorizedResponse = await this.handleUnauthorizedResponse(
      response,
      headers,
      (newHeaders) => this.standardApi(method, endPoint, body, newHeaders, undefined, { skipAuthRetry: true }),
      options,
    );
    if (unauthorizedResponse) {
      return unauthorizedResponse;
    }

    const data = await this._getData(response)
    return {
      status: response.status,
      data: data,
    }
  }

  private async processResponse(
    response: Response,
    callback: (headers: RequestHeaders) => Promise<ApiResponse>,
    refreshCallback: () => Promise<IRefreshApiResponse>,
    headers: RequestHeaders
  ): Promise<ApiResponse> {
    if (response.status === HttpStatus.Unauthorized) {
      try {
        const refreshResponse = await refreshCallback();
        if (refreshResponse.status === HttpStatus.SuccessOK) {
          const isContentTypeFormData = headers["Content-Type"] === undefined ||
            headers["Content-Type"]?.includes('multipart/form-data');

          const newHeader = await CommonFunction.createHeaders(
            {
              withToken: true,
              contentType: isContentTypeFormData ? null : "application/json",
              customToken: refreshResponse?.data?.accessToken
            }
          );
          const res = await callback(newHeader);
          return res;
        }

        await forceSignOut();
        return { status: refreshResponse.status, data: refreshResponse?.data };
      } catch (error: unknown) {
        console.error(error)
        await forceSignOut();
        return { status: HttpStatus.Internal, data: "" }
      }
    } else {
      const responseParsed = await this._getData(response);
      return { status: response.status, data: responseParsed };
    }
  }

  async get(
    endPoint: string,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    signal?: AbortSignal,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Get,
      headers: headers as HeadersInit,
      signal
    });
    if (refrechCallback) {
      return this.processResponse(response, (header) => this.get(endPoint, header, refrechCallback, signal, options), refrechCallback, headers);
    }

    const unauthorizedResponse = await this.handleUnauthorizedResponse(
      response,
      headers,
      (newHeaders) => this.get(endPoint, newHeaders, undefined, signal, { skipAuthRetry: true }),
      options,
    );
    if (unauthorizedResponse) {
      return unauthorizedResponse;
    }

    const data = await this._getData(response)
    return {
      status: response.status,
      data: data,
    }
  }

  async getBlob(
    endPoint: string,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    signal?: AbortSignal
  ) {
    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Get,
      headers: headers as HeadersInit,
      signal
    });

    if (refrechCallback) {
      return this.processResponse(response, (header) => this.get(endPoint, header, refrechCallback), refrechCallback, headers);
    } else {
      if (!response.ok) {
        const data = await response.json()
        return {
          status: response.status,
          data: data,
        }
      }
      return await response.blob();
    }
  }

  async getNotJson(
    endPoint: string,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
  ): Promise<ApiResponse> {
    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Get,
      headers: headers as HeadersInit,
    });
    if (refrechCallback) {
      return this.processResponse(response, (header) => this.get(endPoint, header, refrechCallback), refrechCallback, headers);
    } else {
      let data = ""
      const result = await response?.body?.getReader()?.read();
      const { value } = result || {};
      if (value instanceof Uint8Array) {
        data += new TextDecoder().decode(value);
      } else if (typeof value === "string") {
        data += value;
      }
      return {
        status: response.status,
        data: data,
      }
    }
  }

  async post(
    endPoint: string,
    body: unknown,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    isReturnBlob = false,
    signal?: AbortSignal,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    const isBodyFormData = this.isFormData(body);

    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Post,
      headers: headers as HeadersInit,
      body: isBodyFormData ? body : JSON.stringify(body),
      signal
    });

    if (refrechCallback) {
      return this.processResponse(response, (header) => this.post(endPoint, body, header, refrechCallback, isReturnBlob, signal, options), refrechCallback, headers);
    }

    const unauthorizedResponse = await this.handleUnauthorizedResponse(
      response,
      headers,
      (newHeaders) => this.post(endPoint, body, newHeaders, undefined, isReturnBlob, signal, { skipAuthRetry: true }),
      options,
    );
    if (unauthorizedResponse) {
      return unauthorizedResponse;
    }

    const data = await this._getData(response, isReturnBlob)
    return {
      status: response.status,
      data: data,
      originalResponse: response,
    }
  }

  async postNotJson(
    endPoint: string,
    body: BodyInit | null,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
  ): Promise<ApiResponse> {
    headers = headers || await CommonFunction.createHeaders({ withToken: true })
    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Post,
      body,
      headers: headers as HeadersInit,
    });
    if (refrechCallback) {
      return this.processResponse(response, (header) => this.post(endPoint, body, header, refrechCallback), refrechCallback, headers)
    } else {
      let data = ""
      const result = await response?.body?.getReader()?.read();
      const { value } = result || {};
      if (value instanceof Uint8Array) {
        data += new TextDecoder().decode(value);
      } else if (typeof value === "string") {
        data += value;
      }
      return {
        status: response.status,
        data: data,
      }
    }
  }

  async delete(
    endPoint: string,
    body: unknown,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    headers = headers || await CommonFunction.createHeaders({ withToken: true })
    const response = await fetch(this.apiURL + endPoint, {
      method: Method.Delete,
      headers: headers as HeadersInit,
      body: JSON.stringify(body)
    });
    if (refrechCallback) {
      return this.processResponse(response, (header) => this.delete(endPoint, body, header, refrechCallback, options), refrechCallback, headers);
    }

    const unauthorizedResponse = await this.handleUnauthorizedResponse(
      response,
      headers,
      (newHeaders) => this.delete(endPoint, body, newHeaders, undefined, { skipAuthRetry: true }),
      options,
    );
    if (unauthorizedResponse) {
      return unauthorizedResponse;
    }

    const data = await this._getData(response)
    return {
      status: response.status,
      data: data,
    }
  }

  async put(
    endPoint: string,
    body: unknown,
    headers: RequestHeaders,
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    return this.standardApi(Method.Put, endPoint, body, headers, refrechCallback, options);
  }

  async patch(
    endPoint: string,
    body: unknown,
    headers: RequestHeaders = {},
    refrechCallback?: () => Promise<IRefreshApiResponse>,
    options: AuthRetryOptions = {},
  ): Promise<ApiResponse> {
    return this.standardApi(Method.Patch, endPoint, body, headers, refrechCallback, options);
  }

  async _getData(response: Response, isReturnBlob?: boolean) {
    if (isReturnBlob) {
      return response.blob();
    }
    // A body can only be read once, so read it as text and parse it ourselves.
    const text = await response.text();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      console.error(
        `Non-JSON response (HTTP ${response.status}) from ${response.url}: ${text.slice(0, 200)}`,
      );
      return { message: `Unexpected non-JSON response from the server (HTTP ${response.status})` };
    }
  }
}
