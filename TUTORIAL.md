# Tutorial: building the cash-on-delivery order pipeline, step by step

This guide walks through the whole repository in the order it was built. Each step explains **what** the code does, **why** it is written that way, and shows the code. Read it with the project open next to it, and run the tests after each part.

**Contents**

0. [The big picture](#0-the-big-picture)
1. [The repository: one repo, three packages](#1-the-repository-one-repo-three-packages)
2. [The shared domain](#2-the-shared-domain)
3. [API skeleton: main, setup, AppModule](#3-api-skeleton-main-setup-appmodule)
4. [One error format for the whole API](#4-one-error-format-for-the-whole-api)
5. [The catalogue: prices live on the server](#5-the-catalogue-prices-live-on-the-server)
6. [Couriers: the adapter pattern](#6-couriers-the-adapter-pattern)
7. [The fake-order guard: a pure function](#7-the-fake-order-guard-a-pure-function)
8. [Storage: a repository port with two implementations](#8-storage-a-repository-port-with-two-implementations)
9. [Validating requests with DTOs](#9-validating-requests-with-dtos)
10. [The service: the pipeline itself](#10-the-service-the-pipeline-itself)
11. [The controller: HTTP only](#11-the-controller-http-only)
12. [Wiring it together: a dynamic module](#12-wiring-it-together-a-dynamic-module)
13. [Testing: unit, service and end-to-end](#13-testing-unit-service-and-end-to-end)
14. [The React app](#14-the-react-app)
15. [CI and Docker](#15-ci-and-docker)
16. [Practice: exercises and interview questions](#16-practice-exercises-and-interview-questions)

---

## 0. The big picture

In Algeria, most online orders are **cash on delivery (COD)**: nobody pays online, the courier collects the money at the door. That changes what an order system must care about:

- **The total must be clear before ordering** (product + delivery), or the customer refuses the parcel.
- **Fake and duplicate orders cost real money**: the merchant pays the courier for a parcel nobody accepts.
- **An order goes through steps**: the merchant first calls the customer to confirm, then ships, then the courier delivers (or brings it back).

The flow we build:

```
customer                    API                                   merchant
────────                    ───                                   ────────
picks product, wilaya  ──►  GET /quotes      → couriers' prices
fills the form         ──►  POST /orders     → checks, price, save   (status: new)
                                                                   ◄── calls the customer
                            PATCH status     → confirmed            ◄── "Confirmer"
                            PATCH status     → courier → tracking   ◄── "Expédier"   (shipped)
                            PATCH status     → delivered / returned
```

Three packages:

| Package | Role |
|---|---|
| `shared/` | The rules both sides need: statuses, allowed moves, phone format, wilayas, the JSON shapes |
| `api/` | NestJS: validation, business rules, couriers, storage |
| `web/` | React: the order form and the merchant board |

---

## 1. The repository: one repo, three packages

We use **npm workspaces**: one `package.json` at the root lists the packages, and `npm install` installs all of them at once and links them together. That is how `api` and `web` can `import ... from '@wassit/shared'` without publishing anything.

`package.json` (root):

```json
{
  "name": "wassittrade-demo",
  "private": true,
  "workspaces": ["shared", "api", "web"],
  "scripts": {
    "build:shared": "npm run build -w shared",
    "dev:api": "npm run build:shared && npm run start:dev -w api",
    "dev:web": "npm run dev -w web",
    "test": "npm run build:shared && npm test -w api && npm test -w web",
    "typecheck": "npm run build:shared && npm run typecheck -w api && npm run typecheck -w web",
    "build": "npm run build:shared && npm run build -w api && npm run build -w web"
  }
}
```

`-w api` means "run this script in the `api` workspace".

**How each side reads `shared`:**

- The **API** runs on Node.js, which runs JavaScript, so `shared` is compiled to `shared/dist` (CommonJS) and the API imports that. That is why most scripts start with `build:shared`.
- The **web app** is bundled by Vite, which understands TypeScript. So we point it straight at `shared/src` (see step 14): an edit in `shared` shows up instantly in the browser.
- The **API tests** (Jest) do the same with a `moduleNameMapper`, so tests always run on the latest source.

> **Try it:** `npm install`, then `npm run typecheck`.

---

## 2. The shared domain

### 2.1 The order state machine

A **state machine** is a list of states plus the moves allowed between them. Writing it as one table means the rule exists in exactly one place.

`shared/src/order-status.ts`:

```ts
export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: [],
  cancelled: [],
  returned: [],
};

export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}
```

Things to notice:

- `as const` makes the array **read-only and literal**: TypeScript knows its items are exactly `'new' | 'confirmed' | …`, not just `string`.
- `(typeof ORDER_STATUSES)[number]` turns that array into a **type**. Add a status to the array and the type follows; there is no second list to forget.
- `Record<OrderStatus, …>` forces the table to have an entry for **every** status. Add a status and forget its row → compile error.
- `shipped` can't go to `cancelled`: once the courier has the parcel, it can only come back as `returned`. That's a real business rule written as data.

Who uses it: the **API** refuses illegal moves with `canTransition`; the **web app** shows only the buttons from `nextStatuses`.

### 2.2 Phone numbers

Customers type the same number many ways. If we stored them as typed, `0661 23 45 67` and `+213661234567` would look like two people, and the fake-order rule (step 7) could be dodged with a space.

`shared/src/phone.ts`:

```ts
export function normalizeAlgerianPhone(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, '');          // drop spaces, dots, dashes, brackets
  const local = digits.replace(/^(?:\+213|00213)/, '0');   // +213 / 00213 → 0
  return /^0[567]\d{8}$/.test(local) ? local : null;       // 05/06/07 + 8 digits
}
```

It **returns** the clean form or `null` (instead of throwing): the caller decides what "invalid" means (the form shows a hint, the API answers 400).

### 2.3 Wilayas

`shared/src/wilayas.ts` lists the 58 wilayas by code, so the form's dropdown and the API's checks use the same list:

```ts
export const WILAYAS: readonly { code: number; name: string }[] = [
  'Adrar', 'Chlef', 'Laghouat', /* … */ 'El Meniaa',
].map((name, i) => ({ code: i + 1, name }));

export function wilayaName(code: number): string {
  return WILAYAS[code - 1]?.name ?? `#${code}`;
}
```

### 2.4 The API types

`shared/src/api-types.ts` describes the JSON that travels over HTTP. The API returns these shapes, the web app reads them:

```ts
export type DeliveryType = 'home' | 'desk';

export interface CreateOrderInput {
  productId: string;
  quantity: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  address: string;
  deliveryType: DeliveryType;
}

export interface OrderView {
  id: string;
  reference: string;
  // … every field the API returns …
  status: OrderStatus;
  trackingNumber: string | null;
  createdAt: string; // ISO date: JSON has no Date type
}

export interface ApiError {
  statusCode: number;
  code: string;    // stable, for code:   "INVALID_PHONE"
  message: string; // readable, for humans
}
```

Notice: `CreateOrderInput` has **no price and no total**. The client never decides money (step 5).

> **Check:** `api/test/shared-domain.spec.ts` tests all of this. Run `npm test -w api`.

---

## 3. API skeleton: main, setup, AppModule

NestJS organises an app in **modules** (groups of related code), **controllers** (HTTP routes), and **providers** (services and anything else that can be injected).

**Dependency injection** means a class *asks* for what it needs in its constructor, and Nest *creates and passes* it. The class never does `new Something()` itself, so a test can pass a fake instead.

`api/src/setup.ts`: the app-wide settings, in one function:

```ts
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');                 // every route starts with /api
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,              // drop properties the DTO doesn't declare…
      forbidNonWhitelisted: true,   // …and refuse the request if there were any
      transform: true,              // build real DTO instances ("16" → 16 where @Type says so)
    }),
  );
  app.useGlobalFilters(new DomainErrorFilter());
}
```

Why a separate function? `main.ts` **and** the end-to-end tests call it, so the tests run the exact same validation and error handling as production.

`api/src/main.ts`:

```ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule.register());
  configureApp(app);
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:5180' });
  const port = Number(process.env.PORT ?? 3020);
  await app.listen(port);
}
void bootstrap();
```

`api/src/app.module.ts`: chooses the storage at start-up:

```ts
@Module({})
export class AppModule {
  static register(databaseUrl = process.env.DATABASE_URL): DynamicModule {
    const storage: Storage = databaseUrl ? 'postgres' : 'memory';
    return {
      module: AppModule,
      imports: [
        ...(databaseUrl
          ? [TypeOrmModule.forRoot({
              type: 'postgres',
              url: databaseUrl,
              entities: [OrderEntity],
              synchronize: false,   // the schema comes from migrations, never auto-generated
              migrationsRun: true,  // apply pending migrations on start
              migrations: [__dirname + '/database/migrations/*.js'],
            })]
          : []),
        OrdersModule.register(storage),
      ],
      controllers: [CatalogController],
    };
  }
}
```

A **dynamic module** (`static register(...)` returning a `DynamicModule`) is a module whose content depends on arguments. Here: "Postgres if there's a `DATABASE_URL`, memory otherwise". A reviewer can run the demo with zero setup.

`synchronize: false` matters: `synchronize: true` lets TypeORM change tables by itself, which can drop columns in production. Real projects change the schema with **migrations** (step 8.4).

---

## 4. One error format for the whole API

**Goal:** every error the API returns looks the same: `{ statusCode, code, message }`. The front end can then react to `code` (`INVALID_PHONE` → highlight the phone field) without parsing sentences.

### 4.1 DomainError

`api/src/common/domain-error.ts`:

```ts
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
  }
}

export const notFound      = (code: string, message: string) => new DomainError(code, message, 404);
export const invalid       = (code: string, message: string) => new DomainError(code, message, 400);
export const conflict      = (code: string, message: string) => new DomainError(code, message, 409);
export const unprocessable = (code: string, message: string) => new DomainError(code, message, 422);
export const tooMany       = (code: string, message: string) => new DomainError(code, message, 429);
```

The **service** throws `DomainError`, not Nest's `HttpException`. The business code never "talks HTTP", so the same service could run inside a background worker or a CLI.

`readonly code: string` in the constructor is a TypeScript shortcut: it declares the property and assigns it in one line.

### 4.2 The filter

An **exception filter** catches errors thrown anywhere during a request and decides the response.

`api/src/common/domain-error.filter.ts`:

```ts
@Catch() // no argument = catch everything
export class DomainErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(error);
    if (body.statusCode >= 500) this.logger.error(error instanceof Error ? error.stack : String(error));
    res.status(body.statusCode).json(body);
  }

  private toApiError(error: unknown): ApiError {
    if (error instanceof DomainError) {                    // a business rule said no
      return { statusCode: error.httpStatus, code: error.code, message: error.message };
    }
    if (error instanceof HttpException) {                  // Nest's own errors (e.g. validation)
      const status = error.getStatus();
      const response = error.getResponse() as string | { message?: string | string[] };
      const raw = typeof response === 'string' ? response : response.message;
      const message = Array.isArray(raw) ? raw.join('; ') : (raw ?? error.message);
      return { statusCode: status, code: status === 400 ? 'VALIDATION_FAILED' : 'HTTP_ERROR', message };
    }
    return { statusCode: 500, code: 'INTERNAL', message: 'Something went wrong on our side.' };
  }
}
```

The last line matters for security: an unexpected crash is **logged on the server** with its stack, but the client only gets a neutral message. Internal details (SQL, file paths) never leak.

---

## 5. The catalogue: prices live on the server

`api/src/catalog/catalog.ts`:

```ts
const PRODUCTS: readonly Product[] = [
  { id: 'baby-walker', name: 'Trotteur musical 3-en-1', price: 6500, imageUrl: '/products/baby-walker.svg' },
  { id: 'kids-scooter', name: 'Trottinette enfant lumineuse', price: 4900, imageUrl: '/products/kids-scooter.svg' },
  { id: 'lunch-box', name: 'Boîte à goûter isotherme', price: 1800, imageUrl: '/products/lunch-box.svg' },
];

export function findProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}
```

A fixed list keeps the demo focused on orders. The important rule is **where the price comes from**: the order only contains a `productId`, and the server looks up the price. If the client could send a price, anyone could edit the request in the browser and order at 1 DA.

Money is stored as **integer dinars**. Floating-point numbers can't represent some decimals exactly (`0.1 + 0.2 = 0.30000000000000004`), which is why money is never stored as a float.

---

## 6. Couriers: the adapter pattern

Every real delivery company has its own API, login and quirks. If the order code called each one directly, every new courier would mean editing the order code. Instead:

1. Define **one interface**: what the order pipeline needs from *any* courier.
2. Write one **adapter** per courier that hides its quirks behind that interface.

This is the **adapter / strategy pattern** (also called "ports and adapters").

### 6.1 The interface

`api/src/couriers/courier.ts`:

```ts
export interface CourierAdapter {
  readonly id: string;
  readonly name: string;
  /** Delivery price in DA, or null when this courier doesn't serve that wilaya / delivery type. */
  quote(wilayaCode: number, deliveryType: DeliveryType): number | null;
  /** Hands the parcel to the courier; returns its tracking number. */
  createParcel(parcel: ParcelRequest): Promise<{ trackingNumber: string }>;
}

export const COURIERS = Symbol('COURIERS');
```

Why `COURIERS = Symbol(...)`? TypeScript interfaces **disappear** when compiled, so Nest can't use an interface to find what to inject. A `Symbol` is a unique runtime value that serves as the "name" of the dependency.

### 6.2 Two adapters

`api/src/couriers/fast-express.courier.ts` (home + desk, three price zones):

```ts
export class FastExpressCourier implements CourierAdapter {
  readonly id = 'fast-express';
  readonly name = 'Fast Express';

  quote(wilayaCode: number, deliveryType: DeliveryType): number | null {
    if (NOT_SERVED.has(wilayaCode)) return null;
    if (CENTER.has(wilayaCode)) return deliveryType === 'home' ? 400 : 300;
    if (SOUTH_WILAYAS.has(wilayaCode)) return deliveryType === 'home' ? 1100 : 750;
    return deliveryType === 'home' ? 600 : 450;
  }

  async createParcel(parcel: ParcelRequest): Promise<{ trackingNumber: string }> {
    return { trackingNumber: `FE-${parcel.wilayaCode}-${randomInt(100000, 999999)}` };
  }
}
```

`api/src/couriers/desk-point.courier.ts` (desk only, flat price):

```ts
quote(wilayaCode: number, deliveryType: DeliveryType): number | null {
  if (deliveryType === 'home') return null;
  return SOUTH_WILAYAS.has(wilayaCode) ? 650 : 350;
}
```

Both are **simulated**: in a real app, `createParcel` would make an HTTP call. The interface doesn't change either way.

`Set.has()` is used for the zones because looking up a value in a `Set` is instant, while `array.includes()` scans the whole list.

### 6.3 The service that compares them

`api/src/couriers/couriers.service.ts`:

```ts
@Injectable()
export class CouriersService {
  constructor(@Inject(COURIERS) private readonly couriers: readonly CourierAdapter[]) {}

  quotes(wilayaCode: number, deliveryType: DeliveryType): DeliveryQuote[] {
    const quotes: DeliveryQuote[] = [];
    for (const courier of this.couriers) {
      const price = courier.quote(wilayaCode, deliveryType);
      if (price !== null) quotes.push({ courierId: courier.id, courierName: courier.name, price });
    }
    return quotes.sort((a, b) => a.price - b.price); // cheapest first
  }

  best(wilayaCode: number, deliveryType: DeliveryType): DeliveryQuote | null {
    return this.quotes(wilayaCode, deliveryType)[0] ?? null;
  }
}
```

`price !== null` (not `if (price)`) matters: a courier offering free delivery returns `0`, which is "falsy" in JavaScript, and `if (price)` would wrongly skip it.

### 6.4 The module

`api/src/couriers/couriers.module.ts`:

```ts
@Module({
  providers: [
    { provide: COURIERS, useValue: [new FastExpressCourier(), new DeskPointCourier()] },
    CouriersService,
  ],
  exports: [CouriersService],
})
export class CouriersModule {}
```

**Adding a courier = writing its class and adding it to this array.** Nothing else in the project changes. That sentence is the whole point of the pattern; it's a good one to say in an interview.

---

## 7. The fake-order guard: a pure function

Two cheap rules stop the most common bad orders **before** anything is saved:

1. **Double click:** same phone + same product within 2 minutes, still `new` → return the **first** order instead of creating a second one.
2. **Spam:** a 4th order from one phone within 10 minutes → refuse (HTTP 429, "Too Many Requests").

`api/src/orders/fraud-guard.ts`:

```ts
export const GUARD_RULES = {
  duplicateWindowMs: 2 * 60_000,
  maxOrdersPerPhone: 3,
  rateWindowMs: 10 * 60_000,
} as const;

export type GuardDecision =
  | { kind: 'accept' }
  | { kind: 'duplicate'; existingOrderId: string }
  | { kind: 'reject'; reason: 'TOO_MANY_ORDERS' };

export function assessNewOrder(recent: readonly RecentOrder[], productId: string, now: Date): GuardDecision {
  const t = now.getTime();
  const duplicate = recent.find(
    (o) => o.productId === productId && o.status === 'new' && t - o.createdAt.getTime() <= GUARD_RULES.duplicateWindowMs,
  );
  if (duplicate) return { kind: 'duplicate', existingOrderId: duplicate.id };

  const inWindow = recent.filter((o) => t - o.createdAt.getTime() <= GUARD_RULES.rateWindowMs);
  if (inWindow.length >= GUARD_RULES.maxOrdersPerPhone) return { kind: 'reject', reason: 'TOO_MANY_ORDERS' };

  return { kind: 'accept' };
}
```

Three ideas here:

- **Pure function:** the result depends only on its arguments. No database, no `new Date()` inside. Testing it is just "give data, check the answer" (step 13.1).
- **Discriminated union** (`GuardDecision`): each case has a `kind`. When the service checks `decision.kind === 'duplicate'`, TypeScript *knows* `existingOrderId` exists. You can't read a field that doesn't exist for that case.
- **Idempotency:** sending the same request twice has the same effect as sending it once. Customers on slow 3G double-tap; the merchant must not ship two parcels.

`2 * 60_000`: the `_` is a digit separator, so it's easier to read than `120000`.

---

## 8. Storage: a repository port with two implementations

### 8.1 The port

A **repository** is the object that saves and loads data. We describe **what** the service needs, not **how** it's stored.

`api/src/orders/storage/orders.repository.ts`:

```ts
export abstract class OrdersRepository {
  abstract save(order: Order): Promise<Order>;
  abstract findById(id: string): Promise<Order | null>;
  abstract list(filter: { status?: OrderStatus; limit: number }): Promise<Order[]>;
  abstract findByPhoneSince(phone: string, since: Date): Promise<Order[]>;
}
```

Why an **abstract class** and not an interface? Same reason as the `Symbol` in step 6: interfaces vanish at runtime. An abstract class still exists after compiling, so Nest can use it as the injection token. The service just writes `constructor(private readonly orders: OrdersRepository)`.

### 8.2 In memory

`api/src/orders/storage/in-memory-orders.repository.ts`:

```ts
@Injectable()
export class InMemoryOrdersRepository extends OrdersRepository {
  private readonly orders = new Map<string, Order>();

  async save(order: Order): Promise<Order> {
    this.orders.set(order.id, structuredClone(order));
    return structuredClone(order);
  }

  async findByPhoneSince(phone: string, since: Date): Promise<Order[]> {
    return [...this.orders.values()]
      .filter((o) => o.phone === phone && o.createdAt >= since)
      .map((o) => structuredClone(o));
  }
  // findById, list: same idea
}
```

`structuredClone` makes a **deep copy**. Without it, the service could change an object it got from the repository and silently change the "stored" data too, which a real database would never do. Copies make the fake behave like the real thing.

### 8.3 PostgreSQL with TypeORM

An **entity** maps a class to a table. `api/src/orders/storage/order.entity.ts` (excerpt):

```ts
@Entity('orders')
@Index('IDX_orders_phone_created', ['phone', 'createdAt'])
@Index('IDX_orders_status_created', ['status', 'createdAt'])
export class OrderEntity implements Order {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'integer' })
  total!: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history!: { status: OrderStatus; at: string }[];

  @Column({ type: 'timestamptz' })
  createdAt!: Date;
  // …
}
```

- `implements Order` makes the compiler check that the table has every field the service uses.
- **Indexes** match the queries: "this phone's recent orders" (fraud guard) and "newest orders by status" (merchant board). Without an index, the database reads every row.
- `history` is `jsonb`: a small list stored inside the row. A separate table would also work; for a short, append-only log read together with its order, one column is simpler.

`api/src/orders/storage/typeorm-orders.repository.ts`:

```ts
@Injectable()
export class TypeOrmOrdersRepository extends OrdersRepository {
  constructor(@InjectRepository(OrderEntity) private readonly repo: Repository<OrderEntity>) {
    super();
  }

  findByPhoneSince(phone: string, since: Date): Promise<Order[]> {
    return this.repo.find({ where: { phone, createdAt: MoreThanOrEqual(since) } });
  }
  // save, findById, list…
}
```

### 8.4 The migration

A **migration** is a versioned script that changes the database schema. It runs once, in order, and is committed with the code, so every environment ends up with the same tables.

`api/src/database/migrations/1733300000000-CreateOrders.ts` (excerpt):

```ts
export class CreateOrders1733300000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "orders" (
        "id"         uuid PRIMARY KEY,
        "quantity"   integer  NOT NULL CHECK ("quantity" BETWEEN 1 AND 10),
        "wilayaCode" smallint NOT NULL CHECK ("wilayaCode" BETWEEN 1 AND 58),
        "total"      integer  NOT NULL CHECK ("total" >= 0),
        "status"     varchar(16) NOT NULL
          CHECK ("status" IN ('new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned')),
        …
      )`);
    await q.query(`CREATE INDEX "IDX_orders_phone_created" ON "orders" ("phone", "createdAt")`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "orders"`);
  }
}
```

`CHECK` constraints are the **last line of defence**: even if a bug in the code lets a negative total or wilaya 99 through, the database refuses it. `down()` undoes `up()`, so a bad deploy can be rolled back.

---

## 9. Validating requests with DTOs

A **DTO** (Data Transfer Object) is a class describing what a request may contain. With `class-validator` decorators and the global `ValidationPipe` (step 3), Nest checks every request **before** the controller runs.

`api/src/orders/dto/order.dto.ts`:

```ts
export class CreateOrderDto implements CreateOrderInput {
  @IsString() @Length(1, 64)
  productId!: string;

  @IsInt() @Min(1) @Max(10)
  quantity!: number;

  @IsString() @Length(2, 100)
  customerName!: string;

  @IsString() @Length(9, 20)           // loose: the exact format is checked by normalizeAlgerianPhone
  phone!: string;

  @IsInt() @Min(1) @Max(WILAYAS.length)
  wilayaCode!: number;

  @IsString() @Length(3, 300)
  address!: string;

  @IsIn(['home', 'desk'])
  deliveryType!: DeliveryType;
}

export class QuoteQueryDto {
  @Type(() => Number)                  // query strings are text: "16" → 16
  @IsInt() @Min(1) @Max(WILAYAS.length)
  wilayaCode!: number;
  // …
}
```

- `implements CreateOrderInput`: the DTO must match the shared type. If `shared` gets a new field, this class stops compiling until it's validated too.
- With `forbidNonWhitelisted`, a request carrying `"total": 1` is **refused**, not just ignored. The e2e test checks exactly this.
- **Split of responsibilities:** the DTO checks *shape* ("is it a number from 1 to 10"); the service checks *business rules* ("is this a real Algerian mobile", "does a courier serve it").

The `!` after property names tells TypeScript "this is set from outside" (by the validation pipe), so it doesn't demand a constructor.

---

## 10. The service: the pipeline itself

`api/src/orders/orders.service.ts` holds the business rules. It gets three dependencies, all injected:

```ts
@Injectable()
export class OrdersService {
  constructor(
    private readonly orders: OrdersRepository,  // storage (Postgres or memory)
    private readonly couriers: CouriersService, // prices + parcels
    private readonly clock: Clock,              // "now", replaceable in tests
  ) {}
```

### 10.1 The clock

`api/src/common/clock.ts`:

```ts
export abstract class Clock {
  abstract now(): Date;
}
export class SystemClock extends Clock {
  now(): Date { return new Date(); }
}
```

Calling `new Date()` directly would make time-based rules impossible to test without waiting 10 real minutes. Injecting the clock lets a test move time by hand.

### 10.2 Placing an order

```ts
async place(input: CreateOrderDto): Promise<{ order: Order; created: boolean }> {
  const product = findProduct(input.productId);
  if (!product) throw notFound('PRODUCT_NOT_FOUND', 'This product does not exist.');

  const phone = normalizeAlgerianPhone(input.phone);
  if (!phone) throw invalid('INVALID_PHONE', 'Enter an Algerian mobile number (05, 06 or 07 followed by 8 digits).');

  const now = this.clock.now();
  const recent = await this.orders.findByPhoneSince(phone, new Date(now.getTime() - GUARD_RULES.rateWindowMs));
  const decision = assessNewOrder(recent, product.id, now);
  if (decision.kind === 'duplicate') {
    const existing = await this.orders.findById(decision.existingOrderId);
    if (existing) return { order: existing, created: false };
  }
  if (decision.kind === 'reject') {
    throw tooMany('TOO_MANY_ORDERS', 'Too many orders from this phone number. Please try again later.');
  }

  const delivery = this.couriers.best(input.wilayaCode, input.deliveryType);
  if (!delivery) throw unprocessable('NO_COURIER', 'No delivery available to this wilaya with this delivery type.');

  const id = randomUUID();
  const subtotal = product.price * input.quantity;
  const order: Order = {
    id,
    reference: referenceFor(id),
    unitPrice: product.price,            // from the catalogue, not from the request
    phone,                               // the normalized form
    courierId: delivery.courierId,
    deliveryPrice: delivery.price,
    total: subtotal + delivery.price,
    status: 'new',
    trackingNumber: null,
    history: [{ status: 'new', at: now.toISOString() }],
    // … the other fields from the input …
  };
  return { order: await this.orders.save(order), created: true };
}
```

Read it top to bottom; each line is one rule, in the order a careful person would check them:

1. Does the product exist? Take **its** price.
2. Is the phone a real Algerian mobile? Use its **clean** form from now on.
3. Fake-order guard: same order again → return the first one; spam → 429.
4. Which courier is cheapest **right now**? None → 422 ("I understood you, but I can't do it").
5. Build the order, compute the total **on the server**, start the history, save.

`created: false` lets the controller answer **200** (existing) instead of **201** (created) for a double click.

### 10.3 Moving an order along

```ts
async changeStatus(id: string, to: OrderStatus): Promise<Order> {
  const order = await this.get(id);
  if (!canTransition(order.status, to)) {
    throw conflict('INVALID_TRANSITION', `An order that is "${order.status}" can't become "${to}".`);
  }

  if (to === 'shipped') {
    const courier = this.couriers.get(order.courierId);
    if (!courier) throw unprocessable('COURIER_UNAVAILABLE', 'The courier of this order is no longer available.');
    const { trackingNumber } = await courier.createParcel({ /* … */ amountToCollect: order.total });
    order.trackingNumber = trackingNumber;
  }

  const now = this.clock.now();
  order.status = to;
  order.updatedAt = now;
  order.history = [...order.history, { status: to, at: now.toISOString() }];
  return this.orders.save(order);
}
```

**The order of operations is deliberate:** call the courier **first**, save **after**. If the courier's API is down, `createParcel` throws, nothing is saved, and the order stays `confirmed` so the merchant can retry. The opposite order (save "shipped", then call the courier) could leave an order marked shipped with no parcel. A test proves this (step 13.2).

`409 Conflict` is the right status for "this request conflicts with the current state of the resource".

---

## 11. The controller: HTTP only

`api/src/orders/orders.controller.ts`: no business rule here, only "read the request, call the service, shape the answer":

```ts
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('quotes')
  quote(@Query() query: QuoteQueryDto): QuoteResponse {
    return this.orders.quote(query);
  }

  @Post('orders')
  async place(@Body() body: CreateOrderDto, @Res({ passthrough: true }) res: Response): Promise<OrderView> {
    const { order, created } = await this.orders.place(body);
    res.status(created ? 201 : 200);
    return toView(order);
  }

  @Patch('orders/:id/status')
  @HttpCode(200)
  async changeStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: ChangeStatusDto): Promise<OrderView> {
    return toView(await this.orders.changeStatus(id, body.status));
  }
}
```

- `@Query()`, `@Body()`, `@Param()` pull data from the request; the DTO type triggers validation.
- `ParseUUIDPipe` refuses `/orders/abc` with a 400 before the database is touched.
- `@Res({ passthrough: true })` lets us set the status code **and** still return a value normally.
- `toView()` (in `order.ts`) is the **one place** that decides the response shape: it turns `Date` into ISO strings and returns exactly the `OrderView` fields. Internal fields never leak by accident.

---

## 12. Wiring it together: a dynamic module

`api/src/orders/orders.module.ts`:

```ts
@Module({})
export class OrdersModule {
  static register(storage: Storage): DynamicModule {
    const repository: Provider =
      storage === 'postgres'
        ? { provide: OrdersRepository, useClass: TypeOrmOrdersRepository }
        : { provide: OrdersRepository, useClass: InMemoryOrdersRepository };
    return {
      module: OrdersModule,
      imports: [CouriersModule, ...(storage === 'postgres' ? [TypeOrmModule.forFeature([OrderEntity])] : [])],
      controllers: [OrdersController],
      providers: [OrdersService, repository, { provide: Clock, useClass: SystemClock }],
    };
  }
}
```

`{ provide: OrdersRepository, useClass: … }` reads: "when someone asks for an `OrdersRepository`, give them an instance of *this* class". The service asks for the abstract class and never learns which one it got. That one line is how we swap Postgres for memory.

---

## 13. Testing: unit, service and end-to-end

Run everything with `npm test` at the root (33 API tests, 5 web tests).

### 13.1 Unit test of a pure function

`api/src/orders/fraud-guard.spec.ts`:

```ts
const now = new Date('2026-12-04T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

it('turns a double click into the first order', () => {
  expect(assessNewOrder([order()], 'baby-walker', now)).toEqual({ kind: 'duplicate', existingOrderId: 'o1' });
});

it('refuses the 4th order from one phone in 10 minutes', () => {
  const three = [1, 2, 3].map((i) => order({ id: `o${i}`, productId: `p${i}`, createdAt: minutesAgo(3 + i) }));
  expect(assessNewOrder(three, 'baby-walker', now)).toEqual({ kind: 'reject', reason: 'TOO_MANY_ORDERS' });
});
```

No setup, no mocks: data in, answer out. That's the payoff of keeping it pure.

### 13.2 Service tests with fakes

`api/src/orders/orders.service.spec.ts` builds the real service with an in-memory repository and a **fake clock**:

```ts
class FakeClock extends Clock {
  constructor(private t = new Date('2026-12-04T12:00:00Z')) { super(); }
  now() { return new Date(this.t); }
  advanceMinutes(m: number) { this.t = new Date(this.t.getTime() + m * 60_000); }
}

it('blocks a 4th order from one phone within 10 minutes, then lets it through later', async () => {
  const { service, clock } = setup();
  for (const productId of ['baby-walker', 'kids-scooter', 'lunch-box']) {
    await service.place(input({ productId }));
    clock.advanceMinutes(3);
  }
  expect(await codeOf(() => service.place(input({ quantity: 1 })))).toBe('TOO_MANY_ORDERS');
  clock.advanceMinutes(10);                                   // 10 "minutes" pass instantly
  expect((await service.place(input({ quantity: 1 }))).created).toBe(true);
});
```

And the "courier is down" case, with a fake courier that always fails:

```ts
const broken: CourierAdapter = {
  id: 'broken', name: 'Broken',
  quote: () => 100,
  createParcel: async () => { throw new Error('courier API down'); },
};
// …
await expect(service.changeStatus(order.id, 'shipped')).rejects.toThrow('courier API down');
expect((await service.get(order.id)).status).toBe('confirmed'); // nothing half-saved
```

Because the courier is just "something that implements `CourierAdapter`", a failing one is a 5-line object. That's the adapter pattern paying off again.

### 13.3 End-to-end tests over HTTP

`api/test/orders.e2e.spec.ts` starts the **real app** (same `configureApp` as production) and calls it with `supertest`:

```ts
beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register('')] }).compile();
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
});

it('POST /api/orders → 201, then the same order again → 200 with the same id', async () => {
  const first = await request(app.getHttpServer()).post('/api/orders').send(body).expect(201);
  const again = await request(app.getHttpServer()).post('/api/orders').send(body).expect(200);
  expect(again.body.id).toBe(first.body.id);
});

it('refuses invalid input with one error shape', async () => {
  const res = await request(app.getHttpServer())
    .post('/api/orders')
    .send({ ...body, quantity: 0, total: 1 })      // too small + a field the client must not send
    .expect(400);
  expect(res.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  expect(res.body.message).toContain('total should not exist');
});
```

`AppModule.register('')`: an empty database URL means in-memory storage, so these tests need no database.

**The testing pyramid in this repo:** many small fast tests (pure functions), some service tests (several classes together with fakes), a few end-to-end tests (the whole app through HTTP).

---

## 14. The React app

### 14.1 Vite config

`web/vite.config.ts`:

```ts
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@wassit/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  },
  server: {
    port: 5180,
    proxy: { '/api': 'http://localhost:3020' },
  },
});
```

- **alias**: `@wassit/shared` points at the TypeScript source (step 1).
- **proxy**: the app calls `/api/...` on its own address, and Vite forwards it to the API. The code is the same as in production, where both are usually served from one domain.

### 14.2 A typed API client

`web/src/api.ts`: every call goes through one function:

```ts
export class ApiRequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiRequestError(0, 'NETWORK', 'Connexion impossible. Vérifiez votre réseau.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data as Partial<ApiError> | null;
    throw new ApiRequestError(res.status, err?.code ?? 'HTTP_ERROR', err?.message ?? `Erreur ${res.status}`);
  }
  return data as T;
}

export const api = {
  products: () => call<Product[]>('/products'),
  placeOrder: (input: CreateOrderInput) => call<OrderView>('/orders', { method: 'POST', body: JSON.stringify(input) }),
  changeStatus: (id: string, status: OrderStatus) =>
    call<OrderView>(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  // quote, orders…
};
```

- `call<T>` is **generic**: the caller says what type comes back (`OrderView`, `Product[]`), taken from the shared package.
- `fetch` only throws on **network** failure; a 400 or 500 is a "successful" fetch. So we check `res.ok` ourselves and turn the API's error JSON into an `ApiRequestError` with its `code`.
- An `AbortError` (a request we cancelled on purpose, see 14.4) is passed through untouched so callers can ignore it.

### 14.3 Debouncing

`web/src/useDebouncedValue.ts`:

```ts
export function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);   // value changed again before the delay: cancel the timer
  }, [value, ms]);
  return debounced;
}
```

**Debouncing** = wait until the value stops changing before reacting. Pressing "+" five times quickly sends **one** quote request, not five.

The function returned by `useEffect` is the **cleanup**: React runs it before the next effect and when the component disappears.

### 14.4 The order page: live quote without race conditions

`web/src/pages/OrderPage.tsx`, the quote part:

```tsx
const quoteKey = useDebouncedValue(JSON.stringify({ productId, quantity, wilayaCode, deliveryType }), 250);

useEffect(() => {
  const q = JSON.parse(quoteKey);
  if (!q.productId) return;
  const controller = new AbortController();
  setQuote({ status: 'loading' });
  api
    .quote(q, controller.signal)
    .then((data) => setQuote({ status: 'ready', data }))
    .catch((e) => {
      if (!controller.signal.aborted) setQuote({ status: 'error', message: e.message });
    });
  return () => controller.abort();   // a newer request replaces this one
}, [quoteKey]);
```

**The race condition this prevents:** the customer picks Adrar, then Oran. The Adrar request is slow and arrives **after** Oran's. Without cancelling, the screen would show Adrar's price for an Oran order. `AbortController` cancels the old request in the cleanup, so only the latest answer can update the screen.

`JSON.stringify` of the four fields gives one string that changes when any of them changes: one value to debounce instead of four.

The quote state is a **discriminated union**, like the fraud guard:

```ts
type QuoteState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: QuoteResponse }
  | { status: 'error'; message: string };
```

The screen can never show "loading" and an old price at the same time: the state is exactly one of these.

**Same rule on both sides:**

```tsx
const phoneOk = normalizeAlgerianPhone(phone) !== null;   // the API's own function, from shared
```

The customer sees "05, 06 or 07 followed by 8 digits" while typing, and the API still checks again, because anyone can call the API without the form.

### 14.5 The merchant board

`web/src/pages/MerchantBoard.tsx`, the buttons:

```tsx
<div className="actions">
  {nextStatuses(o.status).map((to) => (
    <button key={to} disabled={busyId === o.id} onClick={() => void move(o, to)}>
      {ACTION_LABELS[to]}
    </button>
  ))}
</div>
```

The buttons come straight from the shared state machine. An order "new" shows *Confirmer / Annuler*; "shipped" shows *Marquer livrée / Marquer retournée*. Change the table in `shared`, and the UI follows.

After a move, the updated order replaces the old one in the list:

```tsx
setOrders((list) =>
  list.flatMap((o) => (o.id !== updated.id ? [o] : filter === 'all' || updated.status === filter ? [updated] : [])),
);
```

`flatMap` with `[]` or `[item]` replaces **and** filters in one pass: if the merchant is on the "Nouvelle" tab and confirms an order, it leaves that tab.

`busyId` disables the buttons of the order being updated, so a double click can't send two moves.

### 14.6 Formatting money

`web/src/format.ts`:

```ts
const dinars = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 });

export function formatDA(amount: number): string {
  return `${dinars.format(amount).replace(/\s/g, ' ')} DA`;
}
```

(In the file, the non-breaking space is typed as the character itself, so it looks like a normal space; ` ` above is the same character written so you can see it.)

`Intl.NumberFormat` groups thousands for the locale (`6 500`). Replacing spaces with a **non-breaking space** (` `) stops a price from being split over two lines ("6" at the end of one line, "500 DA" on the next).

---

## 15. CI and Docker

`.github/workflows/ci.yml` runs on every push:

```yaml
steps:
  - uses: actions/checkout@v4
  - uses: actions/setup-node@v4
    with: { node-version: 22, cache: npm }
  - run: npm ci
  - run: npm run typecheck
  - run: npm test
  - run: npm run build
```

`npm ci` (not `npm install`) installs **exactly** what `package-lock.json` says, so CI tests the same versions you tested.

`docker-compose.yml` gives an optional PostgreSQL on port 5433:

```bash
docker compose up -d
DATABASE_URL=postgres://demo:demo@localhost:5433/wassittrade_demo npm run dev:api
```

On start, the API runs the migration and creates the `orders` table.

---

## 16. Practice: exercises and interview questions

### Exercises (in order of difficulty)

1. **Add a courier.** Write `NightRiderCourier` (home only, Algiers only, 250 DA), add it to `CouriersModule`, and add a test. Count how many existing files you had to change.
2. **Add a status.** Add `on_hold` (from `confirmed`, back to `confirmed` or to `cancelled`). Follow the compile errors: TypeScript will list every place to update. Don't forget the migration's `CHECK`.
3. **Optimistic locking.** Add a `version` column; make `changeStatus` fail with 409 if the order changed since it was read. Write the test first: two "ship" calls on the same order.
4. **Rate limit the public routes** with `@nestjs/throttler` (for example 20 quotes per minute per IP).
5. **A courier webhook:** `POST /api/couriers/:id/webhook` that moves an order to `delivered` or `returned`. How do you make sure the call really comes from the courier? (Hint: a shared secret and a signature.)

### Questions an interviewer may ask (and where the answer is)

| Question | Where |
|---|---|
| Why is the price not in the request? | Step 5 |
| How do you stop duplicate orders? What is idempotency? | Steps 7 and 10.2 |
| What happens if the courier API is down when shipping? | Step 10.3 and the "broken courier" test |
| How would you add a new delivery company? | Step 6.4 |
| How do you test code that depends on time? | Steps 10.1 and 13.2 |
| Why an abstract class instead of an interface for the repository? | Step 8.1 |
| How does the front end avoid showing a stale delivery price? | Step 14.4 |
| How do the front end and back end stay in sync? | Steps 1, 2 and 14.4 |
| What would you add before real production? | README, "What I'd add before real production" |
