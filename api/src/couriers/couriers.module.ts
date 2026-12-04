import { Module } from '@nestjs/common';
import { COURIERS } from './courier';
import { CouriersService } from './couriers.service';
import { DeskPointCourier } from './desk-point.courier';
import { FastExpressCourier } from './fast-express.courier';

/** Adding a courier = writing its adapter and adding it to this list. Nothing else changes. */
@Module({
  providers: [
    { provide: COURIERS, useValue: [new FastExpressCourier(), new DeskPointCourier()] },
    CouriersService,
  ],
  exports: [CouriersService],
})
export class CouriersModule {}
