"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ExternalLink, Truck } from "lucide-react";
import { Button, Panel, StatusLine } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { api, get } from "@/lib/admin/api";
import type { Order } from "@/lib/admin/types";

type Area = { id: string; en: string; ar: string; zoneEn: string; zoneAr: string };
type CourierStatus = { connected: boolean; autoCreate: boolean; webhookReady: boolean };

/**
 * Courier (Bosta) box on the order page: tracking number and live state once the parcel is
 * booked; otherwise why it was not sent, an area picker and a button to send it by hand.
 */
export function ShipmentPanel({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const { t, lang, date } = useAdmin();
  const [districtId, setDistrictId] = useState("");
  const [line, setLine] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const s = order.shipment;
  const canSend = !s?.trackingNumber && (order.status === "CONFIRMED" || order.status === "PREPARING");

  const status = useQuery({ queryKey: ["admin", "courier", "status"], queryFn: () => get<CourierStatus>("courier/status"), staleTime: 5 * 60_000 });
  const gov = order.shippingAddress.governorate || "";
  const areas = useQuery({
    queryKey: ["admin", "courier", "areas", gov],
    queryFn: () => get<Area[]>(`courier/areas?governorate=${encodeURIComponent(gov)}`),
    enabled: canSend && Boolean(gov) && Boolean(status.data?.connected),
    staleTime: 60 * 60_000,
  });
  const send = useMutation({
    mutationFn: () => api(`courier/orders/${order.id}/shipment`, { method: "POST", body: { districtId: districtId || undefined } }),
    onSuccess: (r) => {
      const n = (r.data as { trackingNumber?: string } | undefined)?.trackingNumber;
      setLine({ msg: t("Sent to Bosta. Tracking {n}.", { n: n || "" }), tone: "ok" });
      onChanged();
    },
    onError: (e) => {
      setLine({ msg: (e as Error).message, tone: "error" });
      onChanged();
    },
  });

  // Group the areas by neighbourhood so the long list stays readable
  const zones = new Map<string, Area[]>();
  for (const a of areas.data ?? []) {
    const z = (lang === "ar" ? a.zoneAr : a.zoneEn) || "—";
    zones.set(z, [...(zones.get(z) ?? []), a]);
  }
  const problem = s?.note && s?.state !== 45;

  return (
    <Panel title={t("Shipping")} action={<span className="inline-flex items-center gap-1.5 text-xs text-muted"><Truck size={13} aria-hidden /> Bosta</span>}>
      {s?.trackingNumber ? (
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("Tracking")}</span>
            <span className="font-semibold tabular-nums" dir="ltr">{s.trackingNumber}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("State")}</span>
            <span className="text-end font-medium">{s.status ? t(s.status) : "—"}</span>
          </div>
          {s.updatedAt ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">{t("Last update")}</span>
              <span className="tabular-nums text-xs">{date(s.updatedAt)}</span>
            </div>
          ) : null}
          {s.trackingUrl ? (
            <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="ad-btn ad-btn-sm mt-1 w-full justify-center">
              {t("Track on Bosta")} <ExternalLink size={13} aria-hidden className="rtl:-scale-x-100" />
            </a>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted">
          {!status.data
            ? t("Checking…")
            : !status.data.connected
              ? t("Bosta isn’t connected yet. Orders will be sent automatically once the API key is added.")
              : canSend
                ? s?.status
                  ? t(s.status)
                  : t("Not sent to Bosta yet.")
                : t("Not sent to Bosta.")}
        </p>
      )}

      {problem ? (
        <p
          className="mt-3 rounded-lg p-2.5 text-xs leading-relaxed"
          style={{ background: "var(--tone-amber-bg)", color: "var(--tone-amber)" }}
        >
          {s!.note}
        </p>
      ) : null}

      {canSend && status.data?.connected ? (
        <div className="mt-3 space-y-2">
          <label className="ad-label" htmlFor={`area-${order.id}`}>
            {t("Area in Bosta")}
          </label>
          <select id={`area-${order.id}`} className="ad-select" value={districtId} onChange={(e) => setDistrictId(e.target.value)} disabled={areas.isPending}>
            <option value="">{t("Match it from the address")}</option>
            {[...zones.entries()].map(([zone, list]) => (
              <optgroup key={zone} label={zone}>
                {list.map((a) => (
                  <option key={a.id} value={a.id}>
                    {lang === "ar" ? a.ar : a.en}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <Button variant="primary" className="w-full justify-center" pending={send.isPending} onClick={() => send.mutate()}>
            {t("Send to Bosta")}
          </Button>
        </div>
      ) : null}
      <StatusLine message={line?.msg} tone={line?.tone} />
    </Panel>
  );
}
