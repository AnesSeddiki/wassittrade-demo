import { ORDER_STATUSES, WILAYAS, type CreateOrderInput, type DeliveryType, type OrderStatus } from '@wassit/shared';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

/**
 * The request bodies, checked by Nest's ValidationPipe BEFORE the service
 * runs: wrong types, missing fields and unknown fields are refused with a
 * 400. The service then only checks business rules (phone format, couriers,
 * fake orders), not "is this a number".
 */
export class CreateOrderDto implements CreateOrderInput {
  @IsString()
  @Length(1, 64)
  productId!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  quantity!: number;

  @IsString()
  @Length(2, 100)
  customerName!: string;

  /** Loose here (any 9–20 characters); the exact Algerian format is checked by normalizeAlgerianPhone. */
  @IsString()
  @Length(9, 20)
  phone!: string;

  @IsInt()
  @Min(1)
  @Max(WILAYAS.length)
  wilayaCode!: number;

  @IsString()
  @Length(3, 300)
  address!: string;

  @IsIn(['home', 'desk'])
  deliveryType!: DeliveryType;
}

export class ChangeStatusDto {
  @IsIn(ORDER_STATUSES)
  status!: OrderStatus;
}

/** Query strings are always text: @Type turns "16" into 16 before the checks. */
export class QuoteQueryDto {
  @IsString()
  productId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  quantity!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(WILAYAS.length)
  wilayaCode!: number;

  @IsIn(['home', 'desk'])
  deliveryType!: DeliveryType;
}

export class ListOrdersQueryDto {
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;
}
