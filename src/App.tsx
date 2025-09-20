// App.tsx
import React, { useEffect, useRef } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "./App.css";

import Asset from "./pages/Assets";
import AddAssetForm from "./forms/AddAssetForm";
import AMCExpiredAssets from "./tabs/Assetmanagement/AMCExpiredAssets";
import AddAMCForm from "./forms/AddAMCForm";
import AMCExpired90Days from "./tabs/Assetmanagement/AMCExpiringIn90Days";
import ChecklistTab from "./tabs/Assetmanagement/Checklist";
import Checklistform from "./forms/Checklistform";
import AssociationBtn from "./forms/Associationbtn";
import AssetDetails from "./pages/AssetDetails";
import Navbar from "./layouts/Navbar ";
import AssetChecklist from "./pages/AssetChecklist";
import RunSubmit from "./pages/RunSubmit";
import PublicAsset from "./pages/PublicAsset";
import Login from "./pages/Login";

import {
  refreshAccessToken,
  bootstrapAuth,
  getAuthState,
} from "./services/loginService";

function App() {
  const bootstrapped = useRef(false);
  const location = useLocation();
  const onLoginPage = location.pathname.startsWith("/login");

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    (async () => {
      // Skip auth bootstrap if already on /login
      if (onLoginPage) return;

      const ok = await bootstrapAuth();
      if (!ok || !getAuthState()) {
        const here =
          window.location.pathname +
          window.location.search +
          window.location.hash;
        const q = new URLSearchParams({ redirect: here }).toString();
        window.location.assign(`/login?${q}`);
      }
    })();

    // Skip refresh timer on /login
    if (onLoginPage) return;
    const id = setInterval(() => {
      refreshAccessToken();
    }, 10 * 60 * 1000);

    return () => clearInterval(id);
  }, [onLoginPage]);

  return (
    <>
      {/* Hide navbar on login */}
      {!onLoginPage && <Navbar />}

      <main
        className={`min-h-screen ${
          onLoginPage ? "" : "bg-gray-100 pt-20"
        } w-full`}
      >
        <div className="w-full px-4 md:px-6">
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route>
              <Route
                path="/assets/:assetId/checklist"
                element={<AssetChecklist />}
              />
              <Route path="/public/asset" element={<PublicAsset />} />
              <Route path="/runs/:runId" element={<RunSubmit />} />
              <Route index element={<ChecklistTab />} />
              <Route path="assetmanagement" element={<Asset />} />
              <Route path="addasset" element={<AddAssetForm />} />
              <Route path="/assets/view" element={<AssetDetails />} />
              <Route path="amcexpiredassets" element={<AMCExpiredAssets />} />
              <Route path="amcexpiring90days" element={<AMCExpired90Days />} />
              <Route
                path="addamc"
                element={<AddAMCForm onSubmit={() => {}} />}
              />
              <Route
                path="addchecklist"
                element={
                  <Checklistform onSubmit={() => {}} onClose={() => {}} />
                }
              />
              <Route
                path="checklist/:id/associations"
                element={<AssociationBtn />}
              />
            </Route>
          </Routes>
        </div>
      </main>

      <Toaster position="top-right" reverseOrder={false} />
    </>
  );
}

export default App;
