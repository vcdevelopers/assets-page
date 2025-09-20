import React, { useEffect, useMemo, useState } from "react";
import {
  FiPlus,
  FiEye,
  FiEdit2,
  FiTrash2,
  FiX,
  FiCalendar,
  FiDollarSign,
  FiPackage,
  FiInfo,
  FiSettings,
  FiMapPin,
} from "react-icons/fi";
import TopSearch from "../../../components/TopSearch";
import Pagination from "../../../components/Pagination";
import NoDataFound from "../../../components/NoDataFound";
import TableHead from "../../../components/TopHead";
import Addmasters from "../../../forms/Addmasters";
import { showToast } from "../../../utils/toast";

import {
  GetMasters,
  GetMaster,
  UpdateMaster,
  DeleteMaster,
  readSiteId,
  type InventoryMaster,
} from "../../../api/endpoints";
import {
  INVENTORY_TYPE_OPTIONS,
  type InventoryType,
} from "../../../api/endpoints";

const PAGE_SIZE = 10;

/* ---------- helpers (labels + value prettifiers) ---------- */
const LABELS: Record<string, string> = {
  id: "ID",
  name: "Name",
  code: "Code",
  serial_number: "Serial Number",
  inventory_type: "Inventory Type",
  status: "Status",
  site_id: "Site ID",
  asset_type_id: "Asset Type ID",
  asset_type_name: "Asset Type",
  asset_category_id: "Asset Category ID",
  asset_category_name: "Asset Category",
  group_id: "Group ID",
  group_name: "Group",
  subgroup_id: "Subgroup ID",
  subgroup_name: "Subgroup",
  criticality: "Critical Item",
  min_order_level: "Min. Order Level",
  min_stock_level: "Min. Stock Level",
  asset_name: "Asset (Nice Name)",
  sac_hsn_code: "SAC/HSN Code",
  cost_default: "Default Cost",
  sgst_rate_default: "SGST %",
  cgst_rate_default: "CGST %",
  igst_rate_default: "IGST %",
  current_quantity: "Current Quantity",
  lowest_purchase_cost: "Lowest Purchase Cost",
  latest_purchase_cost: "Latest Purchase Cost",
  latest_purchase_date: "Latest Purchase Date",
  first_purchase_date: "First Purchase Date",
  location_path_text: "Location Path",
  description: "Description",
  created_at: "Created At",
  unit: "Unit",
  primary_stock: "Primary Stock",
  is_deleted: "Is Deleted",
  created_by: "Created By",
  deleted_at: "Deleted At",
  deleted_by: "Deleted By",
};

const prettify = (key: string, val: any) => {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (key.includes("date") && val) {
    return new Date(val).toLocaleDateString();
  }
  if (key.includes("cost") || key.includes("rate")) {
    return val === "0.00" || val === 0 ? "₹0" : `₹${val}`;
  }
  return String(val);
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const isActive = status === "Active";
  return (
    <span
      className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
        isActive
          ? "bg-gray-100 text-gray-800 border border-gray-300"
          : "bg-gray-50 text-gray-600 border border-gray-200"
      }`}
    >
      <div
        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
          isActive ? "bg-gray-600" : "bg-gray-400"
        }`}
      ></div>
      {status}
    </span>
  );
};

const CriticalityBadge: React.FC<{ critical: boolean }> = ({ critical }) => {
  return (
    <span
      className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
        critical
          ? "bg-gray-200 text-gray-800 border border-gray-400"
          : "bg-gray-50 text-gray-600 border border-gray-200"
      }`}
    >
      {critical ? "Critical" : "Normal"}
    </span>
  );
};

const InfoCard: React.FC<{
  icon: React.ComponentType<any>;
  title: string;
  children: React.ReactNode;
  className?: string;
}> = ({ icon: Icon, title, children, className = "" }) => (
  <div
    className={`bg-white rounded-lg border border-gray-200 p-4 shadow-sm ${className}`}
  >
    <div className="flex items-center mb-3">
      <div className="p-2 bg-gray-50 rounded-md mr-3 border border-gray-200">
        <Icon className="w-4 h-4 text-gray-600" />
      </div>
      <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
    </div>
    {children}
  </div>
);

const DataRow: React.FC<{
  label: string;
  value: React.ReactNode;
  className?: string;
}> = ({ label, value, className = "" }) => (
  <div
    className={`flex justify-between items-center py-1.5 border-b border-gray-100 last:border-b-0 ${className}`}
  >
    <span className="text-xs text-gray-600">{label}</span>
    <span className="text-xs text-gray-900 font-medium text-right">
      {value}
    </span>
  </div>
);

const EnhancedViewModal: React.FC<{
  open: boolean;
  item: any;
  onClose: () => void;
}> = ({ open, item, onClose }) => {
  if (!open || !item) return null;

  const formatPath = (path: any) => {
    if (!path) return "-";
    if (Array.isArray(path) && path.length === 0) return "No path specified";
    if (typeof path === "object" && !Array.isArray(path)) {
      return Object.entries(path).map(([key, value]) => (
        <div key={key} className="flex items-center text-xs mb-1">
          <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-medium mr-2 border border-gray-200">
            Step {key}
          </span>
          <span className="text-gray-800">{String(value)}</span>
        </div>
      ));
    }
    return String(path);
  };

  // Group fields by sections
  const basicFields = [
    "id",
    "name",
    "code",
    "serial_number",
    "asset_name",
    "inventory_type",
    "sac_hsn_code",
    "unit",
    "description",
  ];
  const classificationFields = [
    "asset_type_name",
    "asset_category_name",
    "group_name",
    "subgroup_name",
    "site_id",
  ];
  const stockFields = [
    "current_quantity",
    "min_order_level",
    "min_stock_level",
    "primary_stock",
  ];
  const financialFields = [
    "cost_default",
    "lowest_purchase_cost",
    "latest_purchase_cost",
    "sgst_rate_default",
    "cgst_rate_default",
    "igst_rate_default",
  ];
  const historyFields = [
    "first_purchase_date",
    "latest_purchase_date",
    "created_at",
    "created_by",
    "deleted_at",
    "deleted_by",
  ];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{ fontFamily: "'PT Sans', sans-serif" }}
    >
      <div className="flex min-h-screen items-center justify-center p-4">
        <div
          className="fixed inset-0 bg-black bg-opacity-30 transition-opacity"
          onClick={onClose}
        ></div>

        <div className="relative bg-gray-50 rounded-lg shadow-lg max-w-6xl w-full max-h-[90vh] overflow-hidden border border-gray-200">
          {/* Header */}
          <div className="bg-white border-b border-gray-200 px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  {item.name}
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Asset Details & Information
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <StatusBadge status={item.status} />
                <CriticalityBadge critical={item.criticality} />
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-gray-100 rounded-md transition-colors border border-gray-200"
                >
                  <FiX className="w-4 h-4 text-gray-500" />
                </button>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Basic Information */}
              <InfoCard icon={FiInfo} title="Basic Information">
                <div className="space-y-1">
                  {basicFields.map(
                    (field) =>
                      item[field] !== undefined && (
                        <DataRow
                          key={field}
                          label={LABELS[field] || field}
                          value={prettify(field, item[field])}
                        />
                      )
                  )}
                </div>
              </InfoCard>

              {/* Asset Classification */}
              <InfoCard icon={FiSettings} title="Asset Classification">
                <div className="space-y-1">
                  {classificationFields.map(
                    (field) =>
                      item[field] !== undefined && (
                        <DataRow
                          key={field}
                          label={LABELS[field] || field}
                          value={prettify(field, item[field])}
                        />
                      )
                  )}
                </div>
              </InfoCard>

              {/* Stock Information */}
              <InfoCard icon={FiPackage} title="Stock Information">
                <div className="space-y-1">
                  {stockFields.map(
                    (field) =>
                      item[field] !== undefined && (
                        <DataRow
                          key={field}
                          label={LABELS[field] || field}
                          value={
                            field === "current_quantity" ? (
                              <span
                                className={`font-semibold ${
                                  item.current_quantity > 0
                                    ? "text-gray-800"
                                    : "text-gray-500"
                                }`}
                              >
                                {item.current_quantity}
                              </span>
                            ) : (
                              prettify(field, item[field])
                            )
                          }
                        />
                      )
                  )}
                </div>
              </InfoCard>

              {/* Financial Information */}
              <InfoCard icon={FiDollarSign} title="Financial Information">
                <div className="space-y-1">
                  {financialFields.map(
                    (field) =>
                      item[field] !== undefined && (
                        <DataRow
                          key={field}
                          label={LABELS[field] || field}
                          value={prettify(field, item[field])}
                        />
                      )
                  )}
                </div>
              </InfoCard>

              {/* Purchase History */}
              <InfoCard icon={FiCalendar} title="Purchase History">
                <div className="space-y-1">
                  {historyFields.map(
                    (field) =>
                      item[field] !== undefined && (
                        <DataRow
                          key={field}
                          label={LABELS[field] || field}
                          value={prettify(field, item[field])}
                        />
                      )
                  )}
                </div>
              </InfoCard>

              {/* Location Information */}
              <InfoCard icon={FiMapPin} title="Location Information">
                <div className="space-y-3">
                  <DataRow
                    label="Location Path Text"
                    value={prettify(
                      "location_path_text",
                      item.location_path_text
                    )}
                  />

                  <div>
                    <span className="text-xs text-gray-600 block mb-2">
                      Navigation Path
                    </span>
                    <div className="space-y-1">
                      {typeof item.path === "object" &&
                      !Array.isArray(item.path) &&
                      Object.keys(item.path).length > 0 ? (
                        <div className="bg-gray-50 rounded-md p-3 border border-gray-200">
                          <div className="space-y-2">
                            {formatPath(item.path)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-500 italic">
                          No navigation path specified
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </InfoCard>
            </div>
          </div>

          {/* Footer */}
          <div className="bg-white border-t border-gray-200 px-6 py-3">
            <div className="flex justify-end space-x-2">
              <button
                onClick={onClose}
                className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
              <button className="px-3 py-1.5 text-sm font-medium text-white bg-gray-600 border border-transparent rounded hover:bg-gray-700 transition-colors">
                Edit Asset
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
}> = ({ open, title, onClose, children, widthClass = "max-w-5xl" }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div
        className={`relative z-50 bg-white rounded shadow p-4 w-full ${widthClass}`}
        style={{ fontFamily: "'PT Sans', sans-serif" }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

const Masters: React.FC = () => {
  const [searchActive, setSearchActive] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const [rows, setRows] = useState<InventoryMaster[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(count / PAGE_SIZE)),
    [count]
  );

  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<any | null>(null);
  const [editing, setEditing] = useState<InventoryMaster | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const siteId = useMemo(() => readSiteId(1), []);

  async function fetchPage(p = 1) {
    try {
      setLoading(true);
      const data = await GetMasters({
        site_id: siteId,
        page: p,
        page_size: PAGE_SIZE,
      });

      const results = Array.isArray(data) ? data : data?.results ?? [];
      const total = Array.isArray(data)
        ? data.length
        : data?.count ?? results.length;

      setRows(results as InventoryMaster[]);
      setCount(total);
      setPage(p);
    } catch (e: any) {
      console.error(e);
      setRows([]);
      setCount(0);
      showToast(e?.message || "Failed to load masters", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPage(1);
  }, [siteId]);

  const openView = async (id: number) => {
    try {
      const data = await GetMaster(id);
      setViewing(data);
    } catch (e: any) {
      showToast(e?.message || "Failed to load details", "error");
    }
  };

  const openEdit = async (id: number) => {
    try {
      const data = await GetMaster(id);
      setEditing(data);
    } catch (e: any) {
      showToast(e?.message || "Failed to load details", "error");
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this master?")) return;
    try {
      setDeletingId(id);
      await DeleteMaster(id);
      showToast("Deleted", "success");
      await fetchPage(1);
    } catch (e: any) {
      showToast(e?.message || "Delete failed", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      setSavingEdit(true);
      await UpdateMaster(editing.id, {
        name: editing.name,
        code: editing.code,
        serial_number: (editing as any).serial_number ?? null,
        inventory_type: editing.inventory_type as InventoryType,
        expiry_date: (editing as any).expiry_date ?? null,
        status: editing.status,
      });
      showToast("Updated", "success");
      setEditing(null);
      await fetchPage(page);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        err?.message ||
        "Update failed";
      showToast(msg, "error");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="p-3" style={{ fontFamily: "'PT Sans', sans-serif" }}>
      {/* Top Controls */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <TopSearch
            searchActive={searchActive}
            onSearchToggle={() => setSearchActive(!searchActive)}
            onButtonClick={() => {}}
            buttons={[]}
            value=""
            onChange={() => {}}
            placeholder=""
            showInput={false}
          />
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1 bg-white border px-3 py-1 rounded text-gray-700 text-sm hover:bg-gray-100"
          >
            <FiPlus className="text-base" /> Add
          </button>
          {!showAddForm && (
            <button className="bg-white border px-3 py-1 rounded text-gray-700 text-sm hover:bg-gray-100">
              Export
            </button>
          )}
        </div>

        {!showAddForm && (
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={count}
            onPageChange={(p: number) => fetchPage(p)}
          />
        )}
      </div>

      {/* Form or Table */}
      {showAddForm ? (
        <Addmasters
          onSubmit={async () => {
            setShowAddForm(false);
            await fetchPage(1);
          }}
        />
      ) : (
        <table className="min-w-full text-center text-gray-600 border">
          <TableHead
            columns={[
              { label: "Action", align: "center" },
              { label: "Name", align: "center" },
              { label: "Code", align: "center" },
              { label: "Type", align: "center" },
              { label: "Group / Subgroup", align: "center" },
              { label: "Current Qty", align: "center" },
              { label: "Latest Cost", align: "center" },
              { label: "Latest Purchase Date", align: "center" },
              { label: "Status", align: "center" },
            ]}
          />
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="py-8">
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8">
                  <NoDataFound message="" />
                </td>
              </tr>
            ) : (
              rows.map((entry: any) => (
                <tr key={entry.id} className="even:bg-gray-50">
                  <td className="border px-2 py-1">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        title="View"
                        className="p-1 rounded hover:bg-gray-100"
                        onClick={() => openView(entry.id)}
                      >
                        <FiEye />
                      </button>
                      <button
                        title="Edit"
                        className="p-1 rounded hover:bg-gray-100"
                        onClick={() => openEdit(entry.id)}
                      >
                        <FiEdit2 />
                      </button>
                      <button
                        title="Delete"
                        className="p-1 rounded hover:bg-gray-100 text-red-600"
                        onClick={() => handleDelete(entry.id)}
                        disabled={deletingId === entry.id}
                      >
                        {deletingId === entry.id ? "…" : <FiTrash2 />}
                      </button>
                    </div>
                  </td>
                  <td className="border px-2 py-1">{entry.name}</td>
                  <td className="border px-2 py-1">{entry.code}</td>
                  <td className="border px-2 py-1">
                    {entry.inventory_type || "-"}
                  </td>
                  <td className="border px-2 py-1">
                    {(entry.group_name || entry.group_id || "-") +
                      " / " +
                      (entry.subgroup_name || entry.subgroup_id || "-")}
                  </td>
                  <td className="border px-2 py-1">
                    {entry.current_quantity ?? entry.quantity ?? 0}
                  </td>
                  <td className="border px-2 py-1">
                    {entry.latest_purchase_cost ?? entry.cost_default ?? "-"}
                  </td>
                  <td className="border px-2 py-1">
                    {entry.latest_purchase_date ?? "-"}
                  </td>
                  <td className="border px-2 py-1">{entry.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}

      {/* Enhanced View Modal */}
      <EnhancedViewModal
        open={!!viewing}
        item={viewing}
        onClose={() => setViewing(null)}
      />

      {/* Edit Modal (kept original) */}
      <Modal
        open={!!editing}
        title="Edit Master"
        onClose={() => setEditing(null)}
      >
        {editing && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm">
              <div className="text-gray-600 mb-1">Name</div>
              <input
                className="w-full border rounded px-2 py-1"
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
              />
            </label>
            <label className="text-sm">
              <div className="text-gray-600 mb-1">Code</div>
              <input
                className="w-full border rounded px-2 py-1"
                value={editing.code}
                onChange={(e) =>
                  setEditing({ ...editing, code: e.target.value })
                }
              />
            </label>
            <label className="text-sm">
              <div className="text-gray-600 mb-1">Serial Number</div>
              <input
                className="w-full border rounded px-2 py-1"
                value={(editing as any).serial_number || ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    serial_number: e.target.value,
                  } as any)
                }
              />
            </label>
            <label className="text-sm">
              <div className="text-gray-600 mb-1">Type</div>
              <select
                className="w-full border rounded px-2 py-1"
                value={editing.inventory_type || ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    inventory_type: e.target.value as InventoryType,
                  })
                }
              >
                <option value="" disabled>
                  Select type
                </option>
                {INVENTORY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <div className="text-gray-600 mb-1">Status</div>
              <select
                className="w-full border rounded px-2 py-1"
                value={editing.status}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    status: e.target.value as "Active" | "Inactive",
                  })
                }
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>

            <div className="col-span-full flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="border px-3 py-1 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className={`${
                  savingEdit ? "bg-gray-300" : "bg-gray-500 hover:bg-gray-600"
                } text-white px-4 py-1 rounded`}
              >
                {savingEdit ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Masters;
