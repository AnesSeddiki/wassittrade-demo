import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule.register());
  configureApp(app);
  // The web app calls the API from another port in development.
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:5180' });
  const port = Number(process.env.PORT ?? 3020);
  await app.listen(port);
  Logger.log(`API on http://localhost:${port}/api · storage: ${process.env.DATABASE_URL ? 'PostgreSQL' : 'in-memory'}`, 'Bootstrap');
}

void bootstrap();
