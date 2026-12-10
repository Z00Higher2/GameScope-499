
import { useEffect, useState } from "react";
import Navbar from "./Navbar";
import AdminOrganizations from "./AdminOrganizations";
import OrganizationAdmin from "./OrganizationAdmin";
import type { AccentColor, Mode, Page } from "../type";
import "./OrganizationManagement.css";

interface OrganizationManagementProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
  accentColor: AccentColor;
  setAccentColor: React.Dispatch<React.SetStateAction<AccentColor>>;
  mode: Mode;
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn: boolean;
  accountEmail: string;
  onLogout: () => void;
  steamConnected: boolean;
  onSteamConnect: () => void;
  onSteamDisconnect: () => void;
  isAdmin: boolean;
  isOrganizationAdmin: boolean;
  organizationAdminAccessError: string;
  currentUserId: number;
}

type ManagementTab = "platform" | "organization";

function OrganizationManagement({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
  accentColor,
  setAccentColor,
  mode,
  setMode,
  isLoggedIn,
  accountEmail,
  onLogout,
  steamConnected,
  onSteamConnect,
  onSteamDisconnect,
  isAdmin,
  isOrganizationAdmin,
  organizationAdminAccessError,
  currentUserId,
}: OrganizationManagementProps) {
  const [activeTab, setActiveTab] = useState<ManagementTab>(() => {
  const savedTab = sessionStorage.getItem(
    "gamescope-organization-management-tab"
  );

  if (savedTab === "platform" && isAdmin) {
    return "platform";
  }

  if (savedTab === "organization" && isOrganizationAdmin) {
    return "organization";
  }

  return isAdmin ? "platform" : "organization";
});

  useEffect(() => {
    sessionStorage.setItem(
      "gamescope-organization-management-tab",
      activeTab
    );
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "platform" && !isAdmin && isOrganizationAdmin) {
      setActiveTab("organization");
    } else if (
      activeTab === "organization" &&
      !isOrganizationAdmin &&
      isAdmin
    ) {
      setActiveTab("platform");
    }
  }, [activeTab, isAdmin, isOrganizationAdmin]);

  return (
    <div
      className={`organization-management-page ${
        darkMode ? "organization-management-dark" : ""
      }`}
    >
      <Navbar
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        onLogoClick={onLogoClick}
        mode={mode}
        setMode={setMode}
        isLoggedIn={isLoggedIn}
        accountEmail={accountEmail}
        onLogout={onLogout}
        steamConnected={steamConnected}
        onSteamConnect={onSteamConnect}
        onSteamDisconnect={onSteamDisconnect}
        isAdmin={isAdmin}
        isOrganizationAdmin={isOrganizationAdmin}
        organizationAdminAccessError={organizationAdminAccessError}
      />

      {isAdmin && isOrganizationAdmin && (
        <div
          className="organization-management-tabs"
          role="tablist"
          aria-label="Organization management sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "platform"}
            className={`organization-management-tab ${
              activeTab === "platform" ? "active" : ""
            }`}
            onClick={() => setActiveTab("platform")}
          >
            <span className="organization-management-tab-indicator" />
            Platform Management
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "organization"}
            className={`organization-management-tab ${
              activeTab === "organization" ? "active" : ""
            }`}
            onClick={() => setActiveTab("organization")}
          >
            <span className="organization-management-tab-indicator" />
            Organization Admin
          </button>
        </div>
      )}

      <div className="organization-management-content">
        {activeTab === "platform" && isAdmin && (
          <AdminOrganizations
            darkMode={darkMode}
            setDarkMode={setDarkMode}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            onLogoClick={onLogoClick}
            accentColor={accentColor}
            setAccentColor={setAccentColor}
            mode={mode}
            setMode={setMode}
            isLoggedIn={isLoggedIn}
            accountEmail={accountEmail}
            onLogout={onLogout}
            steamConnected={steamConnected}
            onSteamConnect={onSteamConnect}
            onSteamDisconnect={onSteamDisconnect}
            isAdmin={isAdmin}
            isOrganizationAdmin={isOrganizationAdmin}
            hideNavbar
          />
        )}

        {activeTab === "organization" && isOrganizationAdmin && (
          <OrganizationAdmin
            darkMode={darkMode}
            setDarkMode={setDarkMode}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            onLogoClick={onLogoClick}
            mode={mode}
            setMode={setMode}
            isLoggedIn={isLoggedIn}
            accountEmail={accountEmail}
            onLogout={onLogout}
            steamConnected={steamConnected}
            onSteamConnect={onSteamConnect}
            onSteamDisconnect={onSteamDisconnect}
            isAdmin={isAdmin}
            isOrganizationAdmin={isOrganizationAdmin}
            organizationAdminAccessError={organizationAdminAccessError}
            currentUserId={currentUserId}
            accentColor={accentColor}
            hideNavbar
          />
        )}
      </div>
    </div>
  );
}

export default OrganizationManagement;
