# wassittrade-demo

A from-scratch demo of the patterns I use in production at WassitTrade. Built to show my coding and engineering skills. The WassitTrade codebase itself is private.

## Welcome

If you're here from a link I sent you, you're probably a company reviewing my coding and engineering skills, or someone who wants to learn from it. Either way, welcome.

WassitTrade's codebase is not open source, so this repository is a small demo written from scratch. It shows how I structure and write code in production, without exposing any private code.

Want to walk through the code? [TUTORIAL.md](TUTORIAL.md) explains every part, step by step, next to its code.

## What it does

A **cash-on-delivery order pipeline**, the core of e-commerce in Algeria:

1. A customer picks a product, fills a form and sees the **exact total with delivery** before ordering (live quote from the couriers).
2. The API checks the order (Algerian phone format, wilaya, fake-order rules), picks the **cheapest courier**, computes the price **on the server**, and saves it.
3. The merchant moves the order along a **state machine**: confirm by phone → ship (the courier returns a tracking number) → delivered or returned.

| Customer: order form with live delivery price | Merchant: orders board, only the allowed moves |
|---|---|
| ![Order form](docs/order-form.png) | ![Merchant board](docs/merchant-board.png) |

## Architecture

```mermaid
flowchart LR
  subgraph web["web/ — React + Vite"]
    OP[OrderPage] --> C[api.ts client]
    MB[MerchantBoard] --> C
  end
  subgraph api["api/ — NestJS"]
    CT[OrdersController<br/>HTTP + DTO validation] --> S[OrdersService<br/>business rules]
    S --> FG[fraud-guard<br/>pure function]
    S --> CS[CouriersService]
    CS --> A1[FastExpress adapter]
    CS --> A2[DeskPoint adapter]
    S --> R{{OrdersRepository}}
    R --> PG[(PostgreSQL<br/>TypeORM)]
    R --> MEM[(In-memory)]
  end
  SH["shared/ — order statuses, transitions,<br/>phone + wilaya rules, API types"]
  C -- "/api (JSON)" --> CT
  SH -.-> web
  SH -.-> api
```

## Decisions (and why)

| Decision | Why |
|---|---|
| **One shared TypeScript package** (`shared/`) for statuses, transitions, phone rules and API types | The web app and the API can't drift apart: rename a field and both stop compiling. The form checks the phone with the *same* function the API uses. |
| **Order status as a state machine** (one transition table) | Every allowed move is in one place. The API refuses illegal moves (409); the UI shows only the allowed buttons. |
| **Prices computed on the server** | The client never sends a price or a total, and unknown fields are refused, so nobody can set their own price. |
| **Fake-order guard as a pure function** | Double clicks return the first order (idempotent, 200 instead of 201); more than 3 orders per phone in 10 minutes are refused (429). Pure = tested with plain data, no database, no waiting. |
| **Couriers behind one interface** (adapter / strategy pattern) | Adding a courier = one new class. The order code never changes. |
| **Ship = courier first, save second** | If the courier API fails, the order stays "confirmed" and can be retried; it's never half-shipped. |
| **Repository port, two storages** | The service doesn't know if it talks to PostgreSQL or memory. Tests and a first run need no database. |
| **Clock as a dependency** | Time-based rules are tested by moving a fake clock, not by sleeping. |
| **One error shape** `{ statusCode, code, message }` | The front end reacts to stable codes (`INVALID_PHONE`, `TOO_MANY_ORDERS`…), not to message text. |
| **Hand-written migration with CHECK constraints** | The database refuses bad data even if a bug lets it through. `synchronize` is off, like in production. |
| **Money as integer dinars** | No floating-point errors on prices. |

## Run it

Requires Node.js 20+.

```bash
npm install
npm run dev:api     # API on http://localhost:3020/api (in-memory storage)
npm run dev:web     # app on http://localhost:5180
```

With PostgreSQL (optional):

```bash
docker compose up -d
DATABASE_URL=postgres://demo:demo@localhost:5433/wassittrade_demo npm run dev:api   # migrations run on start
```

## Tests

```bash
npm test            # API: unit + end-to-end (HTTP) tests · web: client tests
npm run typecheck
npm run build
```

The same three commands run on every push (GitHub Actions, `.github/workflows/ci.yml`).

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/products` | The catalogue |
| GET | `/api/quotes?productId&quantity&wilayaCode&deliveryType` | Delivery options, cheapest first, and the subtotal |
| POST | `/api/orders` | Place an order (201 new · 200 double click · 400 invalid · 422 no courier · 429 too many) |
| GET | `/api/orders?status=` | Orders, newest first |
| GET | `/api/orders/:id` | One order |
| PATCH | `/api/orders/:id/status` | Move an order (409 if the state machine refuses) |

## Project layout

```
shared/src/      order-status.ts · phone.ts · wilayas.ts · api-types.ts
api/src/
  orders/        controller · service · fraud-guard · dto/ · storage/ (repository port, TypeORM, in-memory)
  couriers/      courier interface · 2 adapters · CouriersService
  catalog/       fixed products
  common/        DomainError + filter · Clock
  database/      data source · migrations/
api/test/        end-to-end + shared-domain tests
web/src/         api.ts · pages/OrderPage.tsx · pages/MerchantBoard.tsx · format.ts
```

## What I'd add before real production

- **Authentication** on the merchant routes (JWT, each merchant sees only their own store) and **rate limiting** on the public ones.
- **Optimistic locking** (a version column) so two people can't ship the same order at the same moment.
- **Real courier adapters** with retries and timeouts, and courier **webhooks** to move orders to delivered / returned automatically.
- **Outbox / queue** for courier calls and customer notifications (SMS / WhatsApp confirmation).
