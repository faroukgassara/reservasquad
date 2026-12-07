import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { logServerError } from '../utils/server-error-log';

@Catch()
export class ExceptionsFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();
    let status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    // Anything that is not a refusal written for the caller is answered without details.
    let exceptionObject: string | object =
      exception instanceof HttpException
        ? exception.getResponse()
        : { statusCode: status, message: 'Internal server error' };

    // Request parsing errors (body too large, bad JSON) carry their own 4xx and a safe message.
    if (!(exception instanceof HttpException) && exception?.expose === true && exception.status < 500) {
      status = exception.status;
      exceptionObject = { statusCode: status, message: exception.message };
    }

    if (exception?.name === 'MulterError') {
      status =
        exception.code === 'LIMIT_FILE_SIZE'
          ? HttpStatus.PAYLOAD_TOO_LARGE
          : HttpStatus.BAD_REQUEST;
      exceptionObject = {
        statusCode: status,
        message:
          exception.code === 'LIMIT_FILE_SIZE'
            ? 'Fichier trop volumineux. La taille maximale autorisée est de 5 Mo.'
            : exception.message || 'Erreur lors du téléversement du fichier',
        error: exception.name,
      };
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      logServerError(exception, `${request.method} ${String(request.url).split('?')[0]}`);
    }

    response.status(status).send({
      ...(typeof exceptionObject === 'object' ? exceptionObject : { message: exceptionObject }),
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
