import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { OrderView, QuoteResponse } from '@wassit/shared';
import type { Response } from 'express';
import { ChangeStatusDto, CreateOrderDto, ListOrdersQueryDto, QuoteQueryDto } from './dto/order.dto';
import { toView } from './order';
import { OrdersService } from './orders.service';

/**
 * HTTP only: read the request, call the service, shape the answer.
 * No business rule here.
 *
 * Note: the merchant routes (list / change status) have no login in this
 * demo. In a real app they sit behind an auth guard (JWT + the merchant's
 * own store), while the public routes (quote / place) get rate limits.
 */
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('quotes')
  quote(@Query() query: QuoteQueryDto): QuoteResponse {
    return this.orders.quote(query);
  }

  /** 201 for a new order, 200 when a double click returns the existing one. */
  @Post('orders')
  async place(@Body() body: CreateOrderDto, @Res({ passthrough: true }) res: Response): Promise<OrderView> {
    const { order, created } = await this.orders.place(body);
    res.status(created ? 201 : 200);
    return toView(order);
  }

  @Get('orders')
  async list(@Query() query: ListOrdersQueryDto): Promise<OrderView[]> {
    return (await this.orders.list(query.status)).map(toView);
  }

  @Get('orders/:id')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return toView(await this.orders.get(id));
  }

  @Patch('orders/:id/status')
  @HttpCode(200)
  async changeStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: ChangeStatusDto): Promise<OrderView> {
    return toView(await this.orders.changeStatus(id, body.status));
  }
}
