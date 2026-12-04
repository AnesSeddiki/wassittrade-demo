import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogController } from './catalog/catalog.controller';
import { OrdersModule, type Storage } from './orders/orders.module';
import { OrderEntity } from './orders/storage/order.entity';

/** DATABASE_URL set → PostgreSQL. Not set → in-memory (the demo runs with no setup at all). */
@Module({})
export class AppModule {
  static register(databaseUrl = process.env.DATABASE_URL): DynamicModule {
    const storage: Storage = databaseUrl ? 'postgres' : 'memory';
    return {
      module: AppModule,
      imports: [
        ...(databaseUrl
          ? [
              TypeOrmModule.forRoot({
                type: 'postgres',
                url: databaseUrl,
                entities: [OrderEntity],
                // The schema comes from migrations, never from synchronize: that's how it works in production too.
                synchronize: false,
                migrationsRun: true,
                migrations: [__dirname + '/database/migrations/*.js'],
              }),
            ]
          : []),
        OrdersModule.register(storage),
      ],
      controllers: [CatalogController],
    };
  }
}
