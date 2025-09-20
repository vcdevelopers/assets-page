import React, { useEffect, useMemo, useState } from "react";
import {
  FiEye,
  FiX,
  FiPackage,
  FiDollarSign,
  FiCalendar,
  FiMapPin,
  FiInfo,
  FiSettings,
} from "react-icons/fi";
import TopSearch from "../../../components/TopSearch";
import TopHead from "../../../components/TopHead";
import NoDataFound from "../../../components/NoDataFound";
import Pagination from "../../../components/Pagination";
import Addgrn from "../../../forms/Addgrn";
import { GetGRNs, type GRN } from "../../../api/endpoints";

const PAGE_SIZE = 10;

const prettify = (key: string, val: any) => {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (key.includes("date") && val) {
    return new Date(val).toLocaleDateString();
  }
  if (key.includes("amount") || key.includes("cost")) {
    return `₹${val}`;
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

const GRNViewModal: React.FC<{
  open: boolean;
  item: any;
  onClose: () => void;
}> = ({ open, item, onClose }) => {
  if (!open || !item) return null;

  const formatPath = (path: any) => {
    if (!path) return "-";
    if (Array.isArray(path)) {
      return path.map((p, idx) => (
        <div key={idx} className="text-xs mb-1">
          <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-medium mr-2 border border-gray-200">
            {p.level}
          </span>
          <span className="text-gray-800">ID: {p.id}</span>
        </div>
      ));
    }
    if (typeof path === "object") {
      return Object.entries(path).map(([key, value]) => (
        <div key={key} className="text-xs mb-1">
          <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-medium mr-2 border border-gray-200">
            Step {key}
          </span>
          <span className="text-gray-800">{String(value)}</span>
        </div>
      ));
    }
    return String(path);
  };

  const stockBucket = item.stock_bucket || {};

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
                  GRN #{item.id}
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  {item.master_name} - {item.master_code}
                </p>
              </div>
              <div className="flex items-center space-x-3">
                {stockBucket.status && (
                  <StatusBadge status={stockBucket.status} />
                )}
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
              {/* GRN Information */}
              <InfoCard icon={FiInfo} title="GRN Information">
                <div className="space-y-1">
                  <DataRow label="GRN ID" value={item.id} />
                  <DataRow label="Master ID" value={item.master} />
                  <DataRow label="Master Name" value={item.master_name} />
                  <DataRow label="Master Code" value={item.master_code} />
                  <DataRow label="Stock ID" value={item.stock} />
                  <DataRow
                    label="Purchase Order ID"
                    value={prettify(
                      "purchase_order_id",
                      item.purchase_order_id
                    )}
                  />
                  <DataRow label="Supplier ID" value={item.supplier_id} />
                  <DataRow
                    label="Created At"
                    value={prettify("created_at", item.created_at)}
                  />
                  <DataRow
                    label="Created By"
                    value={prettify("created_by", item.created_by)}
                  />
                </div>
              </InfoCard>

              {/* Invoice Information */}
              <InfoCard icon={FiDollarSign} title="Invoice Information">
                <div className="space-y-1">
                  <DataRow label="Invoice Number" value={item.invoice_number} />
                  <DataRow
                    label="Invoice Date"
                    value={prettify("invoice_date", item.invoice_date)}
                  />
                  <DataRow
                    label="Invoice Amount"
                    value={prettify("invoice_amount", item.invoice_amount)}
                  />
                  <DataRow label="Payment Mode" value={item.payment_mode} />
                  <DataRow
                    label="Quantity Received"
                    value={item.quantity_received}
                  />
                  <DataRow
                    label="Unit Cost"
                    value={prettify("unit_cost", item.unit_cost)}
                  />
                  <DataRow label="SGST Rate" value={`${item.sgst_rate}%`} />
                  <DataRow label="CGST Rate" value={`${item.cgst_rate}%`} />
                  <DataRow label="IGST Rate" value={`${item.igst_rate}%`} />
                </div>
              </InfoCard>

              {/* Stock Bucket Information */}
              <InfoCard icon={FiPackage} title="Stock Bucket">
                <div className="space-y-1">
                  <DataRow
                    label="Batch Code"
                    value={prettify(
                      "batch_code",
                      stockBucket.batch_code || item.batch_code
                    )}
                  />
                  <DataRow
                    label="Serial Number"
                    value={prettify(
                      "serial_number",
                      stockBucket.serial_number || item.serial_number
                    )}
                  />
                  <DataRow
                    label="Expiry Date"
                    value={prettify(
                      "expiry_date",
                      stockBucket.expiry_date || item.expiry_date
                    )}
                  />
                  <DataRow
                    label="Current Quantity"
                    value={stockBucket.quantity || "-"}
                  />
                  <DataRow
                    label="Status"
                    value={
                      stockBucket.status ? (
                        <StatusBadge status={stockBucket.status} />
                      ) : (
                        "-"
                      )
                    }
                  />
                  <DataRow
                    label="Notes"
                    value={prettify("notes", stockBucket.notes)}
                  />
                </div>
              </InfoCard>

              {/* Location Information */}
              <InfoCard icon={FiMapPin} title="Location Information">
                <div className="space-y-3">
                  <DataRow
                    label="Site ID"
                    value={item.site_id || stockBucket.site_id}
                  />
                  <DataRow
                    label="Building ID"
                    value={item.building_id || stockBucket.building_id}
                  />
                  <DataRow
                    label="Floor ID"
                    value={item.floor_id || stockBucket.floor_id}
                  />
                  <DataRow
                    label="Unit ID"
                    value={item.unit_id || stockBucket.unit_id}
                  />
                  <DataRow
                    label="Location Path"
                    value={
                      item.location_path_text || stockBucket.location_path_text
                    }
                  />

                  <div>
                    <span className="text-xs text-gray-600 block mb-2">
                      Navigation Path
                    </span>
                    <div className="space-y-1">
                      {item.path || stockBucket.path ? (
                        <div className="bg-gray-50 rounded-md p-3 border border-gray-200">
                          <div className="space-y-2">
                            {formatPath(item.path || stockBucket.path)}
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

              {/* Additional Details */}
              <InfoCard icon={FiSettings} title="Additional Details">
                <div className="space-y-1">
                  <DataRow
                    label="Is Deleted"
                    value={prettify("is_deleted", item.is_deleted)}
                  />
                  <DataRow
                    label="Deleted At"
                    value={prettify("deleted_at", item.deleted_at)}
                  />
                  <DataRow
                    label="Deleted By"
                    value={prettify("deleted_by", item.deleted_by)}
                  />
                  {stockBucket.created_at && (
                    <DataRow
                      label="Stock Created At"
                      value={prettify("created_at", stockBucket.created_at)}
                    />
                  )}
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const GRNPage: React.FC = () => {
  const [searchActive, setSearchActive] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [page, setPage] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [rows, setRows] = useState<GRN[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<any | null>(null);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(count / PAGE_SIZE)),
    [count]
  );

async function fetchPage(p = 1) {
  try {
    setLoading(true);
    const data = await GetGRNs({
      page: p,
      page_size: PAGE_SIZE,
      search: searchValue || undefined,
    });

    console.log("API Response:", data); // Add this to debug

    // Handle different response formats
    const results = Array.isArray(data)
      ? data
      : data?.results || data?.data || [];
    const total = Array.isArray(data)
      ? data.length
      : data?.count || data?.total || 0;

    setRows(results);
    setCount(total);
    setPage(p);
  } catch (error) {
    console.error("Fetch error:", error);
    setRows([]);
    setCount(0);
  } finally {
    setLoading(false);
  }
}

  useEffect(() => {
    fetchPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = searchValue
    ? rows.filter((r) =>
        Object.values(r).some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(searchValue.toLowerCase())
        )
      )
    : rows;

  const columns = [
    { key: "action", label: "Action", align: "center" },
    { key: "master_name", label: "Product" },
    { key: "master_code", label: "Code" },
    { key: "invoice_number", label: "Invoice No" },
    { key: "invoice_date", label: "Date" },
    { key: "quantity_received", label: "Qty" },
    { key: "invoice_amount", label: "Amount" },
    { key: "payment_mode", label: "Payment" },
  ];

  return (
    <div className="p-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
      {!showAddForm ? (
        <>
          <TopSearch
            placeholder="Search GRN"
            searchActive={searchActive}
            onSearchToggle={() => setSearchActive((p) => !p)}
            onButtonClick={(label) => label === "Add" && setShowAddForm(true)}
            buttons={["Add", "Export"]}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
          />

          <div className="overflow-x-auto mt-4">
            <table className="min-w-full border border-gray-200 bg-white rounded-lg shadow-sm">
              <TopHead columns={columns} />
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      className="p-4 text-center text-gray-500"
                      colSpan={columns.length}
                    >
                      Loading…
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length}>
                      <NoDataFound />
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr
                      key={item.id}
                      className="text-center border-t border-gray-100 hover:bg-gray-50"
                    >
                      <td className="p-3">
                        <button
                          title="View Details"
                          className="p-2 rounded-md hover:bg-gray-100 text-gray-600 hover:text-gray-800 transition-colors"
                          onClick={() => setViewing(item)}
                        >
                          <FiEye className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="p-3 text-left">
                        <div className="font-medium text-gray-900">
                          {item.master_name}
                        </div>
                        <div className="text-sm text-gray-500">
                          ID: {item.master}
                        </div>
                      </td>
                      <td className="p-3">{item.master_code}</td>
                      <td className="p-3">{item.invoice_number}</td>
                      <td className="p-3">
                        {prettify("invoice_date", item.invoice_date)}
                      </td>
                      <td className="p-3">
                        <span className="font-medium text-gray-900">
                          {item.quantity_received}
                        </span>
                      </td>
                      <td className="p-3">
                        {prettify("invoice_amount", item.invoice_amount)}
                      </td>
                      <td className="p-3">
                        <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-800 border border-gray-300">
                          {item.payment_mode}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={count}
              onPageChange={(p) => fetchPage(p)}
            />
          </div>

          {/* View Modal */}
          <GRNViewModal
            open={!!viewing}
            item={viewing}
            onClose={() => setViewing(null)}
          />
        </>
      ) : (
        <Addgrn
          onSubmit={async () => {
            setShowAddForm(false);
            await fetchPage(1);
          }}
          onCancel={() => setShowAddForm(false)}
        />
      )}
    </div>
  );
};

export default GRNPage;
