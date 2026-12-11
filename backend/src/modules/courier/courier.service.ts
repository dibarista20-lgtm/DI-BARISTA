import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Order, Prisma } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../../common/enums';
import { AppEvents, OrderLifecycleEvent } from '../../common/events/notification.events';
import { runInBackground } from '../../common/utilities/background';
import { EmailService } from '../../common/utilities/emails';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PushService } from '../notifications/push.service';
import { OrderService } from '../order/order.service';
import { BostaAreas } from './bosta.areas';
import { BostaClient, BostaError } from './bosta.client';

/** Bosta's state codes (docs.bosta.co → "Get Shipment Status via Webhook") in plain words */
const STATE_LABELS: Readonly<Record<number, string>> = {
  10: 'Created, waiting for pickup',
  11: 'Waiting for route',
  20: 'Courier assigned',
  21: 'Picked up from the store',
  22: 'Heading to the customer',
  23: 'Picked up from the customer',
  24: 'At Bosta warehouse',
  25: 'Fulfilled',
  30: 'Moving between Bosta hubs',
  40: 'Heading to the customer',
  41: 'Out for delivery',
  45: 'Delivered',
  46: 'Returned to the store',
  47: 'Delivery problem',
  48: 'Terminated',
  49: 'Cancelled',
  60: 'Returned to stock',
  100: 'Lost',
  101: 'Damaged',
  102: 'Under investigation',
  103: 'Waiting for the store',
  104: 'Archived',
  105: 'On hold',
};
/** Parcel left the store and is on its way (forward shipments) */
const MOVING = new Set([21, 24, 30, 41]);
const SENDING = 'Sending to Bosta';
const FORWARD_TYPES = new Set(['SEND', 'FXF_SEND', 'PACKAGE_DELIVERY', 'FORWARD']);

type BostaWebhook = {
  _id?: unknown;
  trackingNumber?: unknown;
  state?: unknown;
  type?: unknown;
  cod?: unknown;
  timeStamp?: unknown;
  exceptionReason?: unknown;
  businessReference?: unknown;
  numberOfAttempts?: unknown;
};

/** 01xxxxxxxxx, the format Bosta expects for Egyptian mobiles */
export function egyptianMobile(raw: string): string {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('0020')) d = d.slice(4);
  else if (d.startsWith('20') && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = `0${d}`;
  return d || raw;
}

const label = (state: number, type: string) =>
  state === 41 && !FORWARD_TYPES.has(type) ? 'Returning to the store' : STATE_LABELS[state] || `State ${state}`;

/**
 * Bosta courier: sends confirmed orders to Bosta, and turns Bosta's status webhooks into
 * order updates (shipped, delivered, returned) so nobody has to press those buttons.
 */
@Injectable()
export class CourierService {
  private readonly logger = new Logger(CourierService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: BostaClient,
    private readonly areas: BostaAreas,
    private readonly orders: OrderService,
    private readonly email: EmailService,
    private readonly push: PushService,
    private readonly audit: AuditService,
  ) {}

  private get webhookSecret(): string {
    return process.env.BOSTA_WEBHOOK_SECRET?.trim() || '';
  }

  private get autoCreate(): boolean {
    return (process.env.BOSTA_AUTO_CREATE ?? 'true').trim().toLowerCase() !== 'false';
  }

  private get webhookUrl(): string {
    const base = (process.env.API_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    return base ? `${base}/api/v1/courier/bosta/webhook` : '';
  }

  status() {
    return {
      carrier: 'BOSTA',
      connected: this.client.enabled,
      autoCreate: this.client.enabled && this.autoCreate,
      webhookReady: Boolean(this.webhookSecret && this.webhookUrl),
    };
  }

  // ---------------------------------------------------------------------------
  // Orders → Bosta
  // ---------------------------------------------------------------------------

  @OnEvent(AppEvents.ORDER_CONFIRMED, { async: true })
  async onOrderConfirmed(event: OrderLifecycleEvent): Promise<void> {
    if (!this.client.enabled || !this.autoCreate) return;
    try {
      await this.createShipment(event.orderId, { auto: true });
    } catch (error) {
      this.logger.warn(`Auto shipment for ${event.orderId} failed: ${(error as Error).message}`);
    }
  }

  /** Cancelled here while Bosta still has the parcel booked: remind staff to cancel it there */
  @OnEvent(AppEvents.ORDER_CANCELLED, { async: true })
  async onOrderCancelled(event: OrderLifecycleEvent): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: event.orderId } });
    if (!order?.trackingNumber || [45, 46, 48, 49, 60].includes(order.shipmentState ?? -1)) return;
    const note = `Order cancelled on the website. Cancel shipment ${order.trackingNumber} in the Bosta dashboard too, or the courier will still come for it.`;
    await this.prisma.order.update({ where: { id: order.id }, data: { shipmentNote: note } });
    runInBackground(
      this.push.toStaff({
        kind: 'order',
        title: { en: 'Cancel it in Bosta too', ar: 'الغي الشحنة في بوسطة كمان' },
        body: {
          en: `${order.orderNumber} was cancelled. Bosta shipment ${order.trackingNumber} is still booked.`,
          ar: `${order.orderNumber} اتلغى، بس شحنة بوسطة ${order.trackingNumber} لسه محجوزة.`,
        },
        link: `/admin/orders/${order.id}`,
      }),
      'push',
    );
  }

  /**
   * Book the order with Bosta (cash to collect, address, receiver). Safe to call twice: an order
   * that already has a tracking number is returned as is, and two calls at once book it once.
   */
  async createShipment(orderId: string, opts: { districtId?: string; byUserId?: string; auto?: boolean } = {}) {
    const manual = !opts.auto;
    const order = await this.prisma.order.findFirst({ where: { id: orderId, deletedAt: null }, include: { items: true } });
    if (!order) throw new NotFoundException('This order no longer exists');
    if (order.trackingNumber) return this.view(order);
    if (!this.client.enabled) {
      throw new BadRequestException('Bosta is not connected yet. Add BOSTA_API_KEY to the server settings first.');
    }
    if (order.status !== OrderStatus.CONFIRMED && order.status !== OrderStatus.PREPARING) {
      throw new BadRequestException('Only confirmed orders that have not left yet can be sent to Bosta');
    }

    // Claim the order so two triggers at the same moment don't book two parcels
    const staleClaim = new Date(Date.now() - 2 * 60 * 1000);
    const claimed = await this.prisma.order.updateMany({
      where: {
        id: order.id,
        trackingNumber: null,
        OR: [{ shipmentStatus: null }, { shipmentStatus: { not: SENDING } }, { shipmentUpdatedAt: { lt: staleClaim } }],
      },
      data: { shipmentStatus: SENDING, shipmentUpdatedAt: new Date() },
    });
    if (claimed.count === 0) {
      if (manual) throw new BadRequestException('This order is being sent to Bosta right now. Refresh in a moment.');
      return this.view(order);
    }

    const fail = async (reason: string, status = 'Not sent') => {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { shipmentStatus: status, shipmentNote: reason, shipmentUpdatedAt: new Date() },
      });
      if (opts.auto) {
        runInBackground(
          this.push.toStaff({
            kind: 'order',
            title: { en: 'Not sent to Bosta', ar: 'الطلب ما اتبعتش لبوسطة' },
            body: { en: `${order.orderNumber}: ${reason}`, ar: `${order.orderNumber}: ${reason}` },
            link: `/admin/orders/${order.id}`,
          }),
          'push',
        );
      }
      if (manual) throw new BadRequestException(reason);
      return this.view(await this.prisma.order.findUniqueOrThrow({ where: { id: order.id } }));
    };

    let place: Awaited<ReturnType<BostaAreas['resolve']>>;
    try {
      place = await this.areas.resolve(order.governorate, opts.districtId || order.bostaDistrictId, [
        order.area,
        order.city,
        order.street,
      ]);
    } catch {
      return fail('Could not load Bosta’s list of areas. Try again in a minute.');
    }
    // A whole neighbourhood (Nasr City, 6 October…) holds many Bosta areas: staff pick the right one
    if (place && place.how === 'zone' && !opts.districtId) {
      return fail(
        `“${order.area || order.street}” covers many Bosta areas (${place.area.zoneEn}). Pick the exact one.`,
        'Needs area',
      );
    }
    if (!place) {
      return fail(
        order.governorate
          ? `Pick the customer’s area from Bosta’s list (we couldn’t match “${order.area || order.street}” in ${order.governorate}).`
          : 'This order has no governorate. Pick the area from Bosta’s list.',
        'Needs area',
      );
    }

    const [firstName, ...rest] = order.customerName.trim().split(/\s+/);
    const itemsCount = order.items.reduce((sum, i) => sum + i.quantity, 0);
    const cash =
      order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY && order.paymentStatus !== PaymentStatus.PAID
        ? Math.round(order.totalCents) / 100
        : 0;
    const clean = (v: string | null | undefined) => (v && v !== 'NA' ? v.trim() : undefined);
    let firstLine = clean(order.street) || '';
    if (firstLine.length <= 5) firstLine = [firstLine, clean(order.building), place.area.en].filter(Boolean).join(', ');

    const payload = {
      type: 10,
      specs: {
        packageType: process.env.BOSTA_PACKAGE_TYPE?.trim() || 'Small',
        packageDetails: {
          itemsCount,
          description: order.items
            .map((i) => `${i.quantity}x ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''}`)
            .join(', ')
            .slice(0, 250),
        },
      },
      cod: cash,
      dropOffAddress: {
        city: place.city.name,
        districtId: place.area.id,
        firstLine: firstLine.slice(0, 250),
        secondLine: clean(order.area) || place.area.en,
        buildingNumber: clean(order.building),
        floor: clean(order.floor),
        apartment: clean(order.apartment),
      },
      receiver: {
        firstName: firstName || order.customerName,
        lastName: rest.join(' ') || '-',
        phone: egyptianMobile(order.customerPhone),
        email: order.customerEmail,
      },
      businessReference: order.orderNumber,
      notes: order.notes?.slice(0, 500) || undefined,
      allowToOpenPackage: false,
      ...(this.webhookSecret && this.webhookUrl
        ? { webhookUrl: this.webhookUrl, webhookCustomHeaders: { 'X-DIBARISTA-Signature': this.webhookSecret } }
        : {}),
    };

    let created: { _id?: string; trackingNumber?: string | number; state?: { code?: number } | number };
    try {
      created = await this.client.request('POST', '/deliveries?apiVersion=1', payload);
    } catch (error) {
      const message = error instanceof BostaError ? error.message : (error as Error).message;
      return fail(`Bosta refused: ${message}`);
    }
    const trackingNumber = created?.trackingNumber != null ? String(created.trackingNumber) : '';
    if (!trackingNumber) return fail('Bosta answered without a tracking number. Check the Bosta dashboard before trying again.');
    const stateCode = typeof created.state === 'number' ? created.state : created.state?.code ?? 10;

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        bostaDeliveryId: created._id ? String(created._id) : null,
        trackingNumber,
        bostaDistrictId: place.area.id,
        shipmentState: stateCode,
        shipmentStatus: label(stateCode, 'SEND'),
        shipmentNote: null,
        shipmentUpdatedAt: new Date(),
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: order.status,
            note: `Sent to Bosta · tracking ${trackingNumber}${cash ? ` · collect ${cash} EGP` : ''}`,
            byUserId: opts.byUserId ?? null,
          },
        },
      },
    });
    if (opts.byUserId) {
      await this.audit.log(opts.byUserId, 'order.shipment', 'order', order.id, null, { trackingNumber });
    }
    return this.view(updated);
  }

  // ---------------------------------------------------------------------------
  // Bosta → orders
  // ---------------------------------------------------------------------------

  verify(signature: string | undefined): void {
    const secret = this.webhookSecret;
    const given = Buffer.from(signature || '');
    const wanted = Buffer.from(secret);
    if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
      throw new UnauthorizedException('Bad signature');
    }
  }

  async handleWebhook(body: BostaWebhook): Promise<{ received: true; applied?: string }> {
    const trackingNumber = body.trackingNumber != null ? String(body.trackingNumber).trim() : '';
    const deliveryId = body._id != null ? String(body._id).trim() : '';
    const reference = typeof body.businessReference === 'string' ? body.businessReference.trim().toUpperCase() : '';
    const state = Number(body.state);
    const type = typeof body.type === 'string' ? body.type.toUpperCase() : 'SEND';
    if (!Number.isFinite(state) || (!trackingNumber && !deliveryId)) return { received: true };

    const or: Prisma.OrderWhereInput[] = [];
    if (trackingNumber) or.push({ trackingNumber });
    if (deliveryId) or.push({ bostaDeliveryId: deliveryId });
    let order: Order | null = await this.prisma.order.findFirst({ where: { OR: or } });
    // The booking answer got lost: adopt the shipment through the order number we sent
    if (!order && reference) {
      const byRef = await this.prisma.order.findUnique({ where: { orderNumber: reference } });
      if (byRef && !byRef.trackingNumber && !byRef.bostaDeliveryId) order = byRef;
    }
    if (!order) {
      this.logger.warn(`Bosta update for unknown shipment ${trackingNumber || deliveryId}`);
      return { received: true };
    }

    const at = Number(body.timeStamp);
    const when = Number.isFinite(at) && at > 0 ? new Date(at) : new Date();
    // An older update arriving late must not overwrite a newer one
    if (order.trackingNumber && order.shipmentUpdatedAt && when < order.shipmentUpdatedAt && order.shipmentStatus !== SENDING) {
      return { received: true };
    }

    const reason = typeof body.exceptionReason === 'string' ? body.exceptionReason.slice(0, 300) : '';
    const words = label(state, type);
    const previous = order.shipmentState;
    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        ...(order.trackingNumber ? {} : { trackingNumber: trackingNumber || null }),
        ...(order.bostaDeliveryId || !deliveryId ? {} : { bostaDeliveryId: deliveryId }),
        shipmentState: state,
        shipmentStatus: words,
        shipmentNote: reason || null,
        shipmentUpdatedAt: when,
      },
    });

    const forward = FORWARD_TYPES.has(type);
    const staff = (en: string, ar: string) =>
      runInBackground(
        this.push.toStaff({
          kind: 'order',
          title: { en: `Bosta · ${order!.orderNumber}`, ar: `بوسطة · ${order!.orderNumber}` },
          body: { en, ar },
          link: `/admin/orders/${order!.id}`,
        }),
        'push',
      );

    let applied: string | undefined;
    if (forward && MOVING.has(state)) {
      if (await this.orders.applyCourierStatus(order.id, OrderStatus.SHIPPED, `Bosta: ${words}`)) applied = 'SHIPPED';
      if (state === 41 && previous !== 41) {
        const fresh = await this.prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
        runInBackground(this.email.sendOrderStatusUpdate(this.orders.toEmailOrder(fresh), 'OUT_FOR_DELIVERY'), 'email');
      }
    } else if (forward && state === 45) {
      const cod = Number(body.cod);
      const note = `Delivered by Bosta${Number.isFinite(cod) && cod > 0 ? ` · collected ${cod} EGP` : ''}`;
      if (await this.orders.applyCourierStatus(order.id, OrderStatus.DELIVERED, note)) applied = 'DELIVERED';
    } else if (state === 46) {
      const why = reason ? ` (${reason})` : '';
      const done = await this.orders.applyCourierStatus(
        order.id,
        OrderStatus.CANCELLED,
        `Returned to the store by Bosta${why}`,
        `Returned by the courier${why}`,
      );
      if (done) applied = 'CANCELLED';
      else if (order.status !== OrderStatus.CANCELLED) {
        staff(`The parcel came back to the store${why}. Check the order (refund it if it was paid online).`, `الشحنة رجعت للمحل${why}. راجع الطلب (رجّع الفلوس لو كان مدفوع أونلاين).`);
      }
    } else if (state === 47) {
      staff(`Delivery problem: ${reason || 'see Bosta'}`, `مشكلة في التوصيل: ${reason || 'شوف بوسطة'}`);
    } else if ([48, 100, 101, 103].includes(state)) {
      staff(`Shipment ${words.toLowerCase()}. Check it in Bosta.`, `الشحنة: ${words}. راجعها في بوسطة.`);
    }
    return { received: true, ...(applied ? { applied } : {}) };
  }

  /** Areas for the checkout suggestions (public) */
  async areasFor(governorate: string) {
    try {
      return await this.areas.areas(governorate);
    } catch {
      return [];
    }
  }

  private view(o: Order) {
    return {
      trackingNumber: o.trackingNumber,
      status: o.shipmentStatus,
      state: o.shipmentState,
      note: o.shipmentNote,
      updatedAt: o.shipmentUpdatedAt,
    };
  }
}
