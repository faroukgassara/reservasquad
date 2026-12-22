import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { ExceptionsFilter } from './common/filter/exception.filter';
import { requestLog } from './common/utils/request-log';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { join } from 'node:path';
import helmet from 'helmet';
import * as express from 'express';
import * as engines from 'consolidate';
import { getUploadRoot } from './common/upload/upload-paths';
import { setUploadHeaders } from './common/upload/upload-headers';
import { apiRateLimit, corsOptions, isLocalDevelopment } from './common/http/api-protection';

const PORT = process.env.PORT || '4000';
const HOST = process.env.HOST || 'http://localhost';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: corsOptions,
  });

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });

  app.use('/assets', express.static(join(__dirname, '..', 'public/assets')));
  // Uploaded files are other people's content: see setUploadHeaders.
  app.use(express.static(getUploadRoot(), { setHeaders: setUploadHeaders }));

  app.use(requestLog);

  app.engine('ejs', engines.ejs);
  app.set('views', join(__dirname, '..', 'view'));
  app.set('view engine', 'ejs');

  app.use('/asset', express.static('asset'));

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalFilters(new ExceptionsFilter());

  // The API documentation is a map of every route: developers only.
  const showDocs = isLocalDevelopment();
  if (showDocs) {
    const config = new DocumentBuilder()
      .setTitle('Biblio Squad')
      .setDescription('Biblio Squad API documentation')
      .setVersion('1.0')
      .addTag('bibliosquad')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          in: 'header',
        },
        'Authorization',
      )
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);
  }

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(apiRateLimit());

  await app.listen(PORT, () => {
    if (showDocs) console.info(`✅ Swagger docs → ${HOST}:${PORT}/api`);
    console.info(`🚀 Server is running on ${HOST}:${PORT}`);
  });
}

bootstrap();
