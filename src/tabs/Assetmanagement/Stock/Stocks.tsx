// Stocks.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  GetStocks,
  DeleteStock,
  // UpdateStockFromForm, CreateStockFromForm
} from "../../../api/endpoints";
import { readSiteId } from "../../../api/endpoints";
import Pagination from "../../../components/Pagination";
import TableHead from "../../../components/TopHead";
import NoDataFound from "../../../components/NoDataFound";
import AddStocks from "../../../forms/Addstocks";
import { Eye, Pencil, Trash2, X } from "lucide-react";

const PAGE_SIZE = 10;

function formatPath(entry: any): string {
  if (entry?.location_path_text) return entry.location_path_text;

  const p = entry?.path;
  if (!p) return "-";

  // Case 1: object like { "1":"IN THE HALL", "2":"JUST WHEN...", "3":"ON THE LEFT" }
  if (!Array.isArray(p) && typeof p === "object") {
    const keys = Object.keys(p)
      .filter((k) => !Number.isNaN(Number(k)))
      .sort((a, b) => Number(a) - Number(b));
    if (keys.length) {
      return keys.map((k) => `${k}: ${p[k]}`).join(" > ");
    }
    // non-numeric keys fallback
    return Object.entries(p)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(" > ");
  }

  // Case 2: array like [{id:1, level:"site"}, ...]
  if (Array.isArray(p)) {
    return p
      .map((n: any) => `${n?.level ?? "lvl"}:${n?.id ?? "-"}`)
      .join(" > ");
  }

  return "-";
}

const ViewStockModal: React.FC<{
  item: any | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  if (!item) return null;
  const pathText = formatPath(item);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[680px] max-w-[95vw] rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b p-3">
          <div className="font-semibold text-gray-800">Stock Details</div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-gray-100"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 text-sm text-gray-700">
          <div className="grid grid-cols-2 gap-3">
            <Field label="ID" value={item.id} />
            <Field label="Master" value={item.master_name} />
            <Field label="Master Code" value={item.master_code} />
            <Field label="Batch Code" value={item.batch_code || "-"} />
            <Field label="Serial Number" value={item.serial_number || "-"} />
            <Field label="Quantity" value={item.quantity} />
            <Field label="Expiry Date" value={item.expiry_date || "-"} />
            <Field label="Status" value={item.status} />
            <Field label="Site" value={item.site_id ?? "-"} />
            <Field label="Building" value={item.building_id ?? "-"} />
            <Field label="Floor" value={item.floor_id ?? "-"} />
            <Field label="Unit" value={item.unit_id ?? "-"} />
            <Field label="Created At" value={item.created_at} />
            <Field label="Notes" value={item.notes || "-"} />

            <div className="col-span-2">
              <div className="text-[13px] font-medium text-gray-600 mb-1">
                Path
              </div>
              <div className="rounded border bg-gray-50 p-2">{pathText}</div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t p-3">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded border text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: React.ReactNode }> = ({
  label,
  value,
}) => (
  <div className="flex flex-col">
    <div className="text-[13px] text-gray-500">{label}</div>
    <div className="text-[13px] font-medium text-gray-800 break-all">
      {value}
    </div>
  </div>
);

const Stocks = () => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [viewItem, setViewItem] = useState<any | null>(null);

  const [rows, setRows] = useState<any[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(count / PAGE_SIZE)),
    [count]
  );

  const siteId = useMemo(() => readSiteId?.(1) ?? 1, []);

  async function fetchPage(p = 1) {
    const data = await GetStocks({
      page: p,
      page_size: PAGE_SIZE,
      ordering: "-created_at",
      site_id: siteId,
    });
    setRows(data.results ?? []);
    setCount(data.count ?? 0);
    setPage(p);
  }

  useEffect(() => {
    fetchPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  async function handleDelete(id: number) {
    const ok = window.confirm("Delete this stock entry?");
    if (!ok) return;
    await DeleteStock(id);
    // If this was the only row on the last page, move Page back by 1
    const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;
    await fetchPage(nextPage);
  }

  return (
    <div className="p-3" style={{ fontFamily: "'PT Sans', sans-serif" }}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">

          {!showAddForm && !editItem && (
            
            <button
              onClick={() => setShowAddForm(true)}
              className="bg-white border px-3 py-1 rounded text-gray-700 text-sm hover:bg-gray-100"
            >
              + Add Stock
            </button>
          )}
        </div>

        {!showAddForm && !editItem && (
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={count}
            onPageChange={(p: number) => fetchPage(p)}
          />
        )}
      </div> 

      {showAddForm || editItem ? (
        <AddStocks
          initialValues={editItem ?? undefined} // if your AddStocks supports it; otherwise remove
          onSubmit={async () => {
            setShowAddForm(false);
            setEditItem(null);
            await fetchPage(1);
          }}
          onCancel={() => {
            setShowAddForm(false);
            setEditItem(null);
          }}
        />
      ) : (
        <table className="min-w-full text-center text-gray-600 border">
          <TableHead
            columns={[
              { label: "Action", align: "center" },
              { label: "Master", align: "center" },
              { label: "Master Code", align: "center" },
              { label: "Batch Code", align: "center" },
              { label: "Serial Number", align: "center" },
              { label: "Quantity", align: "center" },
              { label: "Expiry Date", align: "center" },
              { label: "Status", align: "center" },
              { label: "Path", align: "center" }, // 👈 added Path column
            ]}
          />
          <tbody>
            {rows.length === 0 ? (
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
                        onClick={() => setViewItem(entry)}
                        className="p-1 rounded hover:bg-gray-100"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        title="Edit"
                        onClick={() => setEditItem(entry)}
                        className="p-1 rounded hover:bg-gray-100"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        title="Delete"
                        onClick={() => handleDelete(entry.id)}
                        className="p-1 rounded hover:bg-gray-100"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>

                  <td className="border px-2 py-1">{entry.master_name}</td>
                  <td className="border px-2 py-1">{entry.master_code}</td>
                  <td className="border px-2 py-1">
                    {entry.batch_code ?? "-"}
                  </td>
                  <td className="border px-2 py-1">
                    {entry.serial_number || "-"}
                  </td>
                  <td className="border px-2 py-1">{entry.quantity}</td>
                  <td className="border px-2 py-1">
                    {entry.expiry_date || "-"}
                  </td>
                  <td className="border px-2 py-1">{entry.status}</td>
                  <td className="border px-2 py-1">
                    {/* Pretty path for table */}
                    <span
                      className="inline-block max-w-[360px] truncate"
                      title={formatPath(entry)}
                    >
                      {formatPath(entry)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}

      {/* View modal */}
      {viewItem && (
        <ViewStockModal item={viewItem} onClose={() => setViewItem(null)} />
      )}
    </div>
  );
};

export default Stocks;
