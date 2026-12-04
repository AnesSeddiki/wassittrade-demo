import { Controller, Get } from '@nestjs/common';
import type { Product } from '@wassit/shared';
import { listProducts } from './catalog';

@Controller('products')
export class CatalogController {
  @Get()
  list(): readonly Product[] {
    return listProducts();
  }
}
