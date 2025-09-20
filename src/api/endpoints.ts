import {
  AccountInstance,
  AssetInstance,
  OperationsInstance,
  VendorInstance,
} from "../api/axiosInstance";

/* ───────────────────────── utils ───────────────────────── */
// const CS_KEY = "current_site";
// const unwrap = (data: any) =>
//   Array.isArray(data) ? data : data?.results ?? data ?? [];

// function readSiteId(defaultId = 1): number {
//   try {
//     const raw =
//       localStorage.getItem(CS_KEY) ||
//       (() => {
//         const m = document.cookie.match(/(?:^|; )current_site=([^;]*)/);
//         return m ? decodeURIComponent(m[1]) : null;
//       })();
//     if (!raw) return defaultId;
//     const cs = JSON.parse(raw as string);
//     const sid = Number(cs?.site_id ?? defaultId);
//     return Number.isFinite(sid) ? sid : defaultId;
//   } catch {
//     return defaultId;
//   }
// }
/* utils for site id ------------------------------------------ */
const CS_KEY = "current_site";

function safeParseJSON(s?: string | null) {
  if (!s) return null;
  try { return JSON.parse(s); } catch {}
  // sometimes cookies are URI-encoded
  try { return JSON.parse(decodeURIComponent(s)); } catch {}
  // sometimes folks store base64
  try { return JSON.parse(atob(s)); } catch {}
  return null;
}

function readCurrentSiteObject(): any {
  // 1) localStorage
  const ls = localStorage.getItem(CS_KEY);
  const obj1 = safeParseJSON(ls);
  if (obj1 && typeof obj1 === "object") return obj1;

  // 2) cookie
  const m = document.cookie.match(/(?:^|;\s*)current_site=([^;]+)/);
  const rawCookie = m ? m[1] : null;
  const obj2 = safeParseJSON(rawCookie);
  if (obj2 && typeof obj2 === "object") return obj2;

  // 3) last resort: sometimes it's inside "auth"
  const auth = safeParseJSON(localStorage.getItem("auth"));
  return auth || null;
}

export function readSiteId(defaultId = 1): number {
  const cs = readCurrentSiteObject();

  const candidates = [
    cs?.site_id,
    cs?.siteId,
    cs?.site?.id,
    cs?.id,                          // when the whole object *is* the site
    cs?.tenant?.site_id,
    cs?.tenant?.site?.id,
  ].filter((v) => v != null);

  const sid = Number(candidates[0]);
  if (Number.isFinite(sid) && sid > 0) return sid;

  console.warn(
    "[site] Falling back to default site id:",
    defaultId,
    "current_site object was:",
    cs
  );
  return defaultId;
}


/* ─────────────────────── locations ─────────────────────── */
export const GetBuildingsBySite = async (siteId?: number) => {
  const sid = siteId ?? readSiteId();
  const { data } = await AccountInstance.get(
    `/global/buildings/by-site/${sid}/`
  );
  return unwrap(data);
};

export const GetFloorsByBuilding = async (buildingId: number) => {
  const { data } = await AccountInstance.get(
    `/global/floors/by-building/${buildingId}/`
  );
  return unwrap(data);
};

export const GetUnitsByFloor = async (floorId: number) => {
  const { data } = await AccountInstance.get(
    `/global/units/by-floor/${floorId}/`
  );
  return unwrap(data);
};

export const GetBuildingsByID = async (id: number) => {
  if (id == null) return null;
  const { data } = await AccountInstance.get(`/global/buildings/${id}/`);
  return data;
};

export const GetFloorsByID = async (id: number) => {
  if (id == null) return null;
  const { data } = await AccountInstance.get(`/global/floors/${id}/`);
  return data;
};

export const GetUnitsByID = async (id: number) => {
  if (id == null) return null;
  const { data } = await AccountInstance.get(`/global/units/${id}/`);
  return data;
};

export const GlobalLocation = async (siteId?: number) => {
  const sid = siteId ?? readSiteId();
  const { data } = await AssetInstance.get(`/Global-locations/by-site/${sid}/`);
  return unwrap(data);
};

export const GetLocationsBySite = async (siteId?: number) => {
  const sid = siteId ?? readSiteId();
  const { data } = await AssetInstance.get(`/Global-locations/by-site/${sid}/`);
  return unwrap(data);
};

/* ─────────────────────── assets ────────────────────────── */
export const AllAssetBySite = async (
  siteId?: number,
  queryParams: Record<string, any> = {}
) => {
  const sid = siteId ?? readSiteId();
  const { data } = await AssetInstance.get("/all-assets/", {
    params: { site_id: sid, ...queryParams },
  });
  return unwrap(data);
};

export const createBulkAsset = (formData: FormData) => {
  // Let axios set the correct multipart boundary automatically
  return AssetInstance.post("/Bulk-Asset-Create/", formData);
};

export const GetAssetTypes = async (siteId?: number) => {
  const sid = siteId ?? readSiteId();
  const { data } = await AssetInstance.get("/asset-types/", {
    params: { site_id: sid },
  });
  return unwrap(data);
};
export const GetAssetCategories = async (assetTypeId?: number) => {
  const params = assetTypeId ? { asset_type_id: assetTypeId } : undefined;
  const { data } = await AssetInstance.get("/asset-categories/", { params });
  return unwrap(data);
};

export const GetAssetGroups = async (categoryId?: number) => {
  const params = categoryId ? { category_id: categoryId } : undefined;
  const { data } = await AssetInstance.get("/asset-groups/", { params });
  return unwrap(data);
};

export const GetAssetSubgroups = async (groupId?: number) => {
  const params = groupId ? { group_id: groupId } : undefined;
  const { data } = await AssetInstance.get("/asset-subgroups/", { params });
  return unwrap(data);
};

export const GetAssetsByLocation = async (locationId: number) => {
  const { data } = await AssetInstance.get(
    `/assets/by-location/${locationId}/`
  );
  return unwrap(data);
};

/* ─────────────────────── AMC/Warranty ──────────────────── */
export const CreateAMCInAsset = async (
  assetId: number,
  body: any,
  isMultipart = false
) => {
  const url = `/Create-AMC-inAsset/`;

  let finalBody: any;
  if (isMultipart) {
    if (body instanceof FormData) {
      body.set("asset", String(assetId));
      finalBody = body;
    } else {
      const fd = new FormData();
      Object.entries(body || {}).forEach(([k, v]) => fd.append(k, v as any));
      fd.append("asset", String(assetId));
      finalBody = fd;
    }
  } else {
    finalBody = { ...(body || {}), asset: assetId };
  }

  const headers = isMultipart
    ? { "Content-Type": "multipart/form-data" }
    : undefined;

  const { data } = await AssetInstance.post(url, finalBody, { headers });
  return data;
};

export type AMCStatusParams = {
  site_id: number;
  status?: "expired" | "active" | "all";
  kind?: "amc" | "warranty" | "both";
  as?: "amcs" | "assets";
  date?: string;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
};

export const getAMCStatus = async (params: AMCStatusParams) => {
  const { data } = await AssetInstance.get("/asset/status/", { params });
  return data;
};

export type AMCDueFilters = {
  building_id?: number;
  floor_id?: number;
  unit_id?: number;
  asset_type?: number;
  category?: number;
  group?: number;
  subgroup?: number;
  vendor?: string;
  amc_type?: string;
  under_warranty?: boolean | "1" | "0" | "true" | "false" | "yes" | "no";
};

export type AMCDueParams = AMCDueFilters & {
  site_id: number;
  days?: number;
  as?: "assets" | "amcs";
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
};

export const getAMCDueSoon = async (params: AMCDueParams) => {
  const { data } = await AssetInstance.get("/asset/amc-due/", { params });
  return data;
};

// Convenience: auto-inject current site when you don't want to pass it
export const getAMCStatusForCurrentSite = async (
  params: Omit<AMCStatusParams, "site_id">
) => getAMCStatus({ site_id: readSiteId(), ...params });

export const getAMCDueSoonForCurrentSite = async (
  params: Omit<AMCDueParams, "site_id">
) => getAMCDueSoon({ site_id: readSiteId(), ...params });

/* ─────────────────────── operations / vendors ──────────── */
export const getGroup = async () => {
  const { data } = await OperationsInstance.get("/groups/");
  return unwrap(data);
};

export const getSupplier = async () => {
  const { data } = await VendorInstance.get("/vendors/", {
    params: { party_type: "supplier" },
  });
  return unwrap(data);
};

export const getSupervisor = async () => {
  const { data } = await VendorInstance.get("/vendors/", {
    params: { party_type: "vendor" },
  });
  return unwrap(data);
};

export const GetSuppliers = async () => {
  const { data } = await VendorInstance.get("/vendors/", {
    params: { party_type: "supplier" },
  });
  return unwrap(data);
};


export const postChecklistBundle = async (payload: any) => {
  const { data } = await OperationsInstance.post(
    "/checklists/bundle/",
    payload
  );
  return data;
};

export const GetChecklist = async () => {
  const { data } = await OperationsInstance.get(
    "/checklists/with-group-count/"
  );
  return unwrap(data);
};

export const postChecklistAssociationsBulk = async (payload: any) =>
  (await OperationsInstance.post("/checklist-associations/bulk/", payload))
    .data;

export const getUsersWithPermission = async (
  moduleCodes: string | string[]
) => {
  const joined = Array.isArray(moduleCodes)
    ? moduleCodes.join(",")
    : moduleCodes;
  const { data } = await AccountInstance.get("/users/with-permission/", {
    params: { module_codes: joined },
  });
  return data?.users ?? [];
};

/* ─────────────────────── autofill / measures ───────────── */
export async function AutofillAsset(query: string) {
  const res = await AssetInstance.get("/api/assets/autofill/", {
    params: { q: query },
  });
  return res.data as {
    query: string;
    candidates: {
      brand: string;
      model: string;
      capacity_value: string;
      capacity_unit: string;
      purchase_cost: string;
      currency?: string;
      url?: string;
    }[];
  };
}

export const GetAssociationChecklist = async (checklistId: number) => {
  const { data } = await OperationsInstance.get(
    "/checklist-associations/by-checklist",
    { params: { checklist: checklistId } }
  );
  return unwrap(data);
};

export async function fetchAssetMeasures(
  assetId: number,
  params: { page?: number; page_size?: number } = {}
) {
  const { data } = await AssetInstance.get(`/assets/${assetId}/measures/`, {
    params: { page_size: 1000, ...params },
  });
  return data as {
    count: number;
    next: string | null;
    previous: string | null;
    results: Array<{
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
    }>;
  };
}

export async function createMeasureReading(input: {
  measure: number; // backend expects `measure`
  reading_value: number;
}) {
  const { data } = await AssetInstance.post(`/measure-readings/`, input);
  return data as {
    id: number;
    measure: number;
    reading_value: string;
    created_at: string;
  };
}

export const TakeReading = async (
  payload:
    | { measure: number; reading_value: number }
    | { measure_id: number; reading_value: number }
) => {
  const body =
    "measure" in payload
      ? payload
      : {
          measure: (payload as any).measure_id,
          reading_value: payload.reading_value,
        };

  const { data } = await AssetInstance.post("/measure-readings/", body);
  return data;
};

/* ─────────────────────── schedules / runs ──────────────── */
export async function getChecklistsByScheduleRun(
  assetId: number,
  params?: { month?: string; date?: string; status?: string }
) {
  const { data } = await OperationsInstance.get(
    "/checklists/by-schedule-run/",
    {
      params: { asset_id: assetId, ...(params || {}) },
    }
  );
  return data;
}

export async function submitRunBulk(
  runId: number,
  payload: { answers: any[]; finalize?: boolean }
) {
  const { data } = await OperationsInstance.post(
    `/runs/${runId}/submit/bulk`,
    payload
  );
  return data;
}



export const getAssetQRUrl = (id: number, withLabel = true) => {
  const base = (AssetInstance.defaults.baseURL || "").replace(/\/$/, "");
  const q = withLabel ? "?label=1" : "";
  return `${base}/assets/${id}/qr/${q}`;
};

export const getLocationQRUrl = (id: number, withLabel = true) => {
  const base = (AssetInstance.defaults.baseURL || "").replace(/\/$/, "");
  const q = withLabel ? "?label=1" : "";
  return `${base}/locations/${id}/qr/${q}`;
};


// --- QR utils ---------------------------------------------------------------
function getClientUsernameFromLocal(): string | undefined {
  try {
    const raw = localStorage.getItem("current_site");
    if (!raw) return undefined;
    const obj = JSON.parse(raw);
    // your screenshot shape: { tenant: { client_username: "Samsung", ... } }
    return obj?.tenant?.client_username || obj?.client_username;
  } catch {
    return undefined;
  }
}

/** Download an Asset QR (PNG) with auth headers using AssetInstance */
export async function downloadAssetQR(
  assetId: number,
  opts?: { fileName?: string; label?: boolean }
) {
  const client = getClientUsernameFromLocal();
  if (!client) throw new Error("client_username not found in localStorage.current_site");

  const { fileName = `asset-${assetId}-qr.png`, label = true } = opts || {};
  const res = await AssetInstance.get(`/assets/${assetId}/qr/`, {
    params: { client, label: label ? "1" : "0" },
    responseType: "blob", // IMPORTANT to get PNG
  });

  const blob = new Blob([res.data], { type: "image/png" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/** (optional) Download a Location QR similarly */
export async function downloadLocationQR(
  locationId: number,
  opts?: { fileName?: string; label?: boolean }
) {
  const client = getClientUsernameFromLocal();
  if (!client) throw new Error("client_username not found in localStorage.current_site");

  const { fileName = `location-${locationId}-qr.png`, label = true } = opts || {};
  const res = await AssetInstance.get(`/locations/${locationId}/qr/`, {
    params: { client, label: label ? "1" : "0" },
    responseType: "blob",
  });

  const blob = new Blob([res.data], { type: "image/png" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}




type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export const INVENTORY_TYPE_OPTIONS = [
  { value: "spares", label: "Spares" },
  { value: "consumable", label: "Consumable" },
] as const;
export type InventoryType = (typeof INVENTORY_TYPE_OPTIONS)[number]["value"];

export type InventoryMaster = {
  id: number;
  name: string;
  code: string;
  serial_number?: string | null;
  inventory_type: InventoryType;
  expiry_date?: string | null;
  status: "Active" | "Inactive";
  created_at: string;
  site_id?: number | null;

  // optional / extra
  criticality?: boolean;
  min_order_level?: number | null;
  quantity?: number | null; // read-only from backend snapshot
  min_stock_level?: number | null;
  unit?: string | null;

  // labels (if you use them) + misc
  asset_name?: string | null;
  group_name?: number | string | null;
  subgroup_name?: string | null;

  sac_hsn_code?: string | null;
  cost?: string;
  sgst_rate?: string;
  cgst_rate?: string;
  igst_rate?: string;
  total_quantity?: number;

  // ★ taxonomy ids (nullable)
  asset_type_id?: number | null;
  asset_category_id?: number | null;
  group_id?: number | null;
  subgroup_id?: number | null;
};

// --- helpers (place near the other utils at top) ---
export const unwrap = <T = any>(data: any): T =>
  (Array.isArray(data) ? data : (data?.results ?? data ?? [])) as T;

// Suggest for GRN product picker (hits /api/inventory/masters/suggest/)
export async function SuggestMasters(q: string, siteId?: number) {
  const { data } = await AssetInstance.get<InventoryMaster[]>(
    "/inventory/masters/suggest/",
    { params: { q, site_id: siteId ?? readSiteId() } }
  );
  return unwrap<InventoryMaster[]>(data);
}



export const ToMasterBody = (f: any): Partial<InventoryMaster> => ({
  name: f?.name,
  code: f?.code,
  serial_number: f?.serialNumber ?? f?.serial_number ?? null,
  inventory_type: (f?.inventoryType ?? f?.inventory_type) as
    | InventoryType
    | undefined,
  expiry_date: f?.expiryDate ?? f?.expiry_date ?? null,
  status: (f?.status ?? "Active") as "Active" | "Inactive",

  unit: f?.unit,
  min_order_level: f?.minOrderLevel ?? f?.min_order_level,
  min_stock_level: f?.minStockLevel ?? f?.min_stock_level,
  cost: f?.cost,
  sgst_rate: f?.sgst_rate ?? f?.sgstRate,
  cgst_rate: f?.cgst_rate ?? f?.cgstRate,
  igst_rate: f?.igst_rate ?? f?.igstRate,

  // optional label
  asset_name:
    f?.asset_name ??
    (typeof f?.asset === "string"
      ? String(f.asset).replace(/^\d+\s*-\s*/, "")
      : null),

  // taxonomy ids (support multiple naming styles from forms)
  asset_type_id:
    f?.asset_type_id ??
    f?.assetTypeId ??
    (typeof f?.assetType === "string"
      ? Number((f.assetType.match(/^(\d+)/) || [])[1]) || null
      : null),

  asset_category_id:
    f?.asset_category_id ??
    f?.assetCategoryId ??
    (typeof f?.assetCategory === "string"
      ? Number((f.assetCategory.match(/^(\d+)/) || [])[1]) || null
      : null),

  group_id:
    f?.group_id ??
    f?.groupId ??
    (typeof f?.group === "string"
      ? Number((f.group.match(/^(\d+)/) || [])[1]) || null
      : null),

  subgroup_id:
    f?.subgroup_id ??
    f?.subGroupId ??
    (typeof f?.subGroup === "string"
      ? Number((f.subGroup.match(/^(\d+)/) || [])[1]) || null
      : null),
});



export type StockEntry = {
  id: number;
  master: number;
  master_name: string;
  master_code: string;
  batch_code: string | null;
  serial_number: string | null;
  quantity: number;
  expiry_date: string | null; // "YYYY-MM-DD" or null
  status: "Active" | "Inactive";
  site_id?: number | null;
  building_id?: number | null;
  floor_id?: number | null;
  unit_id?: number | null;
  created_at: string;
};

/* ===== (optional) snake-case mappers from form payloads ===== */

export function ToStockBody(formValues: any): Partial<StockEntry> {
  // Map your form fields -> API fields. Adjust names if your form differs.
  return {
    master: Number(formValues.master),
    batch_code: formValues.batch_code || null,
    serial_number: formValues.serial_number || null,
    quantity: Number(formValues.quantity || 0),
    expiry_date: formValues.expiry_date || null,
    status: formValues.status || "Active",
    site_id: formValues.site_id ?? null,
    building_id: formValues.building_id ?? null,
    floor_id: formValues.floor_id ?? null,
    unit_id: formValues.unit_id ?? null,
  };
}


export async function GetMasters(params?: {
  site_id?: number;
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  status?: "Active" | "Inactive";
  inventory_type?: InventoryType;
}) {
  const { data } = await AssetInstance.get("/inventory/masters/", { params });
  if (Array.isArray(data)) {
    return { count: data.length, next: null, previous: null, results: data };
  }
  return {
    count: data?.count ?? data?.results?.length ?? 0,
    next: data?.next ?? null,
    previous: data?.previous ?? null,
    results: data?.results ?? (Array.isArray(data) ? data : []),
  };
}



export async function CreateMaster(body: Partial<InventoryMaster>) {
  const payload = { site_id: (body as any)?.site_id ?? readSiteId(), ...body };
  const { data } = await AssetInstance.post<InventoryMaster>(
    "/inventory/masters/",
    payload
  );
  return data;
}

export async function UpdateMaster(id: number, body: Partial<InventoryMaster>) {
  const { data } = await AssetInstance.patch<InventoryMaster>(
    `/inventory/masters/${id}/`,
    body
  );
  return data;
}


export async function CreateMasterFromForm(formValues: any) {
  return CreateMaster(ToMasterBody(formValues));
}
export async function UpdateMasterFromForm(id: number, formValues: any) {
  return UpdateMaster(id, ToMasterBody(formValues));
}

export async function GetMasterByCode(code: string) {
  const { data } = await AssetInstance.get<InventoryMaster>(
    `/inventory/masters/by-code/${encodeURIComponent(code)}/`
  );
  return data;
}



// endpoints.ts
export async function GetStocks(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  status?: "Active" | "Inactive";
  master?: number;
  site_id?: number;
  building_id?: number;
  floor_id?: number;
  unit_id?: number;
  batch_code?: string;
  serial_number?: string;
}) {
  const { data } = await AssetInstance.get(
    "/inventory/stocks/",
    { params }
  );

  // Normalize shapes: paginated | array | single object
  if (Array.isArray(data)) {
    return { count: data.length, results: data };
  }
  if (data && typeof data === "object" && "results" in data) {
    return data; // already paginated
  }
  if (data && typeof data === "object" && "id" in data) {
    return { count: 1, results: [data] }; // safety: single object
  }
  return { count: 0, results: [] };
}


export async function CreateStock(body: Partial<StockEntry>) {
  const { data } = await AssetInstance.post<StockEntry>(
    "/inventory/stocks/",
    body
  );
  return data;
}

export async function DeleteStock(id: number) {
  await AssetInstance.delete(`/inventory/stocks/${id}/`);
}

export async function UpdateStock(id: number, body: Partial<StockEntry>) {
  const { data } = await AssetInstance.patch<StockEntry>(
    `/inventory/stocks/${id}/`,
    body
  );
  return data;
}

/** Convenience: list stocks for a master via custom action */
export async function GetStocksByMaster(
  masterId: number,
  params?: { page?: number; page_size?: number; ordering?: string }
) {
  const { data } = await AssetInstance.get<Paginated<StockEntry>>(
    `/inventory/stocks/by-master/${masterId}/`,
    { params }
  );
  return data;
}

/* ============================ GRN / GDN ========================== */

export type GDN = {
  id: number;
  gdn_number: string;
  stock_entry: number;   // FK id
  dispatched_date: string; // YYYY-MM-DD
  quantity_dispatched: number;
  receiver_id: number;
  created_at: string;
};




/* ============================ GRN / GDN ========================== */

// ⚠️ Updated GRN type to match backend serializer fields
export type GRN = {
  id: number;
  master: number;               // product FK
  stock: number | null;         // stock bucket FK (created/attached server-side)
  purchase_order_id: number | null;
  supplier_id: number;
  invoice_number: string;
  invoice_date: string;         // YYYY-MM-DD
  invoice_amount: string;
  payment_mode: string;

  quantity_received: number;
  unit_cost: string;
  sgst_rate?: string;
  cgst_rate?: string;
  igst_rate?: string;

  // placement / bucket identity snapshot
  batch_code?: string | null;
  serial_number?: string | null;
  expiry_date?: string | null;

  site_id?: number | null;
  building_id?: number | null;
  floor_id?: number | null;
  unit_id?: number | null;

  created_at: string;
};

// Payload for creating GRN (supports smart-create)
export type GRNCreatePayload = {
  // EITHER master OR inventory_name (+ optional type/code)
  master?: number;
  inventory_name?: string;                      // write-only helper for smart-create
  inventory_type?: "spares" | "consumable";     // default "consumable" if omitted
  inventory_code?: string;

  purchase_order_id?: number | null;
  supplier_id: number;
  invoice_number: string;
  invoice_date: string;                         // YYYY-MM-DD
  invoice_amount: string | number;
  payment_mode: string;

  quantity_received: number;
  unit_cost: string | number;
  sgst_rate?: string | number;
  cgst_rate?: string | number;
  igst_rate?: string | number;

  // target bucket identity (server will get/create matching Stock bucket)
  batch_code?: string | null;
  serial_number?: string | null;
  expiry_date?: string | null;

  // location snapshot
  site_id?: number | null;
  building_id?: number | null;
  floor_id?: number | null;
  unit_id?: number | null;

  // rarely used: directly reference an existing bucket
  stock?: number | null;
};

export async function GetGRNs(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  supplier_id?: number;
  purchase_order_id?: number;
  master?: number;
}) {
  const { data } = await AssetInstance.get<Paginated<GRN>>(
    "/inventory/grns/",
    { params }
  );
  return data;
}

export async function CreateGRN(body: GRNCreatePayload) {
  const { data } = await AssetInstance.post<GRN>("/inventory/grns/", body);
  return data;
}

export async function UpdateGRN(id: number, body: Partial<GRN>) {
  const { data } = await AssetInstance.patch<GRN>(
    `/inventory/grns/${id}/`,
    body
  );
  return data;
}



/* GDN */
export async function GetGDNs(params?: {
  page?: number;
  search?: string;
  ordering?: string;
  receiver_id?: number;
  stock_entry?: number;
}) {
  const { data } = await AssetInstance.get<Paginated<GDN>>(
    "/inventory/gdns/",
    { params }
  );
  return data;
}
export async function CreateGDN(body: Partial<GDN>) {
  const { data } = await AssetInstance.post<GDN>("/inventory/gdns/", body);
  return data;
}
export async function UpdateGDN(id: number, body: Partial<GDN>) {
  const { data } = await AssetInstance.patch<GDN>(
    `/inventory/gdns/${id}/`,
    body
  );
  return data;
}




export async function CreateStockFromForm(formValues: any) {
  return CreateStock(ToStockBody(formValues));
}

export async function UpdateStockFromForm(id: number, formValues: any) {
  return UpdateStock(id, ToStockBody(formValues));
}


export async function GetMaster(id: number) {
  const { data } = await AssetInstance.get<InventoryMaster>(
    `/inventory/masters/${id}/`
  );
  return data;
}

/** Delete a master (DRF destroy) */
export async function DeleteMaster(id: number) {
  await AssetInstance.delete(`/inventory/masters/${id}/`);
}


// in your endpoints file

