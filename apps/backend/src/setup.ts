import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { loadConfig } from './config/env.js';

/** Configurazione comune ad avvio e test: prefisso /api, cookie, validazione DTO, CORS, OpenAPI. */
export function setupApp(app: INestApplication) {
  const config = loadConfig();
  app.setGlobalPrefix('api');
  app.use(cookieParser()); // legge l'header Cookie e lo mette in `req.cookies`
  app.enableCors({ origin: config.corsOrigin, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const openapi = new DocumentBuilder()
    .setTitle('Nido API')
    .setDescription('API della piattaforma Nido (Incubatore ITS). Date in UTC ISO 8601, ID UUID.')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, openapi));
}
