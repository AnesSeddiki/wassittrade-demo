import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DomainErrorFilter } from './common/domain-error.filter';

/**
 * The app-wide settings, in one function used by main.ts AND by the
 * end-to-end tests — so the tests run the exact same pipeline as production.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // drop properties the DTO doesn't declare…
      forbidNonWhitelisted: true, // …and refuse the request if there were any
      transform: true, // build real DTO instances ("16" → 16 where @Type says so)
    }),
  );
  app.useGlobalFilters(new DomainErrorFilter());
}
