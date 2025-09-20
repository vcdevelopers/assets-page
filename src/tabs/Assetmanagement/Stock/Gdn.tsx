import React, { useEffect, useMemo, useState } from "react";
import TopSearch from "../../../components/TopSearch";
import TopHead from "../../../components/TopHead";
import NoDataFound from "../../../components/NoDataFound";
import Pagination from "../../../components/Pagination";
import Addgdn from "../../../forms/Addgdn";
import { GetGDNs, type GDN } from "../../../api/endpoints";

const PAGE_SIZE = 10;

const GDNPage: React.FC = () => {
  const [searchActive, setSearchActive] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [page, setPage] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [rows, setRows] = useState<GDN[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(count / PAGE_SIZE)),
    [count]
  );

  async function fetchPage(p = 1) {
    try {
      setLoading(true);
      const data = await GetGDNs({
        page: p,
        page_size: PAGE_SIZE,
        search: searchValue || undefined,
      });
      setRows(data.results || []);
      setCount(data.count || 0);
      setPage(p);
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
    { key: "gdn_number", label: "GDN No" },
    { key: "stock_entry", label: "Stock Entry" },
    { key: "dispatched_date", label: "Date" },
    { key: "quantity_dispatched", label: "Qty" },
    { key: "receiver_id", label: "Receiver" },
  ];

  return (
    <div className="p-4" style={{ fontFamily: "'PT Sans', sans-serif" }}>
      {!showAddForm ? (
        <>
          <TopSearch
            placeholder="Search GDN"
            searchActive={searchActive}
            onSearchToggle={() => setSearchActive((p) => !p)}
            onButtonClick={(label) => label === "Add" && setShowAddForm(true)}
            buttons={["Add", "Export"]}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
          />

          <div className="overflow-x-auto mt-4">
            <table className="min-w-full border">
              <TopHead columns={columns} />
              <tbody>
                {loading ? (
                  <tr>
                    <td className="p-4 text-center" colSpan={columns.length}>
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
                    <tr key={item.id} className="text-center border-t">
                      {columns.map((col) => (
                        <td key={col.key} className="p-2">
                          {(item as any)[col.key] ?? "-"}
                        </td>
                      ))}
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
        </>
      ) : (
        <Addgdn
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

export default GDNPage;
