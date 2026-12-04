import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';

/**
 * The real app (same validation, same error filter as production), called
 * over HTTP. Storage is in-memory: no database needed to run the tests.
 */
describe('orders API (end to end)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register('')] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const body = {
    productId: 'kids-scooter',
    quantity: 1,
    customerName: 'Yacine K.',
    phone: '0551 11 22 33',
    wilayaCode: 31,
    address: 'Hai Es Salam, Oran',
    deliveryType: 'desk',
  };

  it('GET /api/quotes gives delivery options, cheapest first', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/quotes')
      .query({ productId: 'kids-scooter', quantity: 2, wilayaCode: 31, deliveryType: 'desk' })
      .expect(200);
    expect(res.body).toEqual({
      subtotal: 9800,
      quotes: [
        { courierId: 'desk-point', courierName: 'Desk Point', price: 350 },
        { courierId: 'fast-express', courierName: 'Fast Express', price: 450 },
      ],
    });
  });

  it('POST /api/orders → 201, then the same order again → 200 with the same id', async () => {
    const first = await request(app.getHttpServer()).post('/api/orders').send(body).expect(201);
    expect(first.body).toMatchObject({ status: 'new', total: 4900 + 350, courierId: 'desk-point', phone: '0551112233' });
    const again = await request(app.getHttpServer()).post('/api/orders').send(body).expect(200);
    expect(again.body.id).toBe(first.body.id);
  });

  it('refuses invalid input with one error shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/orders')
      .send({ ...body, quantity: 0, total: 1 }) // quantity too small + a field the client must not send
      .expect(400);
    expect(res.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
    expect(res.body.message).toContain('total should not exist');

    const phone = await request(app.getHttpServer()).post('/api/orders').send({ ...body, phone: '0123456789' }).expect(400);
    expect(phone.body.code).toBe('INVALID_PHONE');
  });

  it('PATCH /api/orders/:id/status walks the pipeline and refuses illegal moves', async () => {
    const placed = await request(app.getHttpServer())
      .post('/api/orders')
      .send({ ...body, phone: '0770000001' })
      .expect(201);
    const id = placed.body.id;

    await request(app.getHttpServer()).patch(`/api/orders/${id}/status`).send({ status: 'delivered' }).expect(409);
    await request(app.getHttpServer()).patch(`/api/orders/${id}/status`).send({ status: 'confirmed' }).expect(200);
    const shipped = await request(app.getHttpServer()).patch(`/api/orders/${id}/status`).send({ status: 'shipped' }).expect(200);
    expect(shipped.body.trackingNumber).toMatch(/^DP31\d{7}$/);

    const list = await request(app.getHttpServer()).get('/api/orders').query({ status: 'shipped' }).expect(200);
    expect(list.body.map((o: { id: string }) => o.id)).toEqual([id]);
  });
});
