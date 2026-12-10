import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Navbar from "./Navbar";
import type { AccentColor, Mode, Page } from "../type";
import {
  demoteOrganizationAdmin,
  getOrganizationAdminMembers,
  getOrganizationAdminRequests,
  getOrganizationMembership,
  promoteOrganizationAdmin,
  removeOrganizationAdminMember,
  reviewOrganizationAdminRequest,
} from "../api";
import type {
  OrganizationAdminMember,
  OrganizationAdminRequest,
  OrganizationMembership,
} from "../api";
import "./OrganizationAdmin.css";

interface OrganizationAdminProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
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
  accentColor: AccentColor;
  hideNavbar?: boolean;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

function formatDate(value: string | null): string {
  if (!value) return "Date unavailable";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Date unavailable"
    : dateFormatter.format(parsed);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function OrganizationAdmin({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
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
  accentColor,
  hideNavbar = false,

}: OrganizationAdminProps) {
  const [adminOrganizations, setAdminOrganizations] = useState<
    OrganizationMembership[]
  >([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [members, setMembers] = useState<OrganizationAdminMember[]>([]);
  const [requests, setRequests] = useState<OrganizationAdminRequest[]>([]);
  const [loadingOrganizations, setLoadingOrganizations] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadingError, setLoadingError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [processingAction, setProcessingAction] = useState<string | null>(
    null
  );
  const workspaceRequestId = useRef(0);

  const selectedOrganization = useMemo(
    () =>
      adminOrganizations.find(
        (membership) =>
          String(membership.organization_id) === selectedOrganizationId
      ) ?? null,
    [adminOrganizations, selectedOrganizationId]
  );

  useEffect(() => {
    let cancelled = false;

    const loadOrganizations = async () => {
      setLoadingOrganizations(true);
      setLoadingError("");
      try {
        const { memberships } = await getOrganizationMembership();
        if (cancelled) return;
        const activeOrganizations = memberships.filter(
          (membership) =>
            membership.membership_role === "admin" &&
            membership.affiliation_status === "verified"
        );
        setAdminOrganizations(activeOrganizations);
        setSelectedOrganizationId((previous) => {
          if (
            activeOrganizations.some(
              (membership) =>
                String(membership.organization_id) === previous
            )
          ) {
            return previous;
          }
          return activeOrganizations.length
            ? String(activeOrganizations[0].organization_id)
            : "";
        });
      } catch (error) {
        if (cancelled) return;
        setLoadingError(
          errorMessage(error, "Unable to load your organizations.")
        );
      } finally {
        if (!cancelled) setLoadingOrganizations(false);
      }
    };

    void loadOrganizations();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadWorkspace = useCallback(async (organizationId: number) => {
    const requestId = ++workspaceRequestId.current;
    setLoadingWorkspace(true);
    setLoadingError("");
    try {
      const [requestResponse, memberResponse] = await Promise.all([
        getOrganizationAdminRequests(organizationId),
        getOrganizationAdminMembers(organizationId),
      ]);
      if (requestId !== workspaceRequestId.current) return;
      setRequests(requestResponse.requests);
      setMembers(memberResponse.members);
    } catch (error) {
      if (requestId !== workspaceRequestId.current) return;
      setLoadingError(
        errorMessage(error, "Unable to load organization administration.")
      );
    } finally {
      if (requestId === workspaceRequestId.current) {
        setLoadingWorkspace(false);
      }
    }
  }, []);

  useEffect(() => {
    const organizationId = Number(selectedOrganizationId);
    if (!Number.isSafeInteger(organizationId) || organizationId <= 0) {
      setRequests([]);
      setMembers([]);
      setLoadingWorkspace(false);
      return;
    }
    void loadWorkspace(organizationId);
  }, [loadWorkspace, selectedOrganizationId]);

  const runAction = async (
    actionKey: string,
    action: () => Promise<unknown>,
    fallback: string,
    success?: string
  ) => {
    if (processingAction) return;
    const organizationId = Number(selectedOrganizationId);
    setProcessingAction(actionKey);
    setActionError("");
    setSuccessMessage("");
    try {
      const result = await action();
      if (success) {
        setSuccessMessage(success);
      } else if (
        result &&
        typeof result === "object" &&
        "promotions_remaining" in result &&
        typeof result.promotions_remaining === "number" &&
        "admin_limit" in result &&
        typeof result.admin_limit === "number"
      ) {
        const remaining = result.promotions_remaining;
        const adminLimit = result.admin_limit;
        setSuccessMessage(
          `Administrator promoted. The current cap is ${adminLimit} admins; ${remaining} promotion${
            remaining === 1 ? "" : "s"
          } remain in the current 30-day quota.`
        );
      }
      await loadWorkspace(organizationId);
    } catch (error) {
      setActionError(errorMessage(error, fallback));
    } finally {
      setProcessingAction(null);
    }
  };

  const handleMembershipReview = (
    request: OrganizationAdminRequest,
    decision: "verified" | "rejected"
  ) => {
    const actionKey = `request-${request.user_id}`;
    void runAction(
      actionKey,
      () =>
        reviewOrganizationAdminRequest(
          request.organization_id,
          request.user_id,
          decision
        ),
      "Unable to review this membership request.",
      decision === "verified"
        ? `${request.username} was approved for ${request.organization_name}.`
        : `${request.username}'s request was rejected.`
    );
  };

  const handleRemoveMember = (member: OrganizationAdminMember) => {
    if (
      !window.confirm(
        `Remove ${member.username} from ${selectedOrganization?.organization_name}?`
      )
    ) {
      return;
    }
    void runAction(
      `remove-${member.user_id}`,
      () =>
        removeOrganizationAdminMember(
          member.organization_id,
          member.user_id
        ),
      "Unable to remove this organization member.",
      `${member.username} was removed from the organization.`
    );
  };

  const handlePromotion = (member: OrganizationAdminMember) => {
    void runAction(
      `promote-${member.user_id}`,
      () =>
        promoteOrganizationAdmin(member.organization_id, member.user_id),
      "Unable to promote this member."
    );
  };

  const handleDemotion = (member: OrganizationAdminMember) => {
    if (
      !window.confirm(
        `Demote ${member.username} from organization administrator?`
      )
    ) {
      return;
    }
    void runAction(
      `demote-${member.user_id}`,
      () =>
        demoteOrganizationAdmin(member.organization_id, member.user_id),
      "Unable to demote this organization administrator.",
      `${member.username} is now an organization member.`
    );
  };

  return (
    <div
      className={`organization-admin-page ${
        darkMode ? "organization-admin-dark" : "organization-admin-light"
      } organization-admin-accent-${accentColor}`}
    >
      {!hideNavbar && (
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
          )}

      <main className="organization-admin-main">
        <header className="organization-admin-header">
          <div className="organization-admin-eyebrow">
            <span />
            ORGANIZATION ADMINISTRATION
          </div>
          <h1>
            Team Management<span>.</span>
          </h1>
          <p>
            Review membership requests and manage administrators and members
            for organizations where you have admin access.
          </p>
        </header>

        {loadingOrganizations ? (
          <div className="organization-admin-state" role="status">
            Loading your organization access...
          </div>
        ) : loadingError && adminOrganizations.length === 0 ? (
          <div className="organization-admin-error" role="alert">
            <strong>Could not load organization admin access</strong>
            <p>{loadingError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
            >
              Reload page
            </button>
          </div>
        ) : adminOrganizations.length === 0 ? (
          <div className="organization-admin-state">
            <strong>No organization-admin access</strong>
            <p>
              This account does not currently have an active administrator
              membership.
            </p>
          </div>
        ) : (
          <>
            <div className="organization-admin-toolbar">
              <label htmlFor="organization-admin-select">
                Organization
              </label>
              <select
                id="organization-admin-select"
                value={selectedOrganizationId}
                disabled={processingAction !== null}
                onChange={(event) => {
                  setSelectedOrganizationId(event.target.value);
                  setActionError("");
                  setSuccessMessage("");
                }}
              >
                {adminOrganizations.map((organization) => (
                  <option
                    key={organization.organization_id}
                    value={organization.organization_id}
                  >
                    {organization.organization_name}
                  </option>
                ))}
              </select>
              {selectedOrganization && (
                <span>
                  Organization #{selectedOrganization.organization_id}
                </span>
              )}
            </div>

            {actionError && (
              <div className="organization-admin-error" role="alert">
                {actionError}
              </div>
            )}
            {successMessage && (
              <div className="organization-admin-success" role="status">
                {successMessage}
              </div>
            )}
            {loadingError && (
              <div className="organization-admin-error" role="alert">
                {loadingError}
              </div>
            )}

            <section
              className="organization-admin-section"
              aria-labelledby="organization-requests-heading"
            >
              <div className="organization-admin-section-heading">
                <div>
                  <h2 id="organization-requests-heading">
                    Membership requests
                  </h2>
                  <p>Approve or reject pending developer applications.</p>
                </div>
                <span className="organization-admin-count">
                  {requests.length} pending
                </span>
              </div>

              {loadingWorkspace ? (
                <div className="organization-admin-state" role="status">
                  Loading requests...
                </div>
              ) : requests.length === 0 ? (
                <div className="organization-admin-state">
                  <strong>No pending membership requests</strong>
                  <p>New applications for this organization appear here.</p>
                </div>
              ) : (
                <div className="organization-admin-list">
                  {requests.map((request) => {
                    const isProcessing =
                      processingAction === `request-${request.user_id}`;
                    return (
                      <article
                        className="organization-admin-card"
                        key={`${request.organization_id}-${request.user_id}`}
                      >
                        <div className="organization-admin-card-info">
                          <h3>{request.username}</h3>
                          <p>Account email: {request.account_email}</p>
                          <p>
                            Organization email:{" "}
                            {request.organization_email || "Not provided"}
                          </p>
                          <span>
                            Requested {formatDate(request.requested_at)}
                          </span>
                        </div>
                        <div className="organization-admin-actions">
                          <button
                            type="button"
                            className="organization-admin-approve"
                            disabled={processingAction !== null}
                            onClick={() =>
                              handleMembershipReview(request, "verified")
                            }
                          >
                            {isProcessing ? "Working..." : "Approve"}
                          </button>
                          <button
                            type="button"
                            className="organization-admin-reject"
                            disabled={processingAction !== null}
                            onClick={() =>
                              handleMembershipReview(request, "rejected")
                            }
                          >
                            Reject
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section
              className="organization-admin-section"
              aria-labelledby="organization-members-heading"
            >
              <div className="organization-admin-section-heading">
                <div>
                  <h2 id="organization-members-heading">Verified members</h2>
                  <p>
                    Promote members, manage other admins, or remove members
                    from this organization.
                  </p>
                </div>
                <span className="organization-admin-count">
                  {members.length} members
                </span>
              </div>

              {loadingWorkspace ? (
                <div className="organization-admin-state" role="status">
                  Loading members...
                </div>
              ) : members.length === 0 ? (
                <div className="organization-admin-state">
                  <strong>No verified members yet</strong>
                  <p>Approved organization members will appear here.</p>
                </div>
              ) : (
                <div className="organization-admin-list">
                  {members.map((member) => {
                    const isProcessing =
                      processingAction === `promote-${member.user_id}` ||
                      processingAction === `demote-${member.user_id}` ||
                      processingAction === `remove-${member.user_id}`;
                    const isCurrentAdmin =
                      member.user_id === currentUserId;
                    return (
                      <article
                        className="organization-admin-card"
                        key={`${member.organization_id}-${member.user_id}`}
                      >
                        <div className="organization-admin-card-info">
                          <h3>
                            {member.username}
                            {isCurrentAdmin && (
                              <span className="organization-admin-you">
                                You
                              </span>
                            )}
                          </h3>
                          <p>{member.email}</p>
                          {member.organization_email && (
                            <p>
                              Organization email: {member.organization_email}
                            </p>
                          )}
                          <span className="organization-admin-role">
                            {member.membership_role === "admin"
                              ? "Organization admin"
                              : "Member"}
                          </span>
                        </div>
                        <div className="organization-admin-actions">
                          {member.membership_role === "member" ? (
                            <>
                              <button
                                type="button"
                                className="organization-admin-promote"
                                disabled={processingAction !== null}
                                onClick={() => handlePromotion(member)}
                              >
                                {isProcessing ? "Working..." : "Promote"}
                              </button>
                              <button
                                type="button"
                                className="organization-admin-reject"
                                disabled={processingAction !== null}
                                onClick={() => handleRemoveMember(member)}
                              >
                                Remove
                              </button>
                            </>
                          ) : isCurrentAdmin ? (
                            <span className="organization-admin-self-note">
                              You cannot demote yourself
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="organization-admin-reject"
                              disabled={processingAction !== null}
                              onClick={() => handleDemotion(member)}
                            >
                              {isProcessing ? "Working..." : "Demote"}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default OrganizationAdmin;
