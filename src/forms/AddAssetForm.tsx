// src/pages/AddAssetForm.tsx
import React, { useState, useEffect } from "react";
import { getAuthState } from "../services/loginService";
import Select from "../components/Select";
import TextInput from "../components/TextInput";
import RadioButton from "../components/RadioButton";
import FileUpload from "../components/FileUpload";
import ToggleSwitch from "../components/ToggleSwitch";
import DatePicker from "../components/DatePicker";
import { useNavigate } from "react-router-dom";
import { FaTrash } from "react-icons/fa";
import Tabs from "../components/Tabs";

import {
  AutofillAsset,
  createBulkAsset,
  GetAssetTypes,
  GetAssetCategories,
  GetAssetGroups,
  GetAssetSubgroups,
  GetBuildingsBySite,
  GetFloorsByBuilding,
  GetUnitsByFloor,
  GlobalLocation,
} from "../api/endpoints";

import { showToast } from "../utils/toast";

type TabType = "Assets" | "AMC" | "Checklist" | "PPM" | "Stock Items";

interface AddAssetFormProps {
  initialData?: any;
  onClose?: () => void;
}

const vendorOptions = ["Vendor 1", "Vendor 2"];
const poOptions = ["PO 1", "PO 2"];
const specialOptions: string[] = [];
const departmentOptions = ["Department 1", "Department 2"];

const SITE_ID = 1;

type RadioOption = { label: string; value: string };

type MeasureRow = {
  name: string;
  unitType: string;
  min: string;
  max: string;
  alertBelow: string;
  alertAbove: string;
  multiplier: string;
  checkPrevious: boolean;
  [key: string]: string | boolean;
};

type FileState = {
  invoice: FileList | null;
  insurance: FileList | null;
  manuals: FileList | null;
  other: FileList | null;
};

type AutoCandidate = {
  brand: string;
  model: string;
  capacity_value: string;
  capacity_unit: string;
  purchase_cost: string;
  currency?: string;
  url?: string;
};

// --- buildAssetBundleFormData helper (ADD this near top, above the component) ---
const buildAssetBundleFormData = (
  asset: any,
  purchase: any | null,
  warranty: any | null,
  measure: any | null,
  files: { invoice: FileList | null; insurance: FileList | null; manuals: FileList | null; other: FileList | null }
): FormData => {
  const fd = new FormData();

  // JSON parts
  fd.append("Asset", JSON.stringify(asset));
  if (purchase) fd.append("AssetPurchaseInfo", JSON.stringify(purchase));
  if (warranty) fd.append("AssetWarrantyAMC", JSON.stringify(warranty));
  if (measure) fd.append("AssetMeasure", JSON.stringify(measure));

  // Files (field names must match what backend reads with request.FILES.getlist())
  const attachmentsMeta: Array<{ type: string; filename: string }> = [];

  const appendBucket = (key: keyof typeof files, fieldName: string) => {
    const list = files[key];
    if (list && list.length) {
      Array.from(list).forEach((file) => {
        fd.append(fieldName, file); // e.g. 'invoice', 'insurance', 'manuals', 'other'
        attachmentsMeta.push({ type: fieldName, filename: file.name });
      });
    }
  };

  appendBucket("invoice", "invoice");
  appendBucket("insurance", "insurance");
  appendBucket("manuals", "manuals");
  appendBucket("other", "other");

  if (attachmentsMeta.length) {
    fd.append("AssetAttachment", JSON.stringify(attachmentsMeta));
  }

  return fd;
};

// ✅ new type for path rows
type PathRow = { order: string; text: string };

const AddAssetForm: React.FC<AddAssetFormProps> = ({
  initialData,
  onClose,
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>("Assets");
  const [submitting, setSubmitting] = useState(false);

  const [assetTypeOptions, setAssetTypeOptions] = useState<string[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [groupOptions, setGroupOptions] = useState<string[]>([]);
  const [subGroupOptions, setSubGroupOptions] = useState<string[]>([]);

  const [buildingOptions, setBuildingOptions] = useState<string[]>([]);
  const [floorOptions, setFloorOptions] = useState<string[]>([]);
  const [unitOptions, setUnitOptions] = useState<string[]>([]); // used for both location Units and measure UnitType (as requested)

  const [afOpen, setAfOpen] = useState(false);
  const [afLoading, setAfLoading] = useState(false);
  const [afResults, setAfResults] = useState<AutoCandidate[]>([]);

  // State for collapsible sections
  const [sectionStates, setSectionStates] = useState({
    assetInfo: true,
    purchaseInfo: false,
    amcWarranty: false,
    maintenance: false,
    additionalInfo: false,
    attachments: false,
  });

  const toggleSection = (section: keyof typeof sectionStates) => {
    setSectionStates((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const [form, setForm] = useState({
    building: "",
    floor: "",
    unit: "",
    vendor: "",
    po: "",
    latitude: "0",
    longitude: "0",
    altitude: "0",
    breakdown: false,
    inUse: false,
    assetName: "",
    brand: "",
    model: "",
    serial: "",
    assetType: "",
    category: "",
    group: "",
    subGroup: "",
    capacity: "",
    capacityUnit: "",
    department: "",
    critical: "No",
    assetReading: "No",
    compliance: "No",
    locationName: "",
  });

  const [files, setFiles] = useState<FileState>({
    invoice: null,
    insurance: null,
    manuals: null,
    other: null,
  });

  const [purchase, setPurchase] = useState({
    cost: "",
    poNumber: "",
    purchaseDate: "",
    endOfLife: "",
    vendorName: "",
  });

  const [warranty, setWarranty] = useState({
    warrantyType: "",
    warrantyStart: "",
    warrantyEnd: "",
    underWarranty: "",
    amcType: "",
    amcStart: "",
    amcEnd: "",
    amcProvider: "",
  });

  const [additional, setAdditional] = useState({
    maintainedBy: "",
    monitoredBy: "",
    managedBy: "",
  });

  const [consumptionMeasures, setConsumptionMeasures] = useState<MeasureRow[]>([
    {
      name: "",
      unitType: "",
      min: "",
      max: "",
      alertBelow: "",
      alertAbove: "",
      multiplier: "",
      checkPrevious: false,
    },
  ]);
  const [nonConsumptionMeasures, setNonConsumptionMeasures] = useState<
    MeasureRow[]
  >([
    {
      name: "",
      unitType: "",
      min: "",
      max: "",
      alertBelow: "",
      alertAbove: "",
      multiplier: "",
      checkPrevious: false,
    },
  ]);

  // ✅ Path rows state
  const [pathRows, setPathRows] = useState<PathRow[]>([
    { order: "", text: "" },
  ]);

  const yesNoToBool = (v: string) => v === "Yes";
  const emptyToNull = (v: string) => (v?.trim() ? v : null);
  const numOrNull = (v: string) => (v?.trim() ? Number(v) : null);

  // ✅ only accept "id - name" pattern; avoids grabbing numbers from names
  const labelToId = (v: string): number | null => {
    if (!v) return null;
    const m = v.match(/^(\d+)\s*-/);
    return m ? Number(m[1]) : null;
  };
  const mustId = (label: string, fieldLabel: string): number => {
    const id = labelToId(label);
    if (!id) throw new Error(`${fieldLabel} is required`);
    return id;
  };

  // Open modal + fetch suggestions using the asset name
  const handleAutoFillSearch = async () => {
    const q = form.assetName.trim();
    if (q.length < 3) {
      showToast("Type at least 3 characters in Asset Name.", "error");
      return;
    }
    try {
      setAfOpen(true);
      setAfLoading(true);
      const data = await AutofillAsset(q);
      setAfResults(data?.candidates || []);
      if (!data?.candidates?.length) {
        showToast(
          "No matches found. Try a more specific name or model.",
          "error"
        );
      }
    } catch (err: any) {
      showToast(
        `Auto-fill failed: ${
          err?.response?.data?.detail || err?.message || "Request failed"
        }`,
        "error"
      );
    } finally {
      setAfLoading(false);
    }
  };

  // ------------------ useEffects ------------------
  useEffect(() => {
    (async () => {
      try {
        const data = await GetAssetTypes(SITE_ID);
        setAssetTypeOptions(data.map((t: any) => `${t.id} - ${t.name}`));
      } catch (err) {
        showToast("❌ Failed to load Asset Types", "error");
        console.error(err);
      }
    })();
  }, []);

  useEffect(() => {
    if (!form.assetType) {
      setCategoryOptions([]);
      setForm((p) => ({ ...p, category: "", group: "", subGroup: "" }));
      return;
    }
    (async () => {
      try {
        const id = labelToId(form.assetType)!;
        const data = await GetAssetCategories(id);
        setCategoryOptions(data.map((c: any) => `${c.id} - ${c.name}`));
        setForm((p) => ({
          ...p,
          category: p.category,
          group: "",
          subGroup: "",
        }));
      } catch {
        showToast("❌ Failed to load Categories", "error");
      }
    })();
  }, [form.assetType]);

  useEffect(() => {
    if (!form.category) {
      setGroupOptions([]);
      setForm((p) => ({ ...p, group: "", subGroup: "" }));
      return;
    }
    (async () => {
      try {
        const id = labelToId(form.category)!;
        const data = await GetAssetGroups(id);
        setGroupOptions(data.map((g: any) => `${g.id} - ${g.name}`));
        setForm((p) => ({ ...p, group: p.group, subGroup: "" }));
      } catch {
        showToast("❌ Failed to load Groups", "error");
      }
    })();
  }, [form.category]);

  useEffect(() => {
    // clear subgroup first to avoid stale id
    setForm((p) => ({ ...p, subGroup: "" }));
    if (!form.group) {
      setSubGroupOptions([]);
      return;
    }
    (async () => {
      try {
        const id = labelToId(form.group)!;
        const data = await GetAssetSubgroups(id);
        setSubGroupOptions(data.map((sg: any) => `${sg.id} - ${sg.name}`));
      } catch {
        showToast("❌ Failed to load Subgroups", "error");
      }
    })();
  }, [form.group]);

  // Optional: allow "Choose" to fetch GlobalLocation list
  useEffect(() => {
    if (form.building === "Choose") {
      (async () => {
        try {
          const data = await GlobalLocation(SITE_ID);
          setBuildingOptions([
            ...specialOptions,
            ...data.map((loc: any) => `${loc.name}`),
          ]);
        } catch {
          showToast("❌ Failed to load Global Locations", "error");
        }
      })();
    }
  }, [form.building]);

  useEffect(() => {
    (async () => {
      try {
        const data = await GetBuildingsBySite(SITE_ID);
        const opts = data.map((b: any) => `${b.id} - ${b.name}`);
        setBuildingOptions([...specialOptions, ...opts]);
      } catch {
        showToast("❌ Failed to load Buildings", "error");
      }
    })();
  }, []);

  useEffect(() => {
    if (form.building) {
      (async () => {
        try {
          const buildingId = labelToId(form.building)!;
          const data = await GetFloorsByBuilding(buildingId);
          setFloorOptions(data.map((f: any) => `${f.id} - ${f.name}`));
        } catch {
          showToast("❌ Failed to load Floors", "error");
        }
      })();
    } else setFloorOptions([]);
  }, [form.building]);

  useEffect(() => {
    if (form.floor) {
      (async () => {
        try {
          const floorId = labelToId(form.floor)!;
          const data = await GetUnitsByFloor(floorId);
          setUnitOptions(data.map((u: any) => `${u.id} - ${u.name}`));
        } catch {
          showToast("❌ Failed to load Units", "error");
        }
      })();
    } else setUnitOptions([]);
  }, [form.floor]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]:
        type === "checkbox" && "checked" in e.target
          ? (e.target as HTMLInputElement).checked
          : value,
    }));
  };

  const handleRadio = (name: string, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFile = (name: keyof FileState, fileList: FileList | null) => {
    setFiles((prev) => ({ ...prev, [name]: fileList }));
  };

  const handleMeasureChange = (
    type: "consumption" | "nonConsumption",
    idx: number,
    field: string,
    value: any
  ) => {
    if (type === "consumption") {
      const updated = [...consumptionMeasures];
      updated[idx][field] = value;
      setConsumptionMeasures(updated);
    } else {
      const updated = [...nonConsumptionMeasures];
      updated[idx][field] = value;
      setNonConsumptionMeasures(updated);
    }
  };

  const addMeasureRow = (type: "consumption" | "nonConsumption") => {
    const newRow: MeasureRow = {
      name: "",
      unitType: "",
      min: "",
      max: "",
      alertBelow: "",
      alertAbove: "",
      multiplier: "",
      checkPrevious: false,
    };
    if (type === "consumption")
      setConsumptionMeasures([...consumptionMeasures, newRow]);
    else setNonConsumptionMeasures([...nonConsumptionMeasures, newRow]);
  };

  const removeMeasureRow = (
    type: "consumption" | "nonConsumption",
    idx: number
  ) => {
    if (type === "consumption") {
      setConsumptionMeasures(consumptionMeasures.filter((_, i) => i !== idx));
    } else {
      setNonConsumptionMeasures(
        nonConsumptionMeasures.filter((_, i) => i !== idx)
      );
    }
  };

  const handleDropdownClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  // ✅ Path helpers
  const addPathRow = () => setPathRows((r) => [...r, { order: "", text: "" }]);
  const removePathRow = (idx: number) =>
    setPathRows((rows) => rows.filter((_, i) => i !== idx));
  const handlePathChange = (
    idx: number,
    field: keyof PathRow,
    value: string
  ) => {
    setPathRows((rows) => {
      const next = [...rows];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  // Build & validate path object
  const buildPathObjectOrThrow = (): Record<string, string> => {
    // take rows where either field is non-empty
    const used = pathRows
      .map((r) => ({ order: r.order.trim(), text: r.text.trim() }))
      .filter((r) => r.order !== "" || r.text !== "");

    if (used.length === 0) return {}; // optional

    const seen = new Set<string>();
    const out: Record<string, string> = {};
    for (const r of used) {
      // order present?
      if (r.order === "") {
        throw new Error("Each path step must have an Order number.");
      }
      // numeric positive int?
      if (!/^\d+$/.test(r.order) || String(parseInt(r.order, 10)) !== r.order) {
        throw new Error(
          `Order "${r.order}" must be a positive integer (e.g., 1, 2, 3).`
        );
      }
      // no duplicate order
      if (seen.has(r.order)) {
        throw new Error(`Duplicate step order "${r.order}" in path.`);
      }
      seen.add(r.order);

      // text required
      if (!r.text) {
        throw new Error(`Step ${r.order} must include instruction text.`);
      }

      out[r.order] = r.text;
    }
    return out;
  };

  const validateForm = () => {
    if (!form.assetName.trim()) return "Asset Name is required";
    if (!labelToId(form.assetType)) return "Asset Type is required";
    if (!labelToId(form.category)) return "Category is required";
    if (!labelToId(form.group)) return "Group is required";
    if (!labelToId(form.subGroup)) return "Subgroup is required";
    if (!form.department.trim()) return "Department is required";

    if (
      !labelToId(form.building) ||
      !labelToId(form.floor) ||
      !labelToId(form.unit)
    ) {
      return "Location is required: select Building, Floor, and Unit";
    }

    if (!form.serial.trim()) return "Serial Number is required";
    const serialRegex = /^[A-Z0-9\-]{5,20}$/i;
    if (!serialRegex.test(form.serial.trim())) {
      return "Serial Number must be 5–20 characters, letters/numbers/dashes only";
    }

    // ✅ Validate path duplicates/format here as well
    try {
      buildPathObjectOrThrow();
    } catch (e: any) {
      return e?.message || "Invalid path steps.";
    }

    return null;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (submitting) return;
    const errorMsg = validateForm();
    if (errorMsg) {
      showToast(errorMsg, "error");
      return;
    }

    const auth = getAuthState();
    const perms = auth?.permissions?.asset;
    if (!perms || !(perms.all || perms.add)) {
      showToast(
        `🚫 User "${
          auth?.tenant?.username || "unknown"
        }" is not permitted to add assets.`,
        "error"
      );
      return;
    }

    // Build path object for payload (safe: validateForm already checked)
    let pathObj: Record<string, string> = {};
    try {
      pathObj = buildPathObjectOrThrow();
    } catch (e: any) {
      showToast(e?.message || "Invalid path steps.", "error");
      return;
    }

    try {
      setSubmitting(true);

      const assetTypeId = mustId(form.assetType, "Asset Type");
      const categoryId = mustId(form.category, "Category");
      const groupId = mustId(form.group, "Group");
      const subGroupId = mustId(form.subGroup, "Subgroup");
      const departmentName = form.department.trim();

      const Asset = {
        site_id: SITE_ID,
        building_id: labelToId(form.building),
        floor_id: labelToId(form.floor),
        unit_id: labelToId(form.unit),
        vendor_id: labelToId(form.vendor),
        po_id: labelToId(form.po),

        latitude: emptyToNull(form.latitude || ""),
        longitude: emptyToNull(form.longitude || ""),
        altitude: emptyToNull(form.altitude || ""),

        location_name: emptyToNull(form.locationName),

        // ✅ include path JSON for backend Location
        path: Object.keys(pathObj).length ? pathObj : undefined,

        asset_name: form.assetName,
        brand: emptyToNull(form.brand),
        model: emptyToNull(form.model),
        serial: emptyToNull(form.serial),

        asset_type: assetTypeId,
        category: categoryId,
        group: groupId,
        subgroup: subGroupId,

        capacity: emptyToNull(form.capacity),
        capacity_unit: emptyToNull(form.capacityUnit),

        department: departmentName,

        critical: yesNoToBool(form.critical),
        asset_reading: yesNoToBool(form.assetReading),
        compliance: yesNoToBool(form.compliance),
        breakdown: !!form.breakdown,
        in_use: !!form.inUse,

        maintained_by: numOrNull(additional.maintainedBy),
        monitored_by: numOrNull(additional.monitoredBy),
        managed_by: numOrNull(additional.managedBy),
      };

      const AssetPurchaseInfo =
        purchase.cost ||
        purchase.poNumber ||
        purchase.purchaseDate ||
        purchase.endOfLife ||
        purchase.vendorName
          ? {
              cost: purchase.cost ? Number(purchase.cost) : 0,
              po_number: purchase.poNumber,
              purchase_date: emptyToNull(purchase.purchaseDate),
              end_of_life: emptyToNull(purchase.endOfLife),
              vendor_name: emptyToNull(purchase.vendorName),
            }
          : null;

      const AssetWarrantyAMC =
        warranty.warrantyType ||
        warranty.warrantyStart ||
        warranty.warrantyEnd ||
        warranty.underWarranty ||
        warranty.amcType ||
        warranty.amcStart ||
        warranty.amcEnd ||
        warranty.amcProvider
          ? {
              warranty_type: emptyToNull(warranty.warrantyType),
              warranty_start: emptyToNull(warranty.warrantyStart),
              warranty_end: emptyToNull(warranty.warrantyEnd),
              under_warranty: yesNoToBool(warranty.underWarranty),
              amc_type: emptyToNull(warranty.amcType),
              amc_start: emptyToNull(warranty.amcStart),
              amc_end: emptyToNull(warranty.amcEnd),
              amc_provider: emptyToNull(warranty.amcProvider),
            }
          : null;

      const mapRow = (r: MeasureRow) => ({
        name: r.name,
        unit_type: r.unitType,
        min_value: emptyToNull(r.min),
        max_value: emptyToNull(r.max),
        alert_below: emptyToNull(r.alertBelow),
        alert_above: emptyToNull(r.alertAbove),
        multiplier: emptyToNull(r.multiplier),
        check_previous: !!r.checkPrevious,
      });

      const consumption = consumptionMeasures
        .filter((m) => m.name || m.unitType)
        .map(mapRow);
      const non_consumption = nonConsumptionMeasures
        .filter((m) => m.name || m.unitType)
        .map(mapRow);

      const AssetMeasure =
        consumption.length || non_consumption.length
          ? { consumption, non_consumption }
          : null;

      // Attachments left as placeholder (files are available in `files` state)
      // const AssetAttachment: any[] = [];

      // const payload: any = { Asset };
      // if (AssetPurchaseInfo) payload.AssetPurchaseInfo = AssetPurchaseInfo;
      // if (AssetWarrantyAMC) payload.AssetWarrantyAMC = AssetWarrantyAMC;
      // if (AssetMeasure) payload.AssetMeasure = AssetMeasure;
      // if (AssetAttachment.length) payload.AssetAttachment = AssetAttachment;

      // const res = await createBulkAsset(payload);
      // Build multipart form-data and send files
      const fd = buildAssetBundleFormData(
        Asset,
        AssetPurchaseInfo,
        AssetWarrantyAMC,
        AssetMeasure,
        files
      );
      const res = await createBulkAsset(fd);

      // Treat any 2xx as success
      const rawStatus = typeof res?.status === "number" ? res.status : 200;
      if (rawStatus >= 200 && rawStatus < 300) {
        showToast("✅ Successfully added.", "success");
        navigate("/assetmanagement?tab=AMC");
        onClose?.();
        return;
      }

      showToast(`Unexpected response (${rawStatus}).`, "warning");
    } catch (err: any) {
      if (
        typeof err?.message === "string" &&
        err.message.includes("required")
      ) {
        showToast(err.message, "error");
      } else {
        const data = err?.response?.data;
        const detail =
          data?.detail || data?.message || err?.message || "Request failed";
        const stage = data?.stage ? ` (${data.stage})` : "";
        showToast(`Error: ${detail}${stage}`, "error");
      }
      console.error("❌ Create asset failed:", err);
    } finally {
      setSubmitting(false);
    }
  };

  const yesNoOptions: RadioOption[] = [
    { label: "Yes", value: "Yes" },
    { label: "No", value: "No" },
  ];

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
      className="h-screen w-screen rounded flex flex-col bg-gray-50" 
    >
      {!initialData && (
        <div className="mb-4">
          <Tabs
            tabs={[
              { label: "Assets", key: "Assets" },
              { label: "AMC", key: "AMC" },
              { label: "Checklist", key: "Checklist" },
              { label: "PPM", key: "PPM" },
              { label: "Stock Items", key: "Stock Items" },
            ]}
            activeTab={activeTab}
            onTabChange={(tab) => setActiveTab(tab as TabType)}
          />
        </div>
      )}

      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div className="bg-gray-200 text-center py-3 rounded mb-4">
          <h2 className="text-xl font-bold text-gray-800">Location Details</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div onClick={handleDropdownClick}>
            <Select
              label="Select Building:"
              name="building"
              options={buildingOptions}
              value={form.building}
              onChange={handleChange}
            />
          </div>
          <div onClick={handleDropdownClick}>
            <Select
              label="Select Floor:"
              name="floor"
              options={floorOptions}
              value={form.floor}
              onChange={handleChange}
            />
          </div>
          <div onClick={handleDropdownClick}>
            <Select
              label="Select Unit:"
              name="unit"
              options={unitOptions}
              value={form.unit}
              onChange={handleChange}
            />
          </div>
          <TextInput
            label="Location Name"
            name="locationName"
            value={form.locationName}
            onChange={handleChange}
          />
          <TextInput
            label="Latitude:"
            name="latitude"
            value={form.latitude}
            onChange={handleChange}
          />
          <TextInput
            label="Longitude:"
            name="longitude"
            value={form.longitude}
            onChange={handleChange}
          />
          <TextInput
            label="Altitude:"
            name="altitude"
            value={form.altitude}
            onChange={handleChange}
          />
          <div onClick={handleDropdownClick}>
            <Select
              label="Existing Vendor"
              name="vendor"
              options={vendorOptions}
              value={form.vendor}
              onChange={handleChange}
            />
          </div>
          <div onClick={handleDropdownClick}>
            <Select
              label="PO Number:"
              name="po"
              options={poOptions}
              value={form.po}
              onChange={handleChange}
            />
          </div>
        </div>

        {/* ✅ Directions (Path) */}
        <div className="mt-6">
          <div className="font-semibold mb-2">Directions (Path)</div>
          {pathRows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 mb-2 items-end">
              <div className="col-span-2">
                <TextInput
                  label="Order"
                  name={`order_${idx}`}
                  value={row.order}
                  onChange={(e) =>
                    handlePathChange(idx, "order", e.target.value)
                  }
                  placeholder="e.g., 1"
                />
              </div>
              <div className="col-span-9">
                <TextInput
                  label="Instruction"
                  name={`text_${idx}`}
                  value={row.text}
                  onChange={(e) =>
                    handlePathChange(idx, "text", e.target.value)
                  }
                  placeholder="e.g., Take right from lobby"
                />
              </div>
              <div className="col-span-1 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => removePathRow(idx)}
                  className="text-red-500 text-lg"
                  title="Remove step"
                >
                  <FaTrash />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addPathRow}
            className="text-blue-600 text-sm underline"
          >
            + Add Step
          </button>
          <div className="text-xs text-gray-600 mt-1">
            Orders must be unique positive integers (1, 2, 3…). Steps are sent
            as JSON like {'{ "1": "go right", "2": "take left" }'}.
          </div>
        </div>

        <div className="flex items-center justify-center gap-8 mt-6">
          <div className="flex items-center gap-2">
            <span>Breakdown</span>
            <ToggleSwitch
  checked={form.breakdown}
  className={form.breakdown ? "bg-red-500" : "bg-gray-300"} // ✅ active red
  onChange={() =>
    setForm((f) => ({
      ...f,
      breakdown: true,
      inUse: false, // ✅ only one active
    }))
  }
/>

          </div>
          <div className="flex items-center gap-2">
            <span>In Use</span>
          <ToggleSwitch
  checked={form.inUse}
  className={form.inUse ? "bg-red-500" : "bg-gray-300"}
  onChange={() =>
    setForm((f) => ({
      ...f,
      inUse: true,
      breakdown: false, // ✅ only one active
    }))
  }
/>

          </div>
        </div>
      </div>

      {/* Asset Info Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("assetInfo")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">Asset Info</h3>
          <span className="text-gray-600">
            {sectionStates.assetInfo ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.assetInfo && (
          <div className="bg-white p-4 border rounded">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Asset Name with Auto-fill button */}
              <div className="flex items-end gap-2 col-span-1">
                <div className="flex-1">
                  <TextInput
                    label="Asset Name"
                    name="assetName"
                    value={form.assetName}
                    onChange={handleChange}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAutoFillSearch}
                  className="h-10 mb-4 px-3 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                  title="Find brand/model/specs from the web"
                >
                  Auto-fill
                </button>
              </div>

              <TextInput
                label="Brand"
                name="brand"
                value={form.brand}
                onChange={handleChange}
              />
              <TextInput
                label="Model"
                name="model"
                value={form.model}
                onChange={handleChange}
              />
              <TextInput
                label="Serial Number"
                name="serial"
                value={form.serial}
                onChange={handleChange}
              />
              <Select
                label="Asset Type"
                name="assetType"
                options={assetTypeOptions}
                value={form.assetType}
                onChange={handleChange}
              />
              <Select
                label="Category"
                name="category"
                options={categoryOptions}
                value={form.category}
                onChange={handleChange}
              />
              <Select
                label="Group"
                name="group"
                options={groupOptions}
                value={form.group}
                onChange={handleChange}
              />
              <Select
                label="Sub Group"
                name="subGroup"
                options={subGroupOptions}
                value={form.subGroup}
                onChange={handleChange}
              />
              <TextInput
                label="Capacity"
                name="capacity"
                value={form.capacity}
                onChange={handleChange}
              />
              <TextInput
                label="Capacity Unit"
                name="capacityUnit"
                value={form.capacityUnit}
                onChange={handleChange}
              />
              <Select
                label="Department"
                name="department"
                options={departmentOptions}
                value={form.department}
                onChange={handleChange}
              />
              <RadioButton
                label="Critical Asset"
                name="critical"
                options={yesNoOptions}
                value={form.critical}
                onChange={({ target }) => handleRadio("critical", target.value)}
              />
              <RadioButton
                label="Asset Reading"
                name="assetReading"
                options={yesNoOptions}
                value={form.assetReading}
                onChange={({ target }) =>
                  handleRadio("assetReading", target.value)
                }
              />
              <RadioButton
                label="Compliance"
                name="compliance"
                options={yesNoOptions}
                value={form.compliance}
                onChange={({ target }) =>
                  handleRadio("compliance", target.value)
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Purchase Information Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("purchaseInfo")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">
            Purchase Information
          </h3>
          <span className="text-gray-600">
            {sectionStates.purchaseInfo ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.purchaseInfo && (
          <div className="bg-white p-4 border rounded">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <TextInput
                label="Purchase Cost"
                name="cost"
                value={purchase.cost}
                onChange={(e) =>
                  setPurchase({ ...purchase, cost: e.target.value })
                }
              />
              <TextInput
                label="PO Number"
                name="poNumber"
                value={purchase.poNumber}
                onChange={(e) =>
                  setPurchase({ ...purchase, poNumber: e.target.value })
                }
              />
              <DatePicker
                label="Purchase Date"
                name="purchaseDate"
                value={purchase.purchaseDate}
                onChange={(e) =>
                  setPurchase({ ...purchase, purchaseDate: e.target.value })
                }
              />
              <DatePicker
                label="End of Life"
                name="endOfLife"
                value={purchase.endOfLife}
                onChange={(e) =>
                  setPurchase({ ...purchase, endOfLife: e.target.value })
                }
              />
              <div className="col-span-2">
                <TextInput
                  label="Vendor Name"
                  name="vendorName"
                  value={purchase.vendorName}
                  onChange={(e) =>
                    setPurchase({ ...purchase, vendorName: e.target.value })
                  }
                />
              </div>
              <div className="col-span-2 flex items-end">
                <button
                  type="button"
                  className="bg-blue-400 text-white px-4 py-2 mb-4 rounded"
                >
                  Add Vendor
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* AMC Warranty Information Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("amcWarranty")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">
            AMC Warranty Information
          </h3>
          <span className="text-gray-600">
            {sectionStates.amcWarranty ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.amcWarranty && (
          <div className="bg-white p-4 border rounded">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <TextInput
                label="Warranty Type"
                name="warrantyType"
                value={warranty.warrantyType}
                onChange={(e) =>
                  setWarranty({ ...warranty, warrantyType: e.target.value })
                }
              />
              <DatePicker
                label="Warranty Start Date"
                name="warrantyStart"
                value={warranty.warrantyStart}
                onChange={(e) =>
                  setWarranty({ ...warranty, warrantyStart: e.target.value })
                }
              />
              <DatePicker
                label="Warranty End Date"
                name="warrantyEnd"
                value={warranty.warrantyEnd}
                onChange={(e) =>
                  setWarranty({ ...warranty, warrantyEnd: e.target.value })
                }
              />
              <RadioButton
                label="Under Warranty"
                name="underWarranty"
                options={yesNoOptions}
                value={warranty.underWarranty}
                onChange={({ target }) =>
                  setWarranty({ ...warranty, underWarranty: target.value })
                }
              />
              <TextInput
                label="AMC Type"
                name="amcType"
                value={warranty.amcType}
                onChange={(e) =>
                  setWarranty({ ...warranty, amcType: e.target.value })
                }
              />
              <DatePicker
                label="AMC Start Date"
                name="amcStart"
                value={warranty.amcStart}
                onChange={(e) =>
                  setWarranty({ ...warranty, amcStart: e.target.value })
                }
              />
              <DatePicker
                label="AMC End Date"
                name="amcEnd"
                value={warranty.amcEnd}
                onChange={(e) =>
                  setWarranty({ ...warranty, amcEnd: e.target.value })
                }
              />
              <TextInput
                label="AMC Provider Company Name"
                name="amcProvider"
                value={warranty.amcProvider}
                onChange={(e) =>
                  setWarranty({ ...warranty, amcProvider: e.target.value })
                }
              />
            </div>
             <div className="col-span-2 flex items-end">
                <button
                  type="button"
                  className="bg-blue-400 text-white px-4 py-2 mb-4 rounded"
                >
                  Add Field
                </button>
              </div>
          </div>
        )}
      </div>

      {/* Maintenance Information Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("maintenance")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">
            Maintenance Information
          </h3>
          <span className="text-gray-600">
            {sectionStates.maintenance ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.maintenance && (
          <div className="bg-white p-4 border rounded">
            <div className="mb-4">
              <div className="font-semibold mb-2">
                Consumption Asset Measure:
              </div>
              {consumptionMeasures.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-9 gap-2 items-center mb-2"
                >
                  <TextInput
                    label="Name"
                    name="name"
                    value={row.name as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "name",
                        e.target.value
                      )
                    }
                  />
                  <Select
                    label="Select Unit:"
                    name="unit"
                    options={unitOptions}
                    value={row.unitType as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "unitType",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Min"
                    name="min"
                    value={row.min as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "min",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Max"
                    name="max"
                    value={row.max as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "max",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Alert Below Value"
                    name="alertBelow"
                    value={row.alertBelow as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "alertBelow",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Alert Above Value"
                    name="alertAbove"
                    value={row.alertAbove as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "alertAbove",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Multiplier Factor"
                    name="multiplier"
                    value={row.multiplier as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "consumption",
                        idx,
                        "multiplier",
                        e.target.value
                      )
                    }
                  />
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={row.checkPrevious as boolean}
                      onChange={(e) =>
                        handleMeasureChange(
                          "consumption",
                          idx,
                          "checkPrevious",
                          e.target.checked
                        )
                      }
                    />
                    <span className="ml-1 text-xs">Check Previous Reading</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMeasureRow("consumption", idx)}
                    className="text-red-500 text-lg"
                  >
                    <FaTrash />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addMeasureRow("consumption")}
                className="text-blue-500 text-xl "
              >
                ＋
              </button>
            </div>

            <div>
              <div className="font-semibold mb-2">
                Non Consumption Asset Measure:
              </div>
              {nonConsumptionMeasures.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-9 gap-2 items-center mb-2"
                >
                  <TextInput
                    label="Name"
                    name="name"
                    value={row.name as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "name",
                        e.target.value
                      )
                    }
                  />
                  <Select
                    label="Unit Type"
                    name="unitType"
                    options={unitOptions}
                    value={row.unitType as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "unitType",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Min"
                    name="min"
                    value={row.min as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "min",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Max"
                    name="max"
                    value={row.max as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "max",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Alert Below Value"
                    name="alertBelow"
                    value={row.alertBelow as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "alertBelow",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Alert Above Value"
                    name="alertAbove"
                    value={row.alertAbove as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "alertAbove",
                        e.target.value
                      )
                    }
                  />
                  <TextInput
                    label="Multiplier Factor"
                    name="multiplier"
                    value={row.multiplier as string}
                    onChange={(e) =>
                      handleMeasureChange(
                        "nonConsumption",
                        idx,
                        "multiplier",
                        e.target.value
                      )
                    }
                  />
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={row.checkPrevious as boolean}
                      onChange={(e) =>
                        handleMeasureChange(
                          "nonConsumption",
                          idx,
                          "checkPrevious",
                          e.target.checked
                        )
                      }
                    />
                    <span className="ml-1 text-xs">Check Previous Reading</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMeasureRow("nonConsumption", idx)}
                    className="text-red-500 text-lg"
                  >
                    <FaTrash />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addMeasureRow("nonConsumption")}
                className="text-blue-500 text-xl"
              >
                ＋
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Additional Information Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("additionalInfo")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">
            Additional Information
          </h3>
          <span className="text-gray-600">
            {sectionStates.additionalInfo ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.additionalInfo && (
          <div className="bg-white p-4 border rounded">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <TextInput
                label="Maintained By"
                name="maintainedBy"
                value={additional.maintainedBy}
                onChange={(e) =>
                  setAdditional({ ...additional, maintainedBy: e.target.value })
                }
              />
              <TextInput
                label="Monitored By"
                name="monitoredBy"
                value={additional.monitoredBy}
                onChange={(e) =>
                  setAdditional({ ...additional, monitoredBy: e.target.value })
                }
              />
              <TextInput
                label="Managed By"
                name="managedBy"
                value={additional.managedBy}
                onChange={(e) =>
                  setAdditional({ ...additional, managedBy: e.target.value })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Attachments Section */}
      <div className="mb-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
        <div
          className="bg-gray-300 text-center py-3 rounded mb-4 cursor-pointer hover:bg-gray-400 transition-colors flex items-center justify-center"
          onClick={() => toggleSection("attachments")}
        >
          <h3 className="text-xl font-bold text-gray-800 mr-2">Attachments</h3>
          <span className="text-gray-600">
            {sectionStates.attachments ? "▼" : "▶"}
          </span>
        </div>
        {sectionStates.attachments && (
          <div className="bg-white p-4 border rounded">
            <div className="mb-8">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div>
                  <div className="mb-2 font-medium">Purchase Invoice</div>
                  <FileUpload
                    name="invoice"
                    label=""
                    multiple
                    onChange={(files) => handleFile("invoice", files)}
                  />
                </div>
                <div>
                  <div className="mb-2 font-medium">Insurance Details</div>
                  <FileUpload
                    name="insurance"
                    label=""
                    multiple
                    onChange={(files) => handleFile("insurance", files)}
                  />
                </div>
                <div>
                  <div className="mb-2 font-medium">Manuals</div>
                  <FileUpload
                    name="manuals"
                    label=""
                    multiple
                    onChange={(files) => handleFile("manuals", files)}
                  />
                </div>
                <div>
                  <div className="mb-2 font-medium">Other Files</div>
                  <FileUpload
                    name="other"
                    label=""
                    multiple
                    onChange={(files) => handleFile("other", files)}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        className="mt-8 flex justify-center"
        style={{ fontFamily: "'PT Sans', sans-serif" }}
      >
        <button
          type="button"
          onClick={handleFormSubmit}
          disabled={submitting}
          className={`submit-button text-white text-xl px-16 py-3 rounded transition-colors ${
            submitting
              ? "bg-gray-400 cursor-not-allowed"
              : "bg-[#7991BB] hover:bg-blue-500"
          }`}
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>

      {afOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setAfOpen(false)}
          />
          <div className="relative bg-white w-full max-w-3xl rounded-lg shadow-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold">Auto-fill suggestions</h3>
              <button
                type="button"
                className="px-3 py-1 rounded bg-gray-200 hover:bg-gray-300"
                onClick={() => setAfOpen(false)}
              >
                Close
              </button>
            </div>

            {afLoading ? (
              <div className="py-10 text-center">Searching…</div>
            ) : afResults.length === 0 ? (
              <div className="py-10 text-center text-gray-600">No results</div>
            ) : (
              <div className="max-h-[60vh] overflow-auto space-y-3">
                {afResults.map((c, idx) => (
                  <div key={idx} className="border rounded p-3">
                    <div className="font-medium">
                      {c.brand || "-"} {c.model ? `• ${c.model}` : ""}
                    </div>
                    <div className="text-sm text-gray-700 mt-1">
                      {c.capacity_value && c.capacity_unit ? (
                        <>
                          Capacity:{" "}
                          <b>
                            {c.capacity_value} {c.capacity_unit}
                          </b>
                        </>
                      ) : (
                        <>
                          Capacity: <span className="opacity-60">-</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm text-gray-700">
                      Price:{" "}
                      {c.purchase_cost ? (
                        <>
                          <b>{c.purchase_cost}</b> {c.currency || ""}
                        </>
                      ) : (
                        <span className="opacity-60">-</span>
                      )}
                    </div>
                    {c.url && (
                      <div className="mt-1 text-xs text-blue-600 underline">
                        <a href={c.url} target="_blank" rel="noreferrer">
                          {c.url}
                        </a>
                      </div>
                    )}
                    <div className="mt-2">
                      <button
                        type="button"
                        className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700"
                        onClick={() => applyCandidate(c)}
                      >
                        Use this
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </form>
  );
};

export default AddAssetForm;
