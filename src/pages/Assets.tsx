import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Tabs from "../components/Tabs";
import AssetsTab from "../tabs/Assetmanagement/AssetsList";
import { AllAssetBySite, downloadAssetQR } from "../api/endpoints";
import AMCTab from "../tabs/Assetmanagement/Amctab";
import ChecklistTab from "../tabs/Assetmanagement/Checklist";
import PPMTab from "../tabs/Assetmanagement/PPM/Ppm";
import StockItemsTab from "../tabs/Assetmanagement/Stock/Stockitems";
import { showToast } from "../utils/toast";
import { getAuthState } from "../services/loginService";
import { RefreshCcw, QrCode, Download, Search } from "lucide-react";

type TabType = "Assets" | "AMC" | "Checklist" | "PPM" | "Stock Items";

// header filter keys (match your UI placeholders)
export type Filters = {
  action?: string;
  asset_name?: string;
  building?: string;
  floor?: string;
  unit?: string;
  asset_no?: string;
  equipment_id?: string;
  oem_name?: string;
  serial?: string;
};

const Assets = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TabType>("Assets");
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<Filters>({});
  const [qrAssetId, setQrAssetId] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");

  const tabLabels: TabType[] = ["Assets", "AMC", "Checklist", "PPM", "Stock Items"];
  const tabItems = tabLabels.map((label) => ({ label, key: label }));

  // read ?tab=
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get("tab");
    if (tabParam && tabLabels.includes(tabParam as TabType)) {
      setActiveTab(tabParam as TabType);
    }
  }, [location.search]);

  // wait for token
  const [tokenReady, setTokenReady] = useState(!!getAuthState()?.access_token);
  useEffect(() => {
    if (tokenReady) return;
    const id = setInterval(() => {
      if (getAuthState()?.access_token) {
        setTokenReady(true);
        clearInterval(id);
      }
    }, 150);
    return () => clearInterval(id);
  }, [tokenReady]);

  const apiParamMap: Record<keyof Filters, string> = {
    action: "action",
    asset_name: "asset_name",
    building: "building",
    floor: "floor",
    unit: "unit",
    asset_no: "asset_no",
    equipment_id: "equipment_id",
    oem_name: "oem_name",
    serial: "serial",
  };

  const buildParams = (q: Filters) => {
    const out: Record<string, any> = {};
    (Object.keys(q) as (keyof Filters)[]).forEach((k) => {
      const v = q[k];
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        out[apiParamMap[k]] = v;
      }
    });
    return out;
  };

  async function fetchAssets(q: Filters = {}) {
    setLoading(true);
    try {
      const rows = await AllAssetBySite(1, buildParams(q));
      setAssets(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      console.error(err);
      showToast(`Error Occured ${err?.message || "Request failed"}`, "error");
    } finally {
      setLoading(false);
    }
  }

  // first load
  useEffect(() => {
    if (!tokenReady) return;
    if (activeTab !== "Assets") return;
    fetchAssets(filters);
  }, [tokenReady, activeTab]);

  // debounce global search
  useEffect(() => {
    if (activeTab !== "Assets") return;
    const t = setTimeout(() => {
      setFilters((prev) => ({
        ...prev,
        asset_name: searchText || undefined,
      }));
    }, 400);
    return () => clearTimeout(t);
  }, [searchText, activeTab]);

  // re-fetch on filters
  useEffect(() => {
    if (!tokenReady) return;
    if (activeTab !== "Assets") return;
    fetchAssets(filters);
  }, [filters]);

  const handleTabChange = (key: string | number) => {
    if (typeof key === "string" && tabLabels.includes(key as TabType)) {
      setActiveTab(key as TabType);
      const next = new URLSearchParams(location.search);
      next.set("tab", key as string);
      navigate({ search: next.toString() }, { replace: true });
    }
  };

  const handleDownloadQRClick = async () => {
    const id = Number(qrAssetId);
    if (!id || Number.isNaN(id)) {
      showToast("Enter a valid Asset ID", "error");
      return;
    }
    try {
      await downloadAssetQR(id, {
        label: true,
        fileName: `asset-${id}-qr.png`,
      });
      showToast("QR downloaded.", "success");
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || "Failed to download QR", "error");
    }
  };

  const totalText = useMemo(() => {
    const n = assets?.length ?? 0;
    return n === 1 ? "1 asset" : `${n} assets`;
  }, [assets]);

  const columns = [
    { key: "asset_name", label: "Assets" },
    { key: "building_name", label: "Building", fallback: "building_id" },
    { key: "floor_name", label: "Floor", fallback: "floor_id" },
    { key: "unit_name", label: "Unit", fallback: "unit_id" },
    { key: "asset_no", label: "Assets No." },
    { key: "equipment_id", label: "Equipment ID" },
    { key: "oem_name", label: "OEM Name" },
    { key: "serial", label: "Serial Number" },
  ];

  return (
    <div className="h-screen w-screen rounded flex flex-col bg-gray-50"  >
      {/* Tabs */}
      <Tabs
        tabs={tabItems}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        orientation="horizontal"
        renderContent={(tab) => {
          if (tab !== "Assets") {
            if (tab === "AMC") return <AMCTab />;
            if (tab === "Checklist") return <ChecklistTab />;
            if (tab === "PPM") return <PPMTab />;
            if (tab === "Stock Items") return <StockItemsTab />;
            return null;
          }

          return (
            <div className="flex flex-col h-full ">
              {/* Toolbar */}
              <div className="flex items-center justify-between p-2 border-b bg-white shadow-sm">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    aria-label="Search assets"
                    placeholder="Search assets by name…"
                    className="border rounded px-3 py-1 text-sm outline-none"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setFilters((prev) => ({
                          ...prev,
                          asset_name: searchText || undefined,
                        }));
                      }
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    className="w-28 px-2 py-1 border border-slate-300 rounded text-sm"
                    placeholder="Asset ID"
                    value={qrAssetId}
                    onChange={(e) => setQrAssetId(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleDownloadQRClick();
                    }}
                  />
                  <button
                    onClick={handleDownloadQRClick}
                    className="inline-flex items-center gap-1 rounded bg-blue-600 text-white text-xs px-3 py-2 hover:bg-blue-700"
                  >
                    <Download className="w-3.5 h-3.5" /> QR
                  </button>
                  <button
                    onClick={() => fetchAssets(filters)}
                    className="inline-flex items-center gap-1 rounded bg-slate-900 text-white text-xs px-3 py-2 hover:bg-slate-800"
                  >
                    <RefreshCcw className="w-3.5 h-3.5" />
                    Refresh
                  </button>
                </div>
              </div>

              {/* Table Area */}
              <div className="flex-1 overflow-auto bg-white">
                {loading && (
                  <div className="p-4 text-center text-slate-500">Fetching assets…</div>
                )}
                <AssetsTab
                  assets={assets}
                  loading={loading}
                  filters={filters}
                  onChangeFilters={setFilters}
                  onSearch={() => fetchAssets(filters)}
                  columns={columns}
                />
                {!loading && assets?.length === 0 && (
                  <div className="p-4 text-center text-slate-500">
                    No assets to display. Try adjusting filters or search.
                  </div>
                )}
              </div>
            </div>
          );
        }}
      />
    </div>
  );
};

export default Assets;
