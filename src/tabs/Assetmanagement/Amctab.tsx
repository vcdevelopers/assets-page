// AMCTab.tsx
import React, { useMemo, useState } from "react";
import Tabs from "../../components/Tabs";
import AMCExperied from "../Assetmanagement/AMCExpiredAssets";
import AMCDays from "../Assetmanagement/AMCExpiringIn90Days";

type SubTabType = "AMC Expired Asset" | "AMC Expiring in 90 Day";

const AMCTab: React.FC = () => {
  const [activeSubTab, setActiveSubTab] =
    useState<SubTabType>("AMC Expired Asset");
  const [refreshNonce, setRefreshNonce] = useState(0); // used to remount active view

  // TODO: replace this with real site selection later
  const SITE_ID = 1;

  const subTabLabels: SubTabType[] = [
    "AMC Expired Asset",
    "AMC Expiring in 90 Day",
  ];
  const subTabItems = useMemo(
    () => subTabLabels.map((label) => ({ label, key: label })),
    []
  );

  const handleSubTabChange = (key: string | number) => {
    if (typeof key === "string" && subTabLabels.includes(key as SubTabType)) {
      setActiveSubTab(key as SubTabType);
    }
  };

  const handleRefresh = () => setRefreshNonce((n) => n + 1);

  const renderSubTabContent = (tab: string | number) => {
    if (typeof tab !== "string") return null;

    let content: React.ReactNode = null;
    switch (tab as SubTabType) {
      case "AMC Expired Asset":
        content = (
          <AMCExperied key={`expired-${refreshNonce}`} siteId={SITE_ID} />
        );
        break;
      case "AMC Expiring in 90 Day":
        content = <AMCDays key={`exp90-${refreshNonce}`} siteId={SITE_ID} />;
        break;
      default:
        return null;
    }

    return (
      <div className="">
        {/* subtle toolbar inside the card header area */}
       

        <div className="">
          <div className="px-3 sm:px-4 py-3">{content}</div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{ fontFamily: "'PT Sans', sans-serif" }}
      className=""
    >
      <Tabs
        tabs={subTabItems}
        activeTab={activeSubTab}
        onTabChange={handleSubTabChange}
        renderContent={renderSubTabContent}
        orientation="horizontal"
      />
    </div>
  );
};

export default AMCTab;
