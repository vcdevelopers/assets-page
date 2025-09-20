import React from "react";
import TextInput from "../components/TextInput";
import Select from "../components/Select";
import { showToast } from "../utils/toast";
import {
  GetMasters,
  SuggestMasters,
  CreateGRN,
  type InventoryMaster,
  type GRN,
  readSiteId,
  INVENTORY_TYPE_OPTIONS,
  type InventoryType,
  GetBuildingsBySite,
  GetFloorsByBuilding,
  GetUnitsByFloor,
  GetSuppliers,
} from "../api/endpoints";

type Option = { value: number; label: string };

function toOptions(masters: InventoryMaster[]): Option[] {
  return masters.map((m) => ({
    value: m.id,
    label: `${m.name} [${m.code}]`,
  }));
}

const makeLabel = (obj: any) => {
  const n =
    obj?.name ??
    obj?.label ??
    obj?.floor_name ??
    obj?.unit_name ??
    obj?.title ??
    obj?.number ??
    obj?.code ??
    "";
  return `${obj?.id} - ${String(n || "").trim() || obj?.id}`;
};

interface DirectionRow {
  id: string;
  step: string;
  instruction: string;
}

type Props = { onSubmit: (created: GRN) => void; onCancel?: () => void };

const Addgrn: React.FC<Props> = ({ onSubmit, onCancel }) => {
  // existing masters
  const [masters, setMasters] = React.useState<Option[]>([]);
  const [loadingMasters, setLoadingMasters] = React.useState(false);

  // choose existing OR smart-create
  const [masterId, setMasterId] = React.useState<number | "">("");
  const [invName, setInvName] = React.useState("");
  const [invType, setInvType] = React.useState<InventoryType>("consumable");
  const [invCode, setInvCode] = React.useState("");

  // snapshot (Site hidden, still used)
  const [siteId] = React.useState<number>(readSiteId());

  // cascading location selects
  const [buildingId, setBuildingId] = React.useState<number | "">("");
  const [floorId, setFloorId] = React.useState<number | "">("");
  const [unitId, setUnitId] = React.useState<number | "">("");
  const [buildingOptions, setBuildingOptions] = React.useState<Option[]>([]);
  const [floorOptions, setFloorOptions] = React.useState<Option[]>([]);
  const [unitOptions, setUnitOptions] = React.useState<Option[]>([]);

  // NEW: Directions (Path) builder
  const [directionRows, setDirectionRows] = React.useState<DirectionRow[]>([]);

  // bucket identity
  const [batchCode, setBatchCode] = React.useState("");
  const [serialNumber, setSerialNumber] = React.useState("");
  const [expiryDate, setExpiryDate] = React.useState("");

  // invoice & cost
  const [poId, setPoId] = React.useState<number | "">("");
  const [supplierId, setSupplierId] = React.useState<number | "">("");
  const [supplierOptions, setSupplierOptions] = React.useState<Option[]>([]);
  const [invoiceNumber, setInvoiceNumber] = React.useState("");
  const [invoiceDate, setInvoiceDate] = React.useState("");
  const [invoiceAmount, setInvoiceAmount] = React.useState<string>("");

  const PAYMENT_MODE_OPTIONS = ["Online", "Cash", "Cheque"] as const;
  const [paymentMode, setPaymentMode] =
    React.useState<(typeof PAYMENT_MODE_OPTIONS)[number]>("Cash");

  const [quantityReceived, setQuantityReceived] = React.useState<string>("");
  const [unitCost, setUnitCost] = React.useState<string>("");

  const [sgstRate, setSgstRate] = React.useState<string>("0");
  const [cgstRate, setCgstRate] = React.useState<string>("0");
  const [igstRate, setIgstRate] = React.useState<string>("0");

  const [saving, setSaving] = React.useState(false);

  // load masters
  React.useEffect(() => {
    (async () => {
      try {
        setLoadingMasters(true);
        const res = await GetMasters({
          site_id: siteId,
          page_size: 500,
          ordering: "name",
          status: "Active",
        });
        const items = Array.isArray(res) ? res : res.results || [];
        setMasters(toOptions(items as InventoryMaster[]));
      } catch {
        setMasters([]);
      } finally {
        setLoadingMasters(false);
      }
    })();
  }, [siteId]);

  // load suppliers once
  React.useEffect(() => {
    (async () => {
      try {
        const list = await GetSuppliers({ page_size: 500 });
        setSupplierOptions(
          (Array.isArray(list) ? list : list?.results || []).map((s: any) => ({
            value: s.id,
            label: s.name,
          }))
        );
      } catch {
        setSupplierOptions([]);
      }
    })();
  }, []);

  // load buildings once
  React.useEffect(() => {
    (async () => {
      try {
        const buildings = await GetBuildingsBySite();
        setBuildingOptions(
          (buildings || []).map((b: any) => ({
            value: b.id,
            label: makeLabel(b),
          }))
        );
      } catch {
        setBuildingOptions([]);
      }
    })();
  }, []);

  // cascade: building -> floors
  React.useEffect(() => {
    setFloorId("");
    setUnitId("");
    setFloorOptions([]);
    setUnitOptions([]);

    if (!buildingId) return;

    (async () => {
      try {
        const floors = await GetFloorsByBuilding(Number(buildingId));
        setFloorOptions(
          (floors || []).map((f: any) => ({ value: f.id, label: makeLabel(f) }))
        );
      } catch {
        setFloorOptions([]);
      }
    })();
  }, [buildingId]);

  // cascade: floor -> units
  React.useEffect(() => {
    setUnitId("");
    setUnitOptions([]);

    if (!floorId) return;

    (async () => {
      try {
        const units = await GetUnitsByFloor(Number(floorId));
        setUnitOptions(
          (units || []).map((u: any) => ({ value: u.id, label: makeLabel(u) }))
        );
      } catch {
        setUnitOptions([]);
      }
    })();
  }, [floorId]);

  // suggest new when typing invName
  const [suggest, setSuggest] = React.useState<InventoryMaster[]>([]);
  React.useEffect(() => {
    let t: number | undefined;
    if (!invName || masterId) {
      setSuggest([]);
      return;
    }
    t = window.setTimeout(async () => {
      try {
        const list = await SuggestMasters(invName, siteId);
        setSuggest(list.slice(0, 10));
      } catch {
        setSuggest([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [invName, masterId, siteId]);

  // ====== Directions helpers ======
  const addDirectionRow = () => {
    setDirectionRows((rows) => [
      ...rows,
      {
        id: crypto.randomUUID?.() || String(Date.now() + Math.random()),
        step: String(rows.length + 1),
        instruction: "",
      },
    ]);
  };

  const updateDirectionRow = (
    id: string,
    field: "step" | "instruction",
    value: string
  ) => {
    setDirectionRows((rows) =>
      rows.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const removeDirectionRow = (id: string) => {
    setDirectionRows((rows) => rows.filter((r) => r.id !== id));
  };

  const moveDirection = (id: string, dir: -1 | 1) => {
    setDirectionRows((rows) => {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx < 0) return rows;
      const swapWith = idx + dir;
      if (swapWith < 0 || swapWith >= rows.length) return rows;
      const next = [...rows];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  };

  const buildDirectionsMap = () => {
    const map: Record<string, string> = {};
    directionRows.forEach((r, i) => {
      const key = (r.step || "").trim() || String(i + 1);
      const val = (r.instruction || "").trim();
      if (val) map[key] = val;
    });
    return Object.keys(map).length ? map : null;
  };

  const validate = () => {
    if (!masterId && !invName.trim())
      return (
        showToast("Pick a product or enter Inventory Name", "error"), false
      );

    if (!supplierId) return showToast("Supplier is required", "error"), false;

    if (!invoiceNumber.trim())
      return showToast("Invoice Number is required", "error"), false;

    if (!invoiceDate)
      return showToast("Invoice Date is required", "error"), false;

    if (!quantityReceived || Number(quantityReceived) <= 0)
      return showToast("Quantity received must be > 0", "error"), false;

    if (unitCost === "" || Number(unitCost) < 0)
      return showToast("Unit cost must be ≥ 0", "error"), false;

    return true;
  };

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    const payload = {
      // smart-create OR existing
      master: masterId ? Number(masterId) : undefined,
      inventory_name: !masterId ? invName.trim() : undefined,
      inventory_type: !masterId ? invType : undefined,
      inventory_code: !masterId && invCode ? invCode.trim() : undefined,

      // vendor / invoice
      purchase_order_id: poId ? Number(poId) : null,
      supplier_id: supplierId ? Number(supplierId) : undefined,
      invoice_number: invoiceNumber.trim(),
      invoice_date: invoiceDate,
      invoice_amount:
        invoiceAmount || String(Number(quantityReceived) * Number(unitCost)),

      payment_mode: paymentMode,

      // received details
      quantity_received: Number(quantityReceived),
      unit_cost: unitCost,
      sgst_rate: sgstRate || "0",
      cgst_rate: cgstRate || "0",
      igst_rate: igstRate || "0",

      // target bucket identity
      batch_code: batchCode || null,
      serial_number: serialNumber || null,
      expiry_date: expiryDate || null,

      // snapshot location
      site_id: siteId || null,
      building_id: buildingId ? Number(buildingId) : null,
      floor_id: floorId ? Number(floorId) : null,
      unit_id: unitId ? Number(unitId) : null,

      // NEW: Directions path
      path: buildDirectionsMap(),
    } as const;

    try {
      setSaving(true);
      const grn = await CreateGRN(payload);
      showToast("GRN created", "success");
      onSubmit(grn);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        (err?.response?.data && typeof err.response.data === "object"
          ? JSON.stringify(err.response.data)
          : err?.message) ||
        "Failed to save GRN";
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={onSave}
      className="bg-white p-6 rounded-lg shadow-sm max-w-6xl mx-auto border border-gray-200"
      style={{ fontFamily: "'PT Sans', sans-serif" }}
    >
      <h3 className="text-xl font-semibold mb-6 text-gray-800 border-b border-gray-200 pb-3">
        Create GRN
      </h3>

      {/* Product Section */}
      <div className="bg-gray-50 px-4 py-3 rounded-lg mb-4 border border-gray-200">
        <h4 className="font-medium text-gray-700">Product Information</h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-2">
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Pick Existing Product
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            value={masterId}
            onChange={(e) =>
              setMasterId(e.target.value ? Number(e.target.value) : "")
            }
            disabled={loadingMasters}
          >
            <option value="">— Select product —</option>
            {masters.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Or New Product Name
          </label>
          <input
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            placeholder="Enter product name"
            value={invName}
            onChange={(e) => {
              setInvName(e.target.value);
              if (masterId) setMasterId("");
            }}
          />
          {!masterId && invName && suggest.length > 0 && (
            <div className="mt-2 border border-gray-200 rounded-md bg-white max-h-48 overflow-auto shadow-sm">
              {suggest.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                  onClick={() => {
                    setMasterId(m.id);
                    setInvName("");
                  }}
                >
                  {m.name}{" "}
                  <span className="text-xs text-gray-500">[{m.code}]</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {!masterId && (
          <>
            <div>
              <label className="text-sm text-gray-600 block mb-2 font-medium">
                Inventory Type
              </label>
              <select
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
                value={invType}
                onChange={(e) => setInvType(e.target.value as InventoryType)}
              >
                {INVENTORY_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-gray-600 block mb-2 font-medium">
                Inventory Code (optional)
              </label>
              <input
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
                placeholder="PRODUCT-001"
                value={invCode}
                onChange={(e) => setInvCode(e.target.value)}
              />
            </div>
          </>
        )}
      </div>

      {/* Location Section */}
      <div className="bg-gray-50 px-4 py-3 rounded-lg mb-4 border border-gray-200">
        <h4 className="font-medium text-gray-700">Location Information</h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Building
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            value={buildingId}
            onChange={(e) =>
              setBuildingId(e.target.value ? Number(e.target.value) : "")
            }
          >
            <option value="">— Select building —</option>
            {buildingOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Floor
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent disabled:bg-gray-100"
            value={floorId}
            onChange={(e) =>
              setFloorId(e.target.value ? Number(e.target.value) : "")
            }
            disabled={!buildingId}
          >
            <option value="">— Select floor —</option>
            {floorOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Unit
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent disabled:bg-gray-100"
            value={unitId}
            onChange={(e) =>
              setUnitId(e.target.value ? Number(e.target.value) : "")
            }
            disabled={!floorId}
          >
            <option value="">— Select unit —</option>
            {unitOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* NEW: Directions Section */}
      <div className="bg-gray-50 px-4 py-3 rounded-lg mb-4 border border-gray-200">
        <h4 className="font-medium text-gray-700">
          Directions to Item Location
        </h4>
      </div>
      <div className="mb-6">
        <p className="text-sm text-gray-600 mb-4">
          Add step-by-step directions to help locate this item in the selected
          location.
        </p>

        {directionRows.length === 0 && (
          <div className="text-sm text-gray-500 mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            No directions added yet. Click "Add Direction Step" to begin.
          </div>
        )}

        <div className="space-y-3">
          {directionRows.map((row, idx) => (
            <div
              key={row.id}
              className="flex flex-col sm:flex-row gap-3 p-4 bg-gray-50 rounded-lg border border-gray-200"
            >
              <div className="flex-shrink-0">
                <label className="text-xs text-gray-500 block mb-1">Step</label>
                <input
                  type="text"
                  value={row.step}
                  onChange={(e) =>
                    updateDirectionRow(row.id, "step", e.target.value)
                  }
                  placeholder={`${idx + 1}`}
                  className="w-20 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-500"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs text-gray-500 block mb-1">
                  Instruction
                </label>
                <input
                  type="text"
                  value={row.instruction}
                  onChange={(e) =>
                    updateDirectionRow(row.id, "instruction", e.target.value)
                  }
                  placeholder="e.g., Turn right at the main entrance"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-500"
                />
              </div>
              <div className="flex gap-2 items-end">
                <button
                  type="button"
                  onClick={() => moveDirection(row.id, -1)}
                  className="px-3 py-2 bg-gray-200 text-gray-600 rounded-md hover:bg-gray-300 transition-colors"
                  title="Move up"
                  disabled={idx === 0}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveDirection(row.id, +1)}
                  className="px-3 py-2 bg-gray-200 text-gray-600 rounded-md hover:bg-gray-300 transition-colors"
                  title="Move down"
                  disabled={idx === directionRows.length - 1}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => removeDirectionRow(row.id)}
                  className="px-3 py-2 bg-red-100 text-red-600 rounded-md hover:bg-red-200 transition-colors"
                  title="Remove"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addDirectionRow}
          className="mt-4 px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors"
        >
          + Add Direction Step
        </button>
      </div>

      {/* Invoice & Costs Section */}
      <div className="bg-gray-50 px-4 py-3 rounded-lg mb-4 border border-gray-200">
        <h4 className="font-medium text-gray-700">
          Invoice & Cost Information
        </h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <TextInput
          label="PO ID"
          name="po"
          value={String(poId)}
          onChange={(e) => setPoId(e.target.value)}
        />

        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Supplier *
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            value={supplierId}
            onChange={(e) =>
              setSupplierId(e.target.value ? Number(e.target.value) : "")
            }
          >
            <option value="">— Select supplier —</option>
            {supplierOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <TextInput
          label="Invoice Number *"
          name="inv"
          value={invoiceNumber}
          onChange={(e) => setInvoiceNumber(e.target.value)}
        />
        <TextInput
          label="Invoice Date *"
          name="invdate"
          type="date"
          value={invoiceDate}
          onChange={(e) => setInvoiceDate(e.target.value)}
        />
        <TextInput
          label="Invoice Amount (optional)"
          name="invamt"
          value={String(invoiceAmount)}
          onChange={(e) => setInvoiceAmount(e.target.value)}
        />

        <div>
          <label className="text-sm text-gray-600 block mb-2 font-medium">
            Payment Mode
          </label>
          <select
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            value={paymentMode}
            onChange={(e) =>
              setPaymentMode(
                e.target.value as (typeof PAYMENT_MODE_OPTIONS)[number]
              )
            }
          >
            {PAYMENT_MODE_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <TextInput
          label="Quantity Received *"
          name="qty"
          value={String(quantityReceived)}
          onChange={(e) =>
            setQuantityReceived(e.target.value.replace(/[^\d.]/g, ""))
          }
        />
        <TextInput
          label="Unit Cost *"
          name="unit_cost"
          value={String(unitCost)}
          onChange={(e) => setUnitCost(e.target.value.replace(/[^\d.]/g, ""))}
        />

        <TextInput
          label="SGST %"
          name="sgst"
          value={String(sgstRate)}
          onChange={(e) => setSgstRate(e.target.value.replace(/[^\d.]/g, ""))}
        />
        <TextInput
          label="CGST %"
          name="cgst"
          value={String(cgstRate)}
          onChange={(e) => setCgstRate(e.target.value.replace(/[^\d.]/g, ""))}
        />
        <TextInput
          label="IGST %"
          name="igst"
          value={String(igstRate)}
          onChange={(e) => setIgstRate(e.target.value.replace(/[^\d.]/g, ""))}
        />
      </div>

      {/* Stock Bucket Section */}
      <div className="bg-gray-50 px-4 py-3 rounded-lg mb-4 border border-gray-200">
        <h4 className="font-medium text-gray-700">Stock Bucket Information</h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <TextInput
          label="Batch Code"
          name="batch"
          value={batchCode}
          onChange={(e) => setBatchCode(e.target.value)}
        />
        <TextInput
          label="Serial Number"
          name="serial"
          value={serialNumber}
          onChange={(e) => setSerialNumber(e.target.value)}
        />
        <TextInput
          label="Expiry Date"
          name="exp"
          type="date"
          value={expiryDate}
          onChange={(e) => setExpiryDate(e.target.value)}
        />
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-gray-200">
        {onCancel && (
          <button
            type="button"
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className={`px-8 py-2 rounded-md transition-colors ${
            saving
              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
              : "bg-gray-600 hover:bg-gray-700 text-white"
          }`}
        >
          {saving ? "Saving..." : "Create GRN"}
        </button>
      </div>
    </form>
  );
};

export default Addgrn;
