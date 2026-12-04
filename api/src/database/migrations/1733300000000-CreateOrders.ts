import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The first version of the schema, written by hand so every column, check
 * and index is deliberate. A database refuses bad data even if a bug in the
 * code lets it through (negative totals, unknown statuses, wilaya 99).
 */
export class CreateOrders1733300000000 implements MigrationInterface {
  name = 'CreateOrders1733300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "orders" (
        "id"             uuid PRIMARY KEY,
        "reference"      varchar(16)  NOT NULL UNIQUE,
        "productId"      varchar(64)  NOT NULL,
        "productName"    varchar(200) NOT NULL,
        "unitPrice"      integer      NOT NULL CHECK ("unitPrice" >= 0),
        "quantity"       integer      NOT NULL CHECK ("quantity" BETWEEN 1 AND 10),
        "customerName"   varchar(100) NOT NULL,
        "phone"          varchar(10)  NOT NULL,
        "wilayaCode"     smallint     NOT NULL CHECK ("wilayaCode" BETWEEN 1 AND 58),
        "address"        varchar(300) NOT NULL,
        "deliveryType"   varchar(8)   NOT NULL CHECK ("deliveryType" IN ('home', 'desk')),
        "courierId"      varchar(32)  NOT NULL,
        "deliveryPrice"  integer      NOT NULL CHECK ("deliveryPrice" >= 0),
        "total"          integer      NOT NULL CHECK ("total" >= 0),
        "status"         varchar(16)  NOT NULL
          CHECK ("status" IN ('new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned')),
        "trackingNumber" varchar(40),
        "history"        jsonb        NOT NULL DEFAULT '[]',
        "createdAt"      timestamptz  NOT NULL,
        "updatedAt"      timestamptz  NOT NULL
      )`);
    // The fake-order rules look up "this phone's recent orders"; the merchant board lists "newest by status".
    await q.query(`CREATE INDEX "IDX_orders_phone_created" ON "orders" ("phone", "createdAt")`);
    await q.query(`CREATE INDEX "IDX_orders_status_created" ON "orders" ("status", "createdAt")`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "orders"`);
  }
}
