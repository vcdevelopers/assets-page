// src/pages/ChecklistTab.tsx
import React, { useEffect, useMemo, useState } from "react";
import { FiEye, FiEdit, FiSearch } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import NoDataFound from "../../components/NoDataFound";
import TableHead from "../../components/TopHead";
import Pagination from "../../components/Pagination";
import IconButton from "../../components/IconButton";
import { GetChecklist } from "../../api/endpoints";
import { showToast } from "../../../src/utils/toast"; // keep your existing pathing

const PAGE_SIZE = 10;

type ApiChecklist = {
  id: number;
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  priority: number;
  frequency: string;
  created_at: string;
  updated_at: string;
  group_count: number;
};

type Row = {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  groupCount: number;
  frequency: string;
  priority: string;
};

const PRIORITY_LABEL: Record<number, string> = {
  1: "Low",
  2: "Mid",
  3: "High",
};

const humanize = (s?: string) =>
  !s
    ? ""
    : s
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (m) => m.toUpperCase());

const formatDDMMYYYY = (iso: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("en-GB");
};

// UI helpers
const PriorityPill: React.FC<{ level: string }> = ({ level }) => {
  const base =
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium";
  const color =
    level === "High"
      ? "bg-red-100 text-red-700"
      : level === "Mid"
      ? "bg-amber-100 text-amber-700"
      : "bg-emerald-100 text-emerald-700";
  return <span className={`${base} ${color}`}>{level}</span>;
};

const SoftBadge: React.FC<{ text: string }> = ({ text }) => (
  <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs">
    {text || "-"}
  </span>
);

const ChecklistTab: React.FC = () => {
  const navigate = useNavigate();

  const [searchActive, setSearchActive] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);

  const columns = useMemo(
    () => [
      "Action",
      "Name",
      "Start Date",
      "End Date",
      "No. Of Group",
      "Frequency",
      "Priority Level",
      "Associations",
    ],
    []
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const data: ApiChecklist[] | { results: ApiChecklist[] } =
          await GetChecklist();
        const list = Array.isArray(data) ? data : data?.results ?? [];
        const mapped: Row[] = list.map((c) => ({
          id: c.id,
          name: c.name,
          startDate: formatDDMMYYYY(c.start_date),
          endDate: formatDDMMYYYY(c.end_date),
          groupCount: c.group_count ?? 0,
          frequency: humanize(c.frequency),
          priority: PRIORITY_LABEL[c.priority] ?? String(c.priority),
        }));
        if (mounted) setRows(mapped);
      } catch (err: any) {
        showToast(`Error Occured ${err?.message || "Request failed"}`, "error");
        if (mounted) setRows([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredData = useMemo(() => {
    const needle = searchValue.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((item) =>
      [
        item.name,
        item.startDate,
        item.endDate,
        String(item.groupCount),
        item.frequency,
        item.priority,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    );
  }, [rows, searchValue]);

  const totalPages = Math.ceil(filteredData.length / PAGE_SIZE) || 1;
  const paginatedData = filteredData.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  useEffect(() => setPage(1), [searchValue]);

  return (
    <div
      className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5"
      style={{ fontFamily: "'PT Sans', sans-serif" }}
    >
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
        <div className="flex items-center gap-2">
          <button
            aria-label="Toggle Search"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition ${
              searchActive
                ? "border-slate-300 bg-slate-100 text-slate-800"
                : "border-slate-200 hover:bg-slate-50 text-slate-700"
            }`}
            onClick={() => setSearchActive((s) => !s)}
            title="Toggle column search"
          >
            <FiSearch className="text-slate-600" />
            {searchActive ? "Hide Filters" : "Show Filters"}
          </button>

          <button
            className="inline-flex items-center gap-2 rounded-lg bg-[#7991BB] text-white px-3 py-1.5 text-sm hover:bg-[#5f77a3] transition"
            onClick={() => navigate("/addchecklist")}
          >
            + Add
          </button>

          <button
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 transition"
            onClick={() => {
              /* wire your export here */
            }}
          >
            Export
          </button>
        </div>

        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={filteredData.length}
          onPageChange={setPage}
          showControls={true}
        />
      </div>

      {/* Loading state */}
      {loading && (
        <div className="py-12 text-center text-slate-600">Loading…</div>
      )}

      {/* Table */}
      {!loading && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full table-auto">
            <TableHead columns={columns.map((label) => ({ label }))} />

            <thead>
              {searchActive && (
                <tr className="bg-slate-50/70">
                  <td className="p-2 border-b border-slate-200"></td>
                  {[
                    "Name",
                    "Start Date",
                    "End Date",
                    "No. Of Group",
                    "Frequency",
                    "Priority Level",
                    "Associations",
                  ].map((col) => (
                    <td
                      key={col}
                      className="border-b border-slate-200 px-2 py-1.5"
                    >
                      {[
                        "Name",
                        "Start Date",
                        "End Date",
                        "Frequency",
                        "Priority Level",
                      ].includes(col) ? (
                        <input
                          type="text"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-300"
                          placeholder={`Search ${col.toLowerCase()}`}
                          onChange={(e) => setSearchValue(e.target.value)}
                        />
                      ) : (
                        <div className="h-7" />
                      )}
                    </td>
                  ))}
                </tr>
              )}
            </thead>

            <tbody>
              {paginatedData.length > 0 ? (
                paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 text-sm">
                    {/* Action */}
                    <td className="p-2 border-b border-slate-200">
                      <div className="flex gap-2">
                        <IconButton tooltip="View">
                          <FiEye />
                        </IconButton>
                        <IconButton
                          tooltip="Edit"
                          onClick={() =>
                            navigate("/add-checklist", {
                              state: { initialData: item },
                            })
                          }
                        >
                          <FiEdit />
                        </IconButton>
                      </div>
                    </td>

                    {/* Name */}
                    <td className="p-2 border-b border-slate-200">
                      <span className="font-medium text-slate-800">
                        {item.name}
                      </span>
                    </td>

                    {/* Dates */}
                    <td className="p-2 border-b border-slate-200">
                      {item.startDate}
                    </td>
                    <td className="p-2 border-b border-slate-200">
                      {item.endDate}
                    </td>

                    {/* Group Count */}
                    <td className="p-2 border-b border-slate-200">
                      <span className="inline-flex items-center justify-center rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-xs min-w-[2rem]">
                        {item.groupCount}
                      </span>
                    </td>

                    {/* Frequency */}
                    <td className="p-2 border-b border-slate-200">
                      <SoftBadge text={item.frequency} />
                    </td>

                    {/* Priority */}
                    <td className="p-2 border-b border-slate-200">
                      <PriorityPill level={item.priority} />
                    </td>

                    {/* Associations */}
                    <td className="p-2 border-b border-slate-200">
                      <button
                        className="inline-flex items-center rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-1 text-xs transition"
                        onClick={() =>
                          navigate(`/checklist/${item.id}/associations`)
                        }
                      >
                        Associations
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="text-center py-8 text-slate-500"
                  >
                    <NoDataFound />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ChecklistTab;
