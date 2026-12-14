import { useEffect, useState } from "react";
import Navbar from "./Navbar";
import type { Page, Mode } from "../type";
import "./MyGames.css";
import {
  getGameDetails,
  searchGames,
  getOrganizationMembership,
  getOrganizationGames,
  addOrganizationGame,
  type OrganizationMembership,
  type OrganizationGame,
  type GameSearchResult,
} from "../api";

interface MyGamesProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
  mode: Mode;
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn: boolean;
  steamConnected: boolean;
  accountEmail: string;
  onLogout: () => void;

  // Opens and analyzes the selected game in the Developer Dashboard.
  onOpenGame: (appId: string) => void;
  isAdmin?: boolean;
  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;
}

interface ManagedGame {
  appId: string;
  name: string;
  image: string;
  addedAt: string;
  genre?: string;
  organizationId: number;
  organizationName: string;
  relationship: "developed" | "published" | "owned";
  status: "pending" | "verified" | "rejected";

}


function MyGames({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
  mode,
  setMode,
  isLoggedIn,
  steamConnected,
  accountEmail,
  onLogout,
  onOpenGame,
  isAdmin = false,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
  
}: MyGamesProps) {
  // =========================================================
  // STATE
  // =========================================================

  const [games, setGames] = useState<ManagedGame[]>([]);
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [selectedOrganizationId, setSelectedOrganizationId] =useState("");
  const [selectedRelationship, setSelectedRelationship] = useState<"developed" | "published" | "owned">("developed");
  const [loadingGames, setLoadingGames] = useState(true);
  const [loadGamesError, setLoadGamesError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddGame, setShowAddGame] = useState(false);
  const [appIdInput, setAppIdInput] = useState("");
  const [steamSearchResults, setSteamSearchResults] = useState<GameSearchResult[]>([]);  
  const [addGameError, setAddGameError] = useState("");
  const [addingGame, setAddingGame] = useState(false);
  const [openingGameId, setOpeningGameId] = useState<string | null>(
    null
  );

  const [gamePreview, setGamePreview] = useState<{
    appId: string;
    name: string;
    image: string;
  } | null>(null);


  // =========================================================
// LOAD VERIFIED ORGANIZATION GAMES
// =========================================================

useEffect(() => {
  let cancelled = false;

  const loadOrganizationData = async () => {
    setLoadingGames(true);
    setLoadGamesError("");

    try {
      const [membershipResponse, gamesResponse] =
        await Promise.all([
          getOrganizationMembership(),
          getOrganizationGames(),
        ]);

      if (cancelled) return;

      const verifiedMemberships =
        membershipResponse.memberships.filter(
          (membership) =>
            membership.affiliation_status === "verified"
        );

      setMemberships(verifiedMemberships);
      setSelectedOrganizationId(
      verifiedMemberships.length > 0
        ? String(verifiedMemberships[0].organization_id)
        : ""
    );

      const organizationGames: ManagedGame[] =
        gamesResponse.games.filter(
            (game: OrganizationGame) =>
              game.relationship_status !== "rejected"
          )
          .map((game: OrganizationGame) => ({
            appId: String(game.app_id),
            name: game.game_name,
            image: `https://cdn.akamai.steamstatic.com/steam/apps/${game.app_id}/header.jpg`,
            addedAt: game.added_at || "",
            organizationId: game.organization_id,
            organizationName: game.organization_name,
            relationship: game.relationship,
            status: game.relationship_status,
          }));

      setGames(organizationGames);
    } catch (error) {
      if (cancelled) return;

      setLoadGamesError(
        error instanceof Error
          ? error.message
          : "Unable to load your organization's games."
      );
    } finally {
      if (!cancelled) {
        setLoadingGames(false);
      }
    }
  };

  loadOrganizationData();

  return () => {
    cancelled = true;
  };
}, []);


const handleRefreshGames = async () => {
  setLoadingGames(true);
  setLoadGamesError("");

  try {
    const response = await getOrganizationGames();

    const organizationGames: ManagedGame[] = response.games
      .filter((game) => game.relationship_status !== "rejected")
      .map((game) => ({
        appId: String(game.app_id),
        name: game.game_name,
        image: `https://cdn.akamai.steamstatic.com/steam/apps/${game.app_id}/header.jpg`,
        addedAt: game.added_at || "",
        organizationId: game.organization_id,
        organizationName: game.organization_name,
        relationship: game.relationship,
        status: game.relationship_status,
      }));

    setGames(organizationGames);
  } catch (error) {
    setLoadGamesError(
      error instanceof Error
        ? error.message
        : "Unable to refresh your organization's games."
    );
  } finally {
    setLoadingGames(false);
  }
};
  
  // =========================================================
  // FILTER GAMES
  // =========================================================

  const filteredGames = games.filter((game) =>
    game.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const selectedOrganization =
  memberships.find(
    (membership) =>
      String(membership.organization_id) === selectedOrganizationId
  ) ?? memberships[0] ?? null;

  // =========================================================
  // LOOK UP STEAM GAME
  // =========================================================

  const handleGameLookup = async () => {
  const query = appIdInput.trim();

  if (!query) {
    setAddGameError("Please enter a game title.");
    return;
  }

  setAddingGame(true);
  setAddGameError("");
  setGamePreview(null);
  setSteamSearchResults([]);

  try {
    const results = await searchGames(query);

    if (results.length === 0) {
      setAddGameError("No games found. Try another search.");
      return;
    }

    setSteamSearchResults(results);
  } catch (error) {
    setAddGameError(
      error instanceof Error
        ? error.message
        : "Unable to search Steam."
    );
  } finally {
    setAddingGame(false);
  }
};

  // =========================================================
  // ADD GAME
  // =========================================================

  const handleAddGame = async () => {
  if (!gamePreview) return;

  if (!selectedOrganizationId) {
    setAddGameError(
      "You need a verified organization before adding games."
    );
    return;
  }

  const alreadyExists = games.some(
    (game) =>
      game.appId === gamePreview.appId &&
      game.organizationId === Number(selectedOrganizationId)
  );

  if (alreadyExists) {
    setAddGameError(
      "This game is already registered with this organization."
    );
    return;
  }

  setAddingGame(true);
  setAddGameError("");

  try {
    const response = await addOrganizationGame({
      organization_id: Number(selectedOrganizationId),
      app_id: Number(gamePreview.appId),
      relationship: selectedRelationship,
    });

    setShowAddGame(false);
    setAppIdInput("");
    setGamePreview(null);

    setAddGameError("");

    alert(
      `${response.game_name} was submitted successfully and is awaiting administrator approval.`
    );

    // Refresh the organization's game list.
    const gamesResponse = await getOrganizationGames();

    setGames(
      gamesResponse.games.map((game) => ({
        appId: String(game.app_id),
        name: game.game_name,
        image: `https://cdn.akamai.steamstatic.com/steam/apps/${game.app_id}/header.jpg`,
        addedAt: game.added_at || "",
        organizationId: game.organization_id,
        organizationName: game.organization_name,
        relationship: game.relationship,
        status: game.relationship_status,
      }))
    );
  } catch (error) {
    setAddGameError(
      error instanceof Error
        ? error.message
        : "Unable to submit this game."
    );
  } finally {
    setAddingGame(false);
  }
};

  // =========================================================
  // OPEN GAME DASHBOARD
  // =========================================================

  const handleOpenGame = async (appId: string) => {
    if (openingGameId) return;

    setOpeningGameId(appId);

    try {
      await onOpenGame(appId);
    } finally {
      setOpeningGameId(null);
    }
  };

  // =========================================================
  // OPEN ADD GAME MODAL
  // =========================================================

  const openAddGameModal = () => {
    setShowAddGame(true);
    setAppIdInput("");
    setAddGameError("");
    setGamePreview(null);
    setSteamSearchResults([]);
  };

  const closeAddGameModal = () => {
    if (addingGame) return;

    setShowAddGame(false);
    setAppIdInput("");
    setAddGameError("");
    setGamePreview(null);
    setSteamSearchResults([]);
  };

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <main
      className={`my-games-page ${darkMode ? "my-games-dark" : ""}`}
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
        steamConnected={steamConnected}
        accountEmail={accountEmail}
        onLogout={onLogout}
        isAdmin={isAdmin}
        isOrganizationAdmin={isOrganizationAdmin}
        organizationAdminAccessError={organizationAdminAccessError}
      />

      <section className="my-games-content">
        {/* HEADER */}

        <header className="my-games-header">
          <div className="my-games-header-copy">
            <p className="my-games-eyebrow">MY GAMES</p>

            <h1>Your studio's games</h1>

            <p className="my-games-subtitle">
              Add your organization's Steam games, then open any
              verified game to see its player feedback.
            </p>
          </div>

          <div className="my-games-company-profile">
            <div className="my-games-company-logo" aria-hidden="true">
              {selectedOrganization
                ? selectedOrganization.organization_name.charAt(0).toUpperCase()
                : "?"}
            </div>

            <div className="my-games-company-brand">
              <span
                className={`my-games-company-status ${
                  selectedOrganization ? "is-verified" : ""
                }`}
              >
                <span className="my-games-status-dot" aria-hidden="true" />
                {selectedOrganization
                  ? "VERIFIED ORGANIZATION"
                  : "VERIFICATION REQUIRED"}
              </span>

              <strong>
                {selectedOrganization
                  ? selectedOrganization.organization_name
                  : "No organization yet"}
              </strong>

              <small>
                {selectedOrganization
                  ? selectedOrganization.membership_role === "admin"
                    ? "Organization admin"
                    : "Organization member"
                  : "A GameScope admin verifies new members"}
              </small>
            </div>
          </div>
        </header>

        {/* ORGANIZATION STATISTICS */}

        <div className="my-games-stats">
          <div className="my-games-stat-card">
            <span>Total games</span>
            <strong>{games.length}</strong>
            <p>Across your organizations</p>
          </div>

          <div className="my-games-stat-card">
            <span>Verified</span>
            <strong>
              {games.filter((game) => game.status === "verified").length}
            </strong>
            <p>Approved by GameScope</p>
          </div>

          <div className="my-games-stat-card">
            <span>Waiting for approval</span>
            <strong>
              {games.filter((game) => game.status === "pending").length}
            </strong>
            <p>Reviewed by a GameScope admin</p>
          </div>
        </div>

        {/* GAME PORTFOLIO */}

        <div className="my-games-section">
          <div className="my-games-section-heading">
            <div>
              <h2>Games</h2>
              <p>
                Only verified games can be opened.
              </p>
            </div>

            <div className="my-games-actions">
              <label className="my-games-search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>

                <input
                  type="text"
                  placeholder="Search your games"
                  aria-label="Search your games"
                  value={searchTerm}
                  onChange={(event) =>
                    setSearchTerm(event.target.value)
                  }
                />
              </label>

              <button
                type="button"
                className="my-games-add-button my-games-secondary-button"
                onClick={handleRefreshGames}
                disabled={loadingGames}
              >
                {loadingGames ? "Refreshing..." : "Refresh"}
              </button>

              <button
                type="button"
                className="my-games-add-button"
                onClick={openAddGameModal}
                disabled={memberships.length === 0}
              >
                Add a game
              </button>
            </div>
          </div>

          {memberships.length === 0 && (
              <div className="my-games-empty">
                <h3>No verified organization</h3>
                <p>
                  Your organization membership must be verified by a GameScope
                  administrator before you can register games.
                </p>
              </div>
            )}

          {/* GAME CARDS */}

              {loadingGames ? (
                <div className="my-games-empty">
                    <h3>Loading your games</h3>
                    <p>Getting your organization's games from GameScope.</p>
                  </div>
                ) : loadGamesError ? (
                  <div className="my-games-empty">
                    <h3>Couldn't load your games</h3>
                    <p>{loadGamesError}</p>
                  </div>
                ) : filteredGames.length > 0 ? ( 

              <div className="my-games-grid">
              {filteredGames.map((game) => (
                <div
                  className="my-games-card"
                  key={`${game.organizationId}-${game.appId}`}
                >
                  <div className="my-games-card-image">
                    <img
                      src={game.image}
                      alt={game.name}
                      loading="lazy"
                    />
                  </div>

                  <div className="my-games-card-info">
                    <h3>{game.name}</h3>

                    <div className={`my-games-game-status status-${game.status}`}>
                      <span>
                        {game.status === "pending"
                          ? "Waiting for approval"
                          : game.status === "verified"
                            ? "Verified"
                            : "Rejected"}
                      </span>
                    </div>

                    <p className="my-games-game-organization">
                      {game.relationship.charAt(0).toUpperCase() + game.relationship.slice(1)} by {game.organizationName}
                    </p>
                    <p className="my-games-game-relationship">
                      App ID {game.appId}
                    </p>

                    <div className="my-games-card-actions">
                      <button
                        type="button"
                        className="my-games-open-button"
                        onClick={() => handleOpenGame(game.appId)}
                        disabled={openingGameId !== null || game.status !== "verified"}
                      >
                        {openingGameId === game.appId
                          ? "Analyzing..."
                          : game.status === "pending"
                            ? "Waiting for approval"
                            : game.status === "rejected"
                              ? "Rejected"
                              : "Open dashboard"}
                      </button>

                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="my-games-empty">
              <h3>
                {searchTerm
                  ? "No games found"
                  : "No games yet"}
              </h3>

              <p>
                {searchTerm
                  ? "Try searching with another game title."
                  : "Add your organization's first Steam game. A GameScope admin approves it before you can open it."}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ADD GAME MODAL */}

      {showAddGame && (
        <div
          className="my-games-modal-overlay"
          onClick={closeAddGameModal}
        >
          <div
            className="my-games-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="my-games-modal-header">
              <div>
                <h2>Add a game</h2>
                <p>
                  A GameScope admin approves it before it shows up as
                  verified.
                </p>
              </div>

              <button
                type="button"
                className="my-games-modal-close"
                onClick={closeAddGameModal}
                aria-label="Close popup"
              >
                ×
              </button>
            </div>

            <div className="my-games-modal-body">
              <label htmlFor="organization-select">
                    Organization
                  </label>

                  <select
                    id="organization-select"
                    value={selectedOrganizationId}
                    onChange={(event) =>
                      setSelectedOrganizationId(event.target.value)
                    }
                    disabled={addingGame}
                  >
                    <option value="">Choose an organization</option>

                    {memberships.map((membership) => (
                      <option
                        key={membership.organization_id}
                        value={String(membership.organization_id)}
                      >
                        {membership.organization_name}
                      </option>
                    ))}
                  </select>

                  <label htmlFor="game-relationship">
                    Your organization's role
                  </label>

                  <select
                    id="game-relationship"
                    value={selectedRelationship}
                    onChange={(event) =>
                      setSelectedRelationship(
                        event.target.value as "developed" | "published" | "owned"
                      )
                    }
                    disabled={addingGame}
                  >
                    <option value="developed">Developed</option>
                    <option value="published">Published</option>
                    <option value="owned">Owned</option>
                  </select>

              <label htmlFor="steam-app-id">
                Steam game
              </label>

             <div className="my-games-app-id-input">
                <input
                  id="steam-app-id"
                  type="text"
                  placeholder="Game title"
                  value={appIdInput}
                  onChange={(event) => {
                    setAppIdInput(event.target.value);
                    setSteamSearchResults([]);
                    setGamePreview(null);
                    setAddGameError("");
                  }}
                />

                <button
                  type="button"
                  onClick={handleGameLookup}
                  disabled={addingGame || !appIdInput.trim()}
                >
                  {addingGame ? "Searching..." : "Search Steam"}
                </button>
              </div>

              <p className="my-games-input-hint">
                Search Steam by game title, then select the correct game from the results.
              </p>

              {steamSearchResults.length > 0 && (
                <div className="my-games-search-results">
                  {steamSearchResults.map((game) => (
                    <button
                      type="button"
                      key={game.appId}
                      className="my-games-search-result"
                      onClick={async () => {
                        setAddingGame(true);
                        setAddGameError("");

                        try {
                          const details = await getGameDetails(game.appId);

                          setGamePreview({
                            appId: String(details.appId),
                            name: details.name,
                            image:
                              details.headerImage ||
                              `https://cdn.akamai.steamstatic.com/steam/apps/${details.appId}/header.jpg`,
                          });

                          setSteamSearchResults([]);
                        } catch (error) {
                          setAddGameError(
                            error instanceof Error
                              ? error.message
                              : "Unable to load game details."
                          );
                        } finally {
                          setAddingGame(false);
                        }
                      }}
                      disabled={addingGame}
                    >
                      {game.image && (
                        <img src={game.image} alt="" />
                      )}

                      <span>{game.name}</span>
                      <small>App ID {game.appId}</small>
                    </button>
                  ))}
                </div>
              )}

              {addGameError && (
                <div className="my-games-error">
                  {addGameError}
                </div>
              )}

              {gamePreview && (
                <div className="my-games-preview">
                  <img
                    src={gamePreview.image}
                    alt={gamePreview.name}
                  />

                  <div>
                    <span>Selected</span>
                    <h3>{gamePreview.name}</h3>
                    <p>
                      App ID {gamePreview.appId}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="my-games-modal-footer">
              <button
                type="button"
                className="my-games-cancel-button"
                onClick={closeAddGameModal}
                disabled={addingGame}
              >
                Cancel
              </button>

              <button
                type="button"
                className="my-games-confirm-button"
                onClick={handleAddGame}
                disabled={!gamePreview || addingGame || !selectedOrganizationId}
              >
                {addingGame ? "Submitting..." : "Submit for approval"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default MyGames;