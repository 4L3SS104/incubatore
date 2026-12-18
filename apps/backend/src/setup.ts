import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { loadConfig } from './config/env.js';

/** Configurazione comune ad avvio e test: prefisso /api, cookie, validazione DTO, CORS, OpenAPI. */
export function setupApp(app: INestApplication) {
  const config = loadConfig();
  app.setGlobalPrefix('api');
  app.use(cookieParser()); // legge l'header Cookie e lo mette in `req.cookies`
  // Davanti al backend c'è nginx (un "hop"), online anche un tunnel: l'IP vero del client arriva in
  // X-Forwarded-For. Serve al limite dei tentativi di login, altrimenti tutti avrebbero l'IP del proxy.
  app.getHttpAdapter().getInstance().set('trust proxy', config.trustProxyHops);
  app.getHttpAdapter().getInstance().disable('x-powered-by'); // non dire a tutti quale framework c'è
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
