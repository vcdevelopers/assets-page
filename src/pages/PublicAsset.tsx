import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { showToast } from "../utils/toast";
import { fetchAssetMeasures, createMeasureReading } from "../api/endpoints";
import {
  Gauge,
  MapPin,
  AlertCircle,
  FileText,
  ClipboardList,
  Info,
  CheckSquare,
} from "lucide-react";

/* ===================== Types (match your API) ===================== */
type AssetLite = {
  id: number;
  asset_name: string;
  brand: string | null;
  model: string | null;
  serial: string | null;
  department: string | null;
  critical: boolean;
  asset_reading: boolean;
  compliance: boolean;
  breakdown: boolean;
  in_use: boolean;
  created_at: string;
  asset_type: { id: number | null; name: string | null };
  category: { id: number | null; name: string | null };
  group: { id: number | null; name: string | null };
  subgroup: { id: number | null; name: string | null };
};

type LocationPayload = {
  id: number | null;
  site_id: number;
  site_name?: string | null; // names from API (optional)
  building_id: number;
  building_name?: string | null;
  floor_id: number;
  floor_name?: string | null;
  unit_id: number;
  unit_name?: string | null;
  label: string;
};

type PurchaseInfo = {
  cost: string | number | null;
  po_number: string | null;
  purchase_date: string | null;
  end_of_life: string | null;
  vendor_name: string | null;
} | null;

type AMCRow = {
  id: number;
  amc_provider: string | null;
  amc_type: string | null;
  amc_start: string | null;
  amc_end: string | null;
  warranty_type: string | null;
  warranty_start: string | null;
  warranty_end: string | null;
  under_warranty: boolean;
  created_at: string;
};

type AttachmentRow = {
  id: number;
  attachment_type: string;
  file_url: string | null;
  uploaded_at: string;
};

type MeasureRow = {
  id: number;
  measure_type: "consumption" | "nonConsumption";
  name: string;
  unit_type: string;
  min_value: string | null;
  max_value: string | null;
  alert_below: string | null;
  alert_above: string | null;
  multiplier: string | null;
  check_previous: boolean;
  latest_reading?: { value: string | null; at: string | null };
};

type FullData = {
  asset: AssetLite;
  location: LocationPayload;
  purchase_info: PurchaseInfo;
  warranty_amc: AMCRow[];
  attachments: AttachmentRow[];
  measures: MeasureRow[];
};

type PublicData = { location: LocationPayload };

/* ===================== Env / helpers ===================== */
const getApiBase = () =>
  (import.meta as any).env?.VITE_API_BASE_URL?.replace(/\/+$/, "") || "";

const fmt = {
  dateTime: (s?: string | null) => (s ? new Date(s).toLocaleString() : "—"),
  date: (s?: string | null) => (s ? new Date(s).toLocaleDateString() : "—"),
  money: (v?: string | number | null) => {
    if (v === null || v === undefined || v === "") return "—";
    const n = Number(v);
    return Number.isFinite(n) ? n.toLocaleString() : String(v);
  },
  bool: (b?: boolean) => (b ? "Yes" : "No"),
};

/** Read your auth structure from localStorage */
function getAuthFromStorage() {
  const rawAuth = localStorage.getItem("auth");
  if (rawAuth) {
    try {
      const obj = JSON.parse(rawAuth);
      const access = obj?.access_token;
      const tenantAlias = obj?.tenant?.alias;
      const clientUsername = obj?.tenant?.client_username;
      return { access, tenantAlias, clientUsername };
    } catch {}
  }
  const accessFallback = localStorage.getItem("access");
  if (accessFallback) return { access: accessFallback };
  return { access: undefined };
}

/* ===================== UI atoms ===================== */
const Badge: React.FC<{
  label: string;
  tone?: "green" | "orange" | "blue" | "gray";
}> = ({ label, tone = "gray" }) => {
  const tones: Record<string, string> = {
    green: "bg-green-100 text-green-700 border-green-200",
    orange: "bg-orange-100 text-orange-700 border-orange-200",
    blue: "bg-blue-100 text-blue-700 border-blue-200",
    gray: "bg-gray-100 text-gray-700 border-gray-200",
  };
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${tones[tone]}`}
    >
      {label}
    </span>
  );
};

const SectionCard: React.FC<{
  title: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, children }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200">
    <div className="p-4 sm:p-6 border-b flex items-center gap-2 text-gray-900">
      <div className="w-5 h-5 text-gray-600" />
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
    <div className="p-4 sm:p-6">{children}</div>
  </div>
);

/* ===================== Take Reading modal ===================== */
type Measure = {
  id: number;
  asset: number;
  measure_type: "consumption" | "nonConsumption";
  name: string;
  unit_type: string;
  min_value: string | null;
  max_value: string | null;
  alert_below: string | null;
  alert_above: string | null;
  multiplier: string | null;
  check_previous: boolean;
  created_at: string;
};

const MultiReadingModal: React.FC<{
  isOpen: boolean;
  assetId: number;
  onClose: () => void;
  onSaved?: (latestISO?: string) => void;
}> = ({ isOpen, assetId, onClose, onSaved }) => {
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const toNum = (s: string) => {
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };
  const nOrUndef = (s: string | null) =>
    s === null || s === "" ? undefined : Number(s);

  const validateOne = (m: Measure, raw: string): string => {
    if (!raw.trim()) return "Required";
    const n = toNum(raw);
    if (Number.isNaN(n)) return "Must be a number";
    const min = nOrUndef(m.min_value);
    const max = nOrUndef(m.max_value);
    if (min !== undefined && n < min) return `Must be ≥ ${min}`;
    if (max !== undefined && n > max) return `Must be ≤ ${max}`;
    return "";
  };

  const validateAll = (): boolean => {
    const next: Record<number, string> = {};
    measures.forEach((m) => {
      const msg = validateOne(m, values[m.id] ?? "");
      if (msg) next[m.id] = msg;
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  useEffect(() => {
    if (!isOpen || !assetId) return;
    let cancelled = false;
    (async () => {
      setLoadingList(true);
      setLoadErr(null);
      setMeasures([]);
      setValues({});
      setErrors({});
      try {
        const data = await fetchAssetMeasures(assetId);
        if (cancelled) return;
        const list = data.results || [];
        setMeasures(list);
        const init: Record<number, string> = {};
        list.forEach((m: Measure) => (init[m.id] = ""));
        setValues(init);
      } catch (e: any) {
        if (!cancelled)
          setLoadErr(e?.response?.data?.detail || "Failed to load measures.");
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, assetId]);

  const handleChange = (m: Measure, raw: string) => {
    setValues((s) => ({ ...s, [m.id]: raw }));
    const msg = validateOne(m, raw);
    setErrors((s) => {
      const next = { ...s };
      if (msg) next[m.id] = msg;
      else delete next[m.id];
      return next;
    });
  };

  const handleBlur = (m: Measure) => {
    const raw = values[m.id] ?? "";
    const n = toNum(raw);
    if (Number.isNaN(n)) return;
    const min = nOrUndef(m.min_value);
    const max = nOrUndef(m.max_value);
    let clamped = n;
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;
    if (clamped !== n) {
      const fixed = String(clamped);
      setValues((s) => ({ ...s, [m.id]: fixed }));
      const msg = validateOne(m, fixed);
      setErrors((s) => {
        const next = { ...s };
        if (msg) next[m.id] = msg;
        else delete next[m.id];
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (!validateAll()) {
      showToast("Please fix the highlighted readings.", "error");
      return;
    }
    setSaving(true);
    try {
      const payloads = measures.map((m) => ({
        measure: m.id,
        reading_value: Math.round(Number(values[m.id]) * 10000) / 10000,
      }));
      const results = await Promise.allSettled(
        payloads.map((p) => createMeasureReading(p))
      );

      const apiErrs: Record<number, string> = {};
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          const resp = (r as any).reason?.response?.data || {};
          apiErrs[measures[i].id] =
            resp.reading_value?.[0] ||
            resp.non_field_errors?.[0] ||
            resp.detail ||
            "Save failed";
        }
      });
      setErrors(apiErrs);

      const ok = results.filter(
        (r) => r.status === "fulfilled"
      ) as PromiseFulfilledResult<{
        id: number;
        measure: number;
        reading_value: string;
        created_at: string;
      }>[];
      const fails = Object.keys(apiErrs).length;

      if (ok.length) {
        const latestISO = ok
          .map((r) => r.value.created_at)
          .sort()
          .slice(-1)[0];
        showToast(
          `Saved ${ok.length}/${measures.length} readings${
            fails ? ` (${fails} failed)` : ""
          }`,
          fails ? "warning" : "success"
        );
        onSaved?.(latestISO);
      } else {
        showToast("No readings were saved.", "error");
      }

      if (!fails) onClose();
    } catch (e: any) {
      showToast(e?.response?.data?.detail || "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Gauge className="w-5 h-5 text-blue-600" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">
              Take Readings
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-100"
          >
            ✕
          </button>
        </div>

        <div className="p-6">
          {loadingList && (
            <div className="text-center text-gray-600 py-8">
              Loading measures…
            </div>
          )}
          {loadErr && !loadingList && (
            <div className="text-red-600 bg-red-50 border border-red-200 rounded-lg p-4">
              {loadErr}
            </div>
          )}
          {!loadingList && !loadErr && measures.length === 0 && (
            <div className="text-center text-gray-600 py-8">
              No measures configured for this asset.
            </div>
          )}

          {!loadingList && measures.length > 0 && (
            <>
              <div className="grid grid-cols-1 gap-4">
                {measures.map((m) => {
                  const err = errors[m.id];
                  const min = nOrUndef(m.min_value);
                  const max = nOrUndef(m.max_value);
                  return (
                    <div
                      key={m.id}
                      className={`border rounded-lg p-4 ${
                        err ? "border-red-300" : "border-gray-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm text-gray-500">
                            {m.measure_type === "consumption"
                              ? "Consumption"
                              : "Non-consumption"}
                          </div>
                          <div className="text-base font-semibold text-gray-900">
                            {m.name}
                            {m.unit_type ? (
                              <span className="ml-2 text-gray-500 font-normal">
                                ({m.unit_type})
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {min !== undefined ? `Min ${min}` : "Min —"} ·{" "}
                            {max !== undefined ? `Max ${max}` : "Max —"}{" "}
                            {m.alert_below ? `· Alert < ${m.alert_below}` : ""}{" "}
                            {m.alert_above ? `· Alert > ${m.alert_above}` : ""}{" "}
                            {m.multiplier ? ` · x${m.multiplier}` : ""}
                          </div>
                        </div>
                        <div className="w-44">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min={min}
                            max={max}
                            value={values[m.id] ?? ""}
                            onChange={(e) => handleChange(m, e.target.value)}
                            onBlur={() => handleBlur(m)}
                            className={`w-full px-3 py-2 rounded border focus:outline-none focus:ring-2 ${
                              err
                                ? "border-red-300 focus:ring-red-300"
                                : "border-gray-300 focus:ring-blue-300"
                            }`}
                            placeholder="value"
                            disabled={saving}
                          />
                          {err && (
                            <div className="mt-1 text-xs text-red-600">
                              {err}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border bg-gray-50 hover:bg-gray-100"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                  disabled={
                    saving ||
                    measures.some((m) => (values[m.id] ?? "").trim() === "")
                  }
                >
                  {saving ? "Saving…" : "Save Readings"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ===================== Subviews ===================== */
function LocationOnlyView({ data }: { data: PublicData }) {
  const { location } = data;
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <MapPin className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">
                Asset Location
              </h1>
              <div className="text-gray-600 text-sm mt-0.5">
                {location.label}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5 text-sm">
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Site</div>
              <div className="font-medium text-gray-900">
                {location.site_name ?? location.site_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Building</div>
              <div className="font-medium text-gray-900">
                {location.building_name ?? location.building_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Floor</div>
              <div className="font-medium text-gray-900">
                {location.floor_name ?? location.floor_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Unit / Room</div>
              <div className="font-medium text-gray-900">
                {location.unit_name ?? location.unit_id}
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-gray-500 px-1">
          You’re viewing the public version. Log in to see full asset details.
        </div>
      </div>
    </div>
  );
}

function FullAssetView({
  data,
  client,
  onOpenReading,
  onChecklist,
}: {
  data: FullData;
  client: string;
  onOpenReading: () => void;
  onChecklist: () => void;
}) {
  const {
    asset,
    location,
    purchase_info,
    warranty_amc,
    attachments,
    measures,
  } = data;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10 space-y-6">
        {/* Header with buttons */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Gauge className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {asset.asset_name}
                </h1>
                <div className="text-gray-600 text-sm mt-0.5">
                  Asset ID: {asset.id} · Client: {client}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {asset.asset_reading && (
                <button
                  onClick={onOpenReading}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Gauge className="w-4 h-4" />
                  Take Reading
                </button>
              )}
              <button
                onClick={onChecklist}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700"
              >
                <CheckSquare className="w-4 h-4" />
                Checklist
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-4">
            <Badge
              label={asset.in_use ? "In Use" : "Not In Use"}
              tone={asset.in_use ? "green" : "gray"}
            />
            <Badge
              label={asset.critical ? "Critical" : "Normal"}
              tone={asset.critical ? "orange" : "gray"}
            />
            <Badge
              label={asset.asset_reading ? "Reading Enabled" : "No Readings"}
              tone={asset.asset_reading ? "blue" : "gray"}
            />
            <Badge
              label={asset.compliance ? "Compliance" : "No Compliance"}
              tone={asset.compliance ? "green" : "gray"}
            />
            {asset.breakdown && <Badge label="Breakdown" tone="orange" />}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5 text-sm">
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Brand</div>
              <div className="font-medium text-gray-900">
                {asset.brand || "—"}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Model</div>
              <div className="font-medium text-gray-900">
                {asset.model || "—"}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Serial</div>
              <div className="font-medium text-gray-900">
                {asset.serial || "—"}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Department</div>
              <div className="font-medium text-gray-900">
                {asset.department || "—"}
              </div>
            </div>
          </div>
        </div>

        {/* Location (now shows names with fallback like public) */}
        <SectionCard
          title={
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-gray-600" />
              Location
            </div>
          }
        >
          <div className="text-gray-900 font-medium">{location.label}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-sm">
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Site</div>
              <div className="font-medium text-gray-900">
                {location.site_name ?? location.site_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Building</div>
              <div className="font-medium text-gray-900">
                {location.building_name ?? location.building_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Floor</div>
              <div className="font-medium text-gray-900">
                {location.floor_name ?? location.floor_id}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border">
              <div className="text-gray-500">Unit / Room</div>
              <div className="font-medium text-gray-900">
                {location.unit_name ?? location.unit_id}
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Purchase Info */}
        <SectionCard
          title={
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-600" />
              Purchase Info
            </div>
          }
        >
          {!purchase_info ? (
            <div className="text-gray-500">No purchase info.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-gray-500">Cost</div>
                <div className="font-medium text-gray-900">
                  {fmt.money(purchase_info.cost)}
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-gray-500">PO Number</div>
                <div className="font-medium text-gray-900">
                  {purchase_info.po_number || "—"}
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-gray-500">Purchased</div>
                <div className="font-medium text-gray-900">
                  {fmt.date(purchase_info.purchase_date)}
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-gray-500">End of Life</div>
                <div className="font-medium text-gray-900">
                  {purchase_info.end_of_life || "—"}
                </div>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-gray-500">Vendor</div>
                <div className="font-medium text-gray-900">
                  {purchase_info.vendor_name || "—"}
                </div>
              </div>
            </div>
          )}
        </SectionCard>

        {/* Warranty / AMC */}
        <SectionCard
          title={
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-gray-600" />
              Warranty / AMC
            </div>
          }
        >
          {!warranty_amc?.length ? (
            <div className="text-gray-500">No AMC/Warranty rows.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600 border-b">
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2 pr-3">AMC Type</th>
                    <th className="py-2 pr-3">AMC Start</th>
                    <th className="py-2 pr-3">AMC End</th>
                    <th className="py-2 pr-3">Warranty Type</th>
                    <th className="py-2 pr-3">W Start</th>
                    <th className="py-2 pr-3">W End</th>
                    <th className="py-2 pr-3">Under Warranty</th>
                  </tr>
                </thead>
                <tbody>
                  {warranty_amc.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="py-2 pr-3">{row.amc_provider || "—"}</td>
                      <td className="py-2 pr-3">{row.amc_type || "—"}</td>
                      <td className="py-2 pr-3">{fmt.date(row.amc_start)}</td>
                      <td className="py-2 pr-3">{fmt.date(row.amc_end)}</td>
                      <td className="py-2 pr-3">{row.warranty_type || "—"}</td>
                      <td className="py-2 pr-3">
                        {fmt.date(row.warranty_start)}
                      </td>
                      <td className="py-2 pr-3">
                        {fmt.date(row.warranty_end)}
                      </td>
                      <td className="py-2 pr-3">
                        {fmt.bool(row.under_warranty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* Measures */}
        <SectionCard
          title={
            <div className="flex items-center gap-2">
              <Info className="w-5 h-5 text-gray-600" />
              Measures
            </div>
          }
        >
          {!measures?.length ? (
            <div className="text-gray-500">
              No measures configured for this asset.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600 border-b">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Unit</th>
                    <th className="py-2 pr-3">Min</th>
                    <th className="py-2 pr-3">Max</th>
                    <th className="py-2 pr-3">Alerts</th>
                    <th className="py-2 pr-3">Multiplier</th>
                    <th className="py-2 pr-3">Latest</th>
                  </tr>
                </thead>
                <tbody>
                  {measures.map((m) => (
                    <tr key={m.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium text-gray-900">
                        {m.name}
                      </td>
                      <td className="py-2 pr-3">
                        {m.measure_type === "consumption"
                          ? "Consumption"
                          : "Non-consumption"}
                      </td>
                      <td className="py-2 pr-3">{m.unit_type}</td>
                      <td className="py-2 pr-3">{m.min_value ?? "—"}</td>
                      <td className="py-2 pr-3">{m.max_value ?? "—"}</td>
                      <td className="py-2 pr-3">
                        {m.alert_below ? `Below < ${m.alert_below}` : ""}
                        {m.alert_below && m.alert_above ? " · " : ""}
                        {m.alert_above ? `Above > ${m.alert_above}` : ""}
                        {!m.alert_below && !m.alert_above ? "—" : ""}
                      </td>
                      <td className="py-2 pr-3">{m.multiplier ?? "—"}</td>
                      <td className="py-2 pr-3">
                        {m.latest_reading?.value ?? "—"}{" "}
                        <span className="text-gray-500">
                          {m.latest_reading?.value ? m.unit_type : ""}
                        </span>
                        <div className="text-xs text-gray-500">
                          {m.latest_reading?.at
                            ? fmt.dateTime(m.latest_reading.at)
                            : ""}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

/* ===================== Main page (auth-aware fetch + buttons) ===================== */
export default function PublicAssetPage() {
  const navigate = useNavigate();

  const [mode, setMode] = useState<"full" | "public" | "error">("public");
  const [data, setData] = useState<FullData | PublicData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showReading, setShowReading] = useState(false);

  const { a, c, t } = useMemo(() => {
    const u = new URL(window.location.href);
    return {
      a: u.searchParams.get("a") || "",
      c: u.searchParams.get("c") || "",
      t: u.searchParams.get("t") || "",
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      setData(null);

      if (!a || !c || !t) {
        setMode("error");
        setError("Missing QR params (a, c, t).");
        return;
      }

      const apiBase = getApiBase();
      const { access } = getAuthFromStorage();

      // Try FULL first if we have a token
      if (access) {
        try {
          const res = await fetch(
            `${apiBase}/api/public/asset-or-location/?a=${encodeURIComponent(
              a
            )}`,
            {
              headers: { Authorization: `Bearer ${access}` },
            }
          );

          if (res.ok) {
            const body = (await res.json()) as FullData;
            if (!cancelled) {
              setMode("full");
              setData(body);
              return;
            }
          } else if (res.status === 401 || res.status === 403) {
            throw new Error("unauthorized");
          }
        } catch {
          // fall through to public
        }
      }

      // Public fallback (location-only)
      try {
        const resPub = await fetch(
          `${apiBase}/api/public/asset-or-location/?a=${encodeURIComponent(
            a
          )}&c=${encodeURIComponent(c)}&t=${encodeURIComponent(t)}`
        );
        const body = await resPub.json();
        if (!resPub.ok)
          throw new Error(body?.detail || "Failed to load public data");
        if (!cancelled) {
          setMode("public");
          setData(body as PublicData);
        }
      } catch (e: any) {
        if (!cancelled) {
          setMode("error");
          setError(e?.message || "Public load failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [a, c, t]);

  // UI states
  if (mode === "error") {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-2xl mx-auto px-4 py-10">
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 flex gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5" />
            <div>
              <div className="font-semibold">Unable to load</div>
              <div className="text-sm mt-1">{error}</div>
              <div className="text-xs text-red-700 mt-2">
                Ensure your link has valid <code>a</code>, <code>c</code>, and{" "}
                <code>t</code>. If you have an account, log in and refresh.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 py-10">
          <div className="animate-pulse space-y-4">
            <div className="h-9 bg-gray-200 rounded w-2/3" />
            <div className="h-40 bg-gray-200 rounded" />
            <div className="h-40 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  // Actions (only available in FULL mode)
  const openReading = () => setShowReading(true);
  const goChecklist = () => {
    const assetId = (data as FullData).asset.id;
    navigate(`/assets/${assetId}/checklist`, {
      state: { asset: (data as FullData).asset },
    });
  };

  return mode === "full" ? (
    <>
      <FullAssetView
        data={data as FullData}
        client={c}
        onOpenReading={openReading}
        onChecklist={goChecklist}
      />
      <MultiReadingModal
        isOpen={showReading}
        assetId={(data as FullData).asset.id}
        onClose={() => setShowReading(false)}
        onSaved={() => {}}
      />
    </>
  ) : (
    <LocationOnlyView data={data as PublicData} />
  );
}
