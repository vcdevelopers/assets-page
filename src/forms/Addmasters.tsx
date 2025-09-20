import React from "react";
import TextInput from "../components/TextInput";
import Select from "../components/Select";
import RadioButton from "../components/RadioButton";
import { showToast } from "../utils/toast";

import {
  AllAssetBySite,
  GetAssetTypes,
  GetAssetCategories,
  GetAssetGroups,
  GetAssetSubgroups,
  CreateMaster,
  ToMasterBody,
  GetBuildingsBySite,
  GetFloorsByBuilding,
  GetUnitsByFloor,
} from "../api/endpoints";
import { INVENTORY_TYPE_OPTIONS, type InventoryType } from "../api/endpoints";

interface FormData {
  inventoryType: "" | InventoryType; // spares/consumable
  criticality: "yes" | "no" | "";
  minOrderLevel: string;
  expiryDate: string;

  assetName: string; // "id - name"
  code: string;
  serialNumber: string;

  // taxonomy (cascading)
  assetType: string; // "id - name"
  assetCategory: string; // "id - name"
  group: string; // "id - name"
  subgroup: string; // "id - name"

  // location (cascading)
  building: string; // "id - name"
  floor: string; // "id - name"
  locationUnit: string; // "id - name"

  minStockLevel: string;
  sacHsnCode: string;
  cost: string;
  sgstRate: string;
  cgstRate: string;
  igstRate: string;
}

interface DirectionRow {
  id: string;
  step: string; // shown as free text (e.g., "1", "A1", etc.). Empty = will auto-number on save
  instruction: string;
}

interface AddMastersProps {
  onSubmit: (created: any) => void;
}

const initialState: FormData = {
  inventoryType: "",
  criticality: "",
  minOrderLevel: "",
  expiryDate: "",
  assetName: "",
  code: "",
  serialNumber: "",
  assetType: "",
  assetCategory: "",
  group: "",
  subgroup: "",
  building: "",
  floor: "",
  locationUnit: "",
  minStockLevel: "",
  sacHsnCode: "",
  cost: "",
  sgstRate: "",
  cgstRate: "",
  igstRate: "",
};

// helpers
const labelToId = (v?: string | null) => {
  if (!v) return null;
  const m = v.match(/^(\d+)\s*-/);
  return m ? Number(m[1]) : null;
};
const stripLabel = (v?: string | null) =>
  v ? String(v).replace(/^\d+\s*-\s*/, "") : "";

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

const parsePercentOrNumber = (v: string): number | null => {
  if (!v) return null;
  const cleaned = v.replace("%", "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

const toIntOrNull = (v: string) =>
  v && /^\d+$/.test(v.trim()) ? Number(v.trim()) : null;

const Addmasters: React.FC<AddMastersProps> = ({ onSubmit }) => {
  const [formState, setFormState] = React.useState<FormData>(initialState);

  // dynamic options (assets + taxonomy)
  const [assetOptions, setAssetOptions] = React.useState<string[]>([]);
  const [typeOptions, setTypeOptions] = React.useState<string[]>([]);
  const [categoryOptions, setCategoryOptions] = React.useState<string[]>([]);
  const [groupOptions, setGroupOptions] = React.useState<string[]>([]);
  const [subgroupOptions, setSubgroupOptions] = React.useState<string[]>([]);

  // dynamic options (locations)
  const [buildingOptions, setBuildingOptions] = React.useState<string[]>([]);
  const [floorOptions, setFloorOptions] = React.useState<string[]>([]);
  const [locationUnitOptions, setLocationUnitOptions] = React.useState<
    string[]
  >([]);

  // NEW: Directions (Path) builder
  const [directionRows, setDirectionRows] = React.useState<DirectionRow[]>([]);

  const [saving, setSaving] = React.useState(false);

  // Load assets + types + buildings once
  React.useEffect(() => {
    (async () => {
      try {
        const assets = await AllAssetBySite(undefined, { page_size: 1000 });
        setAssetOptions(
          (assets || []).map(
            (a: any) => `${a.id} - ${a.asset_name ?? a.name ?? "-"}`
          )
        );
      } catch {
        setAssetOptions([]);
      }

      try {
        const types = await GetAssetTypes();
        setTypeOptions((types || []).map((t: any) => `${t.id} - ${t.name}`));
      } catch {
        setTypeOptions([]);
      }

      try {
        const buildings = await GetBuildingsBySite();
        setBuildingOptions((buildings || []).map(makeLabel));
      } catch {
        setBuildingOptions([]);
      }
    })();
  }, []);

  // cascade: Asset Type -> Asset Category
  React.useEffect(() => {
    setFormState((p) => ({ ...p, assetCategory: "", group: "", subgroup: "" }));
    setCategoryOptions([]);
    setGroupOptions([]);
    setSubgroupOptions([]);

    const typeId = labelToId(formState.assetType);
    if (!typeId) return;

    (async () => {
      try {
        const cats = await GetAssetCategories(typeId);
        setCategoryOptions((cats || []).map((c: any) => `${c.id} - ${c.name}`));
      } catch {
        setCategoryOptions([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.assetType]);

  // cascade: Asset Category -> Group
  React.useEffect(() => {
    setFormState((p) => ({ ...p, group: "", subgroup: "" }));
    setGroupOptions([]);
    setSubgroupOptions([]);

    const catId = labelToId(formState.assetCategory);
    if (!catId) return;

    (async () => {
      try {
        const groups = await GetAssetGroups(catId);
        setGroupOptions((groups || []).map((g: any) => `${g.id} - ${g.name}`));
      } catch {
        setGroupOptions([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.assetCategory]);

  // cascade: Group -> Subgroup
  React.useEffect(() => {
    setFormState((p) => ({ ...p, subgroup: "" }));
    setSubgroupOptions([]);

    const groupId = labelToId(formState.group);
    if (!groupId) return;

    (async () => {
      try {
        const sgs = await GetAssetSubgroups(groupId);
        setSubgroupOptions((sgs || []).map((s: any) => `${s.id} - ${s.name}`));
      } catch {
        setSubgroupOptions([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.group]);

  // cascade: Building -> Floors
  React.useEffect(() => {
    setFormState((p) => ({ ...p, floor: "", locationUnit: "" }));
    setFloorOptions([]);
    setLocationUnitOptions([]);

    const buildingId = labelToId(formState.building);
    if (!buildingId) return;

    (async () => {
      try {
        const floors = await GetFloorsByBuilding(buildingId);
        setFloorOptions((floors || []).map(makeLabel));
      } catch {
        setFloorOptions([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.building]);

  // cascade: Floor -> Units
  React.useEffect(() => {
    setFormState((p) => ({ ...p, locationUnit: "" }));
    setLocationUnitOptions([]);

    const floorId = labelToId(formState.floor);
    if (!floorId) return;

    (async () => {
      try {
        const units = await GetUnitsByFloor(floorId);
        setLocationUnitOptions((units || []).map(makeLabel));
      } catch {
        setLocationUnitOptions([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.floor]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setFormState((prev) => ({
      ...prev,
      [name]:
        type === "checkbox" && "checked" in e.target
          ? (e.target as HTMLInputElement).checked
          : value,
    }));
  };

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

  // validation
  const validate = () => {
    if (!formState.assetName?.trim()) {
      showToast("Asset Name is required", "error");
      return false;
    }
    if (!formState.inventoryType) {
      showToast("Inventory Type is required", "error");
      return false;
    }
    if (!formState.code.trim()) {
      showToast("Code is required", "error");
      return false;
    }
    if (!labelToId(formState.building)) {
      showToast("Please select Building", "error");
      return false;
    }
    if (!labelToId(formState.floor)) {
      showToast("Please select Floor", "error");
      return false;
    }
    if (!labelToId(formState.locationUnit)) {
      showToast("Please select Unit (Location)", "error");
      return false;
    }
    if (formState.subgroup && !formState.group) {
      showToast("Please select Group before Subgroup", "error");
      return false;
    }
    if (formState.group && !formState.assetCategory) {
      showToast("Please select Asset Category before Group", "error");
      return false;
    }
    if (formState.assetCategory && !formState.assetType) {
      showToast("Please select Asset Type before Asset Category", "error");
      return false;
    }
    if (formState.expiryDate) {
      const d = new Date(formState.expiryDate);
      if (isNaN(d.getTime())) {
        showToast("Expiry Date is invalid", "error");
        return false;
      }
    }
    const ints = [
      ["Min. Order Level", formState.minOrderLevel],
      ["Min. Stock Level", formState.minStockLevel],
    ] as const;
    for (const [label, v] of ints) {
      if (v && !/^\d+$/.test(v.trim())) {
        showToast(`${label} must be a whole number`, "error");
        return false;
      }
    }
    const sgst = parsePercentOrNumber(formState.sgstRate);
    const cgst = parsePercentOrNumber(formState.cgstRate);
    const igst = parsePercentOrNumber(formState.igstRate);
    if (formState.sgstRate && sgst === null) {
      showToast("SGST Rate must be a valid number", "error");
      return false;
    }
    if (formState.cgstRate && cgst === null) {
      showToast("CGST Rate must be a valid number", "error");
      return false;
    }
    if (formState.igstRate && igst === null) {
      showToast("IGST Rate must be a valid number", "error");
      return false;
    }
    if (formState.cost && isNaN(Number(formState.cost))) {
      showToast("Cost must be a valid number", "error");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!validate()) return;

    try {
      setSaving(true);

      const base = ToMasterBody({
        ...formState,
        asset: formState.assetName,
        subGroup: formState.subgroup,
      });

      const sgst = parsePercentOrNumber(formState.sgstRate);
      const cgst = parsePercentOrNumber(formState.cgstRate);
      const igst = parsePercentOrNumber(formState.igstRate);

      const payload: any = {
        ...base,

        name: stripLabel(formState.assetName) || base["name"] || formState.code,
        code: formState.code,
        serial_number: formState.serialNumber || null,
        inventory_type: formState.inventoryType,
        expiry_date: formState.expiryDate || null,
        status: "Active",

        criticality: formState.criticality === "yes",

        building_id: labelToId(formState.building),
        floor_id: labelToId(formState.floor),
        unit_id: labelToId(formState.locationUnit),

        min_order_level: toIntOrNull(formState.minOrderLevel),
        min_stock_level: toIntOrNull(formState.minStockLevel),

        sac_hsn_code: formState.sacHsnCode || null,
        cost: formState.cost ? Number(formState.cost) : null,
        sgst_rate: sgst,
        cgst_rate: cgst,
        igst_rate: igst,

        asset_type_id: labelToId(formState.assetType) ?? base["asset_type_id"],
        asset_category_id:
          labelToId(formState.assetCategory) ?? base["asset_category_id"],
        group_id: labelToId(formState.group) ?? base["group_id"],
        subgroup_id: labelToId(formState.subgroup) ?? base["subgroup_id"],

        asset_name:
          stripLabel(formState.assetName) || base["asset_name"] || null,
      };

      // Directions → path map
      const pathMap = buildDirectionsMap();
      if (pathMap) {
        payload.path = pathMap; // e.g., { "1": "take right", "2": "take left" }
      }

      // prune legacy fields your backend doesn't accept
      delete payload.unit;
      delete payload.category;
      delete payload.quantity;

      const created = await CreateMaster(payload);
      showToast("Saved successfully", "success");
      onSubmit(created);
      setFormState(initialState);
      setDirectionRows([]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        (err?.response?.data &&
        typeof err.response.data === "object" &&
        Object.keys(err.response.data).length
          ? `${Object.keys(err.response.data)[0]}: ${
              Array.isArray(
                err.response.data[Object.keys(err.response.data)[0]]
              )
                ? err.response.data[Object.keys(err.response.data)[0]][0]
                : String(err.response.data[Object.keys(err.response.data)[0]])
            }`
          : "") ||
        err?.message ||
        "Failed to save";
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white p-6 rounded shadow max-w-6xl mx-auto mt-4"
      style={{ fontFamily: "'PT Sans', sans-serif" }}
    >
      {/* Basic Information Header */}
      <div className="bg-gray-200 px-4 py-2 mb-4">
        <h2 className="text-center font-semibold text-gray-700">
          Basic Information
        </h2>
      </div>

      {/* Basic Information Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Select
          label="Inventory Type:"
          name="inventoryType"
          value={formState.inventoryType}
          onChange={handleChange}
          options={INVENTORY_TYPE_OPTIONS.map((o) => o.value)}
        />

        <div className="flex items-center gap-4">
          <label className="text-sm mb-11 font-medium text-gray-700 whitespace-nowrap">
            Criticality:
          </label>
          <RadioButton
            name="criticality"
            label=""
            value={formState.criticality}
            options={[
              { label: "Yes", value: "yes" },
              { label: "No", value: "no" },
            ]}
            onChange={handleChange}
          />
        </div>

        <TextInput
          label="Min. Order Level:"
          name="minOrderLevel"
          value={formState.minOrderLevel}
          onChange={handleChange}
        />

        <TextInput
          label="Expiry Date:"
          name="expiryDate"
          type="date"
          value={formState.expiryDate}
          onChange={handleChange}
        />

        {/* Location cascade */}
        <Select
          label="Building:"
          name="building"
          value={formState.building}
          onChange={handleChange}
          options={buildingOptions}
        />
        <Select
          label="Floor:"
          name="floor"
          value={formState.floor}
          onChange={handleChange}
          options={floorOptions}
        />
        <Select
          label="Unit (Location):"
          name="locationUnit"
          value={formState.locationUnit}
          onChange={handleChange}
          options={locationUnitOptions}
        />
      </div>

      {/* NEW: Directions (Path) */}
      <div className="bg-gray-200 px-4 py-2 mb-4">
        <h2 className="text-center font-semibold text-gray-700">
          Directions (Path)
        </h2>
      </div>

      <div className="mb-6">
        <p className="text-sm text-gray-600 mb-3">
          Add step-by-step directions to reach this item (saved to{" "}
          <code>path</code> as a map). Example: step “1” → “take right”.
        </p>

        {directionRows.length === 0 && (
          <div className="text-sm text-gray-500 mb-3">
            No directions yet. Click “Add Direction”.
          </div>
        )}

        {directionRows.map((row, idx) => (
          <div
            key={row.id}
            className="flex flex-col md:flex-row gap-2 items-start md:items-center mb-2"
          >
            <input
              type="text"
              value={row.step}
              onChange={(e) =>
                updateDirectionRow(row.id, "step", e.target.value)
              }
              placeholder="Step (e.g., 1)"
              className="w-28 px-3 py-2 border border-gray-300 rounded-md"
            />
            <input
              type="text"
              value={row.instruction}
              onChange={(e) =>
                updateDirectionRow(row.id, "instruction", e.target.value)
              }
              placeholder="Instruction (e.g., take right)"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => moveDirection(row.id, -1)}
                className="px-3 py-2 bg-gray-200 rounded hover:bg-gray-300"
                title="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => moveDirection(row.id, +1)}
                className="px-3 py-2 bg-gray-200 rounded hover:bg-gray-300"
                title="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => removeDirectionRow(row.id)}
                className="px-3 py-2 bg-red-500 text-white rounded hover:bg-red-600"
                title="Remove"
              >
                Remove
              </button>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={addDirectionRow}
          className="mt-2 px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
        >
          Add Direction
        </button>
      </div>

      {/* Tax Section Header */}
      <div className="bg-gray-200 px-4 py-2 mb-4">
        <h2 className="text-center font-semibold text-gray-700">Tax Section</h2>
      </div>

      {/* Tax / taxonomy / identifiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <Select
          label="Asset Name:"
          name="assetName"
          value={formState.assetName}
          onChange={handleChange}
          options={assetOptions}
        />

        <TextInput
          label="Code:"
          name="code"
          value={formState.code}
          onChange={handleChange}
        />

        <TextInput
          label="Serial Number:"
          name="serialNumber"
          value={formState.serialNumber}
          onChange={handleChange}
        />

        <Select
          label="Asset Type:"
          name="assetType"
          value={formState.assetType}
          onChange={handleChange}
          options={typeOptions}
        />

        <Select
          label="Asset Category:"
          name="assetCategory"
          value={formState.assetCategory}
          onChange={handleChange}
          options={categoryOptions}
        />

        <Select
          label="Group:"
          name="group"
          value={formState.group}
          onChange={handleChange}
          options={groupOptions}
        />

        <Select
          label="Subgroup:"
          name="subgroup"
          value={formState.subgroup}
          onChange={handleChange}
          options={subgroupOptions}
        />

        <TextInput
          label="Min. Stock Level:"
          name="minStockLevel"
          value={formState.minStockLevel}
          onChange={handleChange}
        />
        <TextInput
          label="SAC/HSN Code:"
          name="sacHsnCode"
          value={formState.sacHsnCode}
          onChange={handleChange}
        />

        <TextInput
          label="Cost:"
          name="cost"
          value={formState.cost}
          onChange={handleChange}
        />

        <Select
          label="SGST Rate:"
          name="sgstRate"
          value={formState.sgstRate}
          onChange={handleChange}
          options={["5%", "12%", "18%"]}
        />
        <TextInput
          label="CGST Rate:"
          name="cgstRate"
          value={formState.cgstRate}
          onChange={handleChange}
        />
        <TextInput
          label="IGST Rate:"
          name="igstRate"
          value={formState.igstRate}
          onChange={handleChange}
        />
      </div>

      <div className="flex justify-center mt-6">
        <button
          type="submit"
          disabled={saving}
          className={`${
            saving ? "bg-indigo-300" : "bg-indigo-400 hover:bg-indigo-500"
          } text-white px-10 py-2 rounded`}
        >
          {saving ? "Saving..." : "Submit"}
        </button>
      </div>
    </form>
  );
};

export default Addmasters;
