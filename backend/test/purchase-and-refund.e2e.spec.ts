/**
 * Purchase and refund, end to end, on a real PostgreSQL database (the local "_test" database,
 * see test/e2e-env.cjs). Real OrderService, PaymentService, SecurityService and Prisma; only
 * the outside world is faked: Paymob's HTTP API, emails, push, cache, the cart and shipping.
 *
 *   npm run test:e2e
 */
import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../src/common/enums';
import { SecurityService } from '../src/common/services/security/security.service';
import { PrismaService } from '../src/database/prisma.service';
import { OrderService } from '../src/modules/order/order.service';
import { PaymentService } from '../src/modules/payment/payment.service';

const HMAC_SECRET = 'e2e-hmac-secret';
const PRICE = 42_500; // 425 EGP per bag
const SHIPPING = 7_500;

/** Any method called on it is a resolved jest.fn (emails, push, audit…) */
const stub = <T extends object>(extra: Record<string, unknown> = {}) =>
  new Proxy(extra, {
    get: (target, key: string) => {
      if (!(key in target)) target[key] = jest.fn().mockResolvedValue(undefined);
      return target[key];
    },
  }) as unknown as T;

describe('E2E: card purchase → Paymob webhook → refund, and cash order → cancel', () => {
  const prisma = new PrismaService();
  let orders: OrderService;
  let payments: PaymentService;
  let productId: string;
  let variantId: string;
  let cartLines: Array<Record<string, unknown>>;
  const fetchMock = jest.fn();
  const realFetch = global.fetch;

  const values: Record<string, string> = {
    PAYMOB_HMAC_SECRET: HMAC_SECRET,
    PAYMOB_SECRET_KEY: 'sk_test_e2e',
    PAYMOB_PUBLIC_KEY: 'pk_test_e2e',
    ENCRYPTION_KEY: 'e2e-encryption-key-not-a-real-secret',
  };
  const config = {
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
    getOrThrow: (key: string) => {
      if (!(key in values)) throw new Error(`missing ${key}`);
      return values[key];
    },
  };
  const cart = {
    getActiveCart: jest.fn(async () => ({ guestSessionId: 'guest-e2e', items: cartLines })),
    clearCart: jest.fn().mockResolvedValue(undefined),
  };
  const cache = { delByPattern: jest.fn(), get: jest.fn().mockResolvedValue(null), set: jest.fn(), del: jest.fn() };

  const variantStock = async () =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;
  const orderOf = (orderNumber: string) =>
    prisma.order.findUniqueOrThrow({ where: { orderNumber }, include: { items: true, statusHistory: true } });

  /** A Paymob TRANSACTION callback for an order, signed the way Paymob signs it */
  function webhook(orderNumber: string, paymobOrderId: number, amountCents: number, secret = HMAC_SECRET) {
    const obj = {
      id: 880_001,
      amount_cents: amountCents,
      created_at: '2026-12-04T03:00:00.000000',
      currency: 'EGP',
      error_occured: false,
      has_parent_transaction: false,
      integration_id: 6056178,
      is_3d_secure: true,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      order: { id: paymobOrderId, merchant_order_id: orderNumber },
      owner: 1,
      pending: false,
      source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
      success: true,
    };
    const hmac = createHmac('sha512', secret)
      .update(payments.buildPaymobHmacConcatenatedString(obj as never))
      .digest('hex');
    return { body: { type: 'TRANSACTION', obj } as never, hmac };
  }

  const checkout = (paymentMethod: PaymentMethod) =>
    orders.createCheckoutOrder({
      customerName: 'Test Customer',
      customerEmail: 'E2E@Example.com',
      customerPhone: '01000000000',
      shippingAddress: { governorate: 'Cairo', city: 'Nasr City', street: '1 Test St' },
      paymentMethod,
    } as never);

  beforeAll(async () => {
    // A dedicated, local database (checked in e2e-env.cjs): start every run from empty tables
    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    if (tables.length) {
      await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
    }

    const category = await prisma.category.create({ data: { name: 'Coffee Beans', slug: 'coffee-beans' } });
    const product = await prisma.product.create({
      data: {
        name: 'E2E Espresso',
        slug: 'e2e-espresso',
        sku: 'E2E-001',
        categoryId: category.id,
        priceCents: PRICE,
        finalPriceCents: PRICE,
        stock: 0,
        isActive: true,
        variants: { create: { label: '250 gm', sku: 'E2E-001-250', priceCents: PRICE, stock: 5 } },
      },
      include: { variants: true },
    });
    productId = product.id;
    variantId = product.variants[0].id;
    cartLines = [
      { productId, variantId, variantLabel: '250 gm', name: product.name, quantity: 2, selectedGrind: 'WHOLE_BEAN' },
    ];

    const settings = { get: jest.fn().mockResolvedValue(null), int: jest.fn().mockResolvedValue(0) };
    const shipping = { quote: jest.fn(async () => ({ governorate: 'Cairo', feeCents: SHIPPING })) };
    const security = new SecurityService(config as never);
    // forwardRef pair: build both, then wire them to each other
    orders = new OrderService(
      prisma,
      cart as never,
      stub(),
      undefined as never,
      stub(),
      stub(),
      cache as never,
      shipping as never,
      settings as never,
      stub(),
      stub(),
      stub({ render: jest.fn().mockResolvedValue(Buffer.from('')) }),
      stub({ emit: jest.fn() }),
    );
    payments = new PaymentService(prisma, stub(), orders, config as never, security, cache as never);
    (orders as unknown as { paymentService: PaymentService }).paymentService = payments;

    // Opening Paymob checkout: record the attempt like the real call does, without the network
    jest.spyOn(payments, 'createPaymobIntention').mockImplementation(async (params) => {
      const paymobOrderId = 7_000_000 + Math.floor(Math.random() * 1_000_000);
      await prisma.payment.create({
        data: {
          orderReference: params.orderNumber,
          amountCents: params.amountCents,
          method: PaymentMethod.PAYMOB_CARD,
          paymobOrderId,
          paymobIntentionId: 'pi_test_e2e',
          checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?test',
        },
      });
      return {
        paymobOrderId,
        paymobIntentionId: 'pi_test_e2e',
        clientSecret: 'csk_test_e2e',
        checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?test',
      } as never;
    });

    global.fetch = fetchMock as never;
  });

  afterAll(async () => {
    global.fetch = realFetch;
    await prisma.$disconnect();
  });

  it('card: waits for payment, confirms once on a valid webhook, refunds through Paymob and restocks', async () => {
    // 1) Checkout by card: the order waits, no stock taken yet
    const placed = await checkout(PaymentMethod.PAYMOB_CARD);
    const total = 2 * PRICE + SHIPPING;
    expect(placed.status).toBe(OrderStatus.PENDING_PAYMENT);
    expect(placed.totalCents).toBe(total);
    expect(placed.checkoutUrl).toContain('paymob');
    expect(await variantStock()).toBe(5);

    let order = await orderOf(placed.orderNumber);
    expect(order.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({ variantId, quantity: 2, unitPriceCents: PRICE, lineTotalCents: 2 * PRICE });
    const paymobOrderId = order.paymobOrderId!;
    expect(paymobOrderId).toBeGreaterThan(0);

    // 2) A forged webhook (wrong secret) changes nothing
    const forged = webhook(placed.orderNumber, paymobOrderId, total, 'not-the-secret');
    await expect(payments.handlePaymobWebhook(forged.body, forged.hmac)).rejects.toThrow(UnauthorizedException);
    expect((await orderOf(placed.orderNumber)).status).toBe(OrderStatus.PENDING_PAYMENT);

    // 3) Paying less than the total doesn't confirm the order
    const short = webhook(placed.orderNumber, paymobOrderId, total - 100);
    await payments.handlePaymobWebhook(short.body, short.hmac);
    expect((await orderOf(placed.orderNumber)).status).toBe(OrderStatus.PENDING_PAYMENT);
    expect(await variantStock()).toBe(5);

    // 4) The real webhook: paid, confirmed, stock taken, cart cleared
    const paid = webhook(placed.orderNumber, paymobOrderId, total);
    const res = await payments.handlePaymobWebhook(paid.body, paid.hmac);
    expect(res).toMatchObject({ received: true, status: PaymentStatus.PAID, orderNumber: placed.orderNumber });
    order = await orderOf(placed.orderNumber);
    expect(order.status).toBe(OrderStatus.CONFIRMED);
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(await variantStock()).toBe(3);
    expect(cart.clearCart).toHaveBeenCalled();
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderReference: placed.orderNumber } });
    expect(payment).toMatchObject({ status: PaymentStatus.PAID, paymobTransactionId: 880_001, webhookVerified: true });

    // 5) Paymob retries the same webhook: nothing is taken twice
    await payments.handlePaymobWebhook(paid.body, paid.hmac);
    expect(await variantStock()).toBe(3);

    // 6) Full refund from the dashboard: goes to Paymob first, then the order and stock
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) });
    const refund = await payments.refundPaymobOrder({ orderNumber: placed.orderNumber, reason: 'E2E test' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://accept.paymob.com/api/acceptance/void_refund/refund');
    expect(JSON.parse(init.body)).toEqual({ transaction_id: 880_001, amount_cents: total });
    expect(refund).toMatchObject({ refunded: true, orderStatus: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED });
    order = await orderOf(placed.orderNumber);
    expect(order.refundedCents).toBe(total);
    expect(await variantStock()).toBe(5);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe(PaymentStatus.REFUNDED);

    // 7) It can't be refunded twice
    await expect(payments.refundPaymobOrder({ orderNumber: placed.orderNumber })).rejects.toThrow(/can't be refunded/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('card: if Paymob refuses the refund, the order stays paid and the stock stays sold', async () => {
    const placed = await checkout(PaymentMethod.PAYMOB_CARD);
    const order = await orderOf(placed.orderNumber);
    const paid = webhook(placed.orderNumber, order.paymobOrderId!, placed.totalCents);
    await payments.handlePaymobWebhook(paid.body, paid.hmac);
    expect(await variantStock()).toBe(3);

    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ detail: 'Refund not allowed' }) });
    await expect(payments.refundPaymobOrder({ orderNumber: placed.orderNumber })).rejects.toThrow(/Refund not allowed/);
    const after = await orderOf(placed.orderNumber);
    expect(after.status).toBe(OrderStatus.CONFIRMED);
    expect(after.paymentStatus).toBe(PaymentStatus.PAID);
    expect(after.refundedCents).toBe(0);
    expect(await variantStock()).toBe(3);
  });

  it('cash on delivery: confirmed and stock taken at once; cancelling returns the stock', async () => {
    const before = await variantStock();
    const placed = await checkout(PaymentMethod.CASH_ON_DELIVERY);
    expect(placed.status).toBe(OrderStatus.CONFIRMED);
    expect(await variantStock()).toBe(before! - 2);

    const order = await orderOf(placed.orderNumber);
    expect(order.paymentStatus).toBe(PaymentStatus.UNPAID);
    const staff = await prisma.user.create({
      data: { fullName: 'E2E Staff', email: 'staff-e2e@example.com', isGuest: false } as never,
    });
    await orders.updateStatusByStaff(order.id, { status: OrderStatus.CANCELLED, note: 'E2E cancel' } as never, staff.id);
    expect((await orderOf(placed.orderNumber)).status).toBe(OrderStatus.CANCELLED);
    expect(await variantStock()).toBe(before);
  });

  it('refuses to sell more than the stock', async () => {
    cartLines = [{ ...cartLines[0], quantity: 99 }];
    await expect(checkout(PaymentMethod.CASH_ON_DELIVERY)).rejects.toThrow(/left in stock/);
    cartLines = [{ ...cartLines[0], quantity: 2 }];
  });
});
