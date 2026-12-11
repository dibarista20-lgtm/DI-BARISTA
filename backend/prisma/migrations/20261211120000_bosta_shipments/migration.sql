-- Courier (Bosta) shipment fields on orders. All nullable: existing orders are untouched.
ALTER TABLE "orders" ADD COLUMN "area" TEXT;
ALTER TABLE "orders" ADD COLUMN "bostaDistrictId" TEXT;
ALTER TABLE "orders" ADD COLUMN "bostaDeliveryId" TEXT;
ALTER TABLE "orders" ADD COLUMN "trackingNumber" TEXT;
ALTER TABLE "orders" ADD COLUMN "shipmentState" INTEGER;
ALTER TABLE "orders" ADD COLUMN "shipmentStatus" TEXT;
ALTER TABLE "orders" ADD COLUMN "shipmentNote" TEXT;
ALTER TABLE "orders" ADD COLUMN "shipmentUpdatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "orders_bostaDeliveryId_key" ON "orders"("bostaDeliveryId");
CREATE UNIQUE INDEX "orders_trackingNumber_key" ON "orders"("trackingNumber");
