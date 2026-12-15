import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { EnvVars } from './config/env.schema';
import { configureHttpPolicy } from './config/http-policy';
import { HttpErrorFilter } from './Contexts/Shared/infrastructure/http/HttpErrorFilter';

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const config = app.get<ConfigService<EnvVars, true>>(ConfigService);
  configureHttpPolicy(app, config);
  app.useLogger(app.get(PinoLogger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      stopAtFirstError: false,
      errorHttpStatusCode: 400,
    }),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Pokemon API')
    .setDescription('Servicio para crear y consultar Pokémon desde PokeAPI.')
    .setVersion('1.0.0')
    .addTag('pokemon')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to bootstrap application', err);
    process.exit(1);
  });
}
