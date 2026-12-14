
import { useEffect, useMemo, useState } from "react";
import Navbar from "./Navbar";
import type { Page, Mode } from "../type";
import { getImportedSteamLibrary } from "../api";
import type { SteamLibraryGame } from "../api";
import { TagChips } from "./GameTags";
import "./MyLibrary.css";

interface MyLibraryProps {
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
  isAdmin?: boolean;
  onAnalyzeGame: (appId: string, gameName: string) => void;
  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;

}

/*
 * Parse date-only values as local dates to prevent timezone shifts.
 */

function parseLastPlayedDate(value: string | null): Date | null {
  if (!value) return null;

  const cleaned = value.trim();
  const lower = cleaned.toLowerCase();

  const today = new Date();

  if (lower === "today") {
    return new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );
  }

  if (lower === "yesterday") {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    return new Date(
      yesterday.getFullYear(),
      yesterday.getMonth(),
      yesterday.getDate()
    );
  }

  const daysAgo = lower.match(/^(\d+)\s+days?\s+ago$/);

  if (daysAgo) {
    const date = new Date(today);
    date.setDate(date.getDate() - Number(daysAgo[1]));

    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
  }

  const dateOnlyMatch = cleaned.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (dateOnlyMatch) {
    const date = new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3])
    );

    if (
      date.getFullYear() !== Number(dateOnlyMatch[1]) ||
      date.getMonth() !== Number(dateOnlyMatch[2]) - 1 ||
      date.getDate() !== Number(dateOnlyMatch[3])
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(cleaned);

  return Number.isNaN(date.getTime()) ? null : date;
}

/*
 * Display a readable last-played date.
 */
function formatLastPlayed(value: string | null): string {
  if (!value) return "Never played";

  const date = parseLastPlayedDate(value);

  if (!date) return "Unknown";

  const now = new Date();

  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const playedDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  const difference = Math.round(
    (today.getTime() - playedDate.getTime()) /
      (1000 * 60 * 60 * 24)
  );

  if (difference < 0) return "Unknown";
  if (difference === 0) return "Today";
  if (difference === 1) return "Yesterday";
  if (difference < 7) return `${difference} days ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year:
      date.getFullYear() !== now.getFullYear()
        ? "numeric"
        : undefined,
  });
}

/*
 * Determine whether a game was played within the last 14 calendar days.
 */
function wasRecentlyPlayed(value: string | null): boolean {
  const date = parseLastPlayedDate(value);

  if (!date) return false;

  const now = new Date();

  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const playedDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  const difference = Math.round(
    (today.getTime() - playedDate.getTime()) /
      (1000 * 60 * 60 * 24)
  );

  return difference >= 0 && difference <= 14;
}

function MyLibrary({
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
  isAdmin = false,
  onAnalyzeGame,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: MyLibraryProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [games, setGames] = useState<SteamLibraryGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  /*
   * Load games imported by the GameScope Chrome extension.
   */
  useEffect(() => {
    const controller = new AbortController();

    async function loadLibrary() {
      if (!isLoggedIn || !steamConnected || mode !== "player") {
        setGames([]);
        setLoading(false);
        setRefreshing(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await getImportedSteamLibrary(
          controller.signal
        );

        setGames(response.games ?? []);
      } catch (err) {
        if (
          err instanceof DOMException &&
          err.name === "AbortError"
        ) {
          return;
        }

        setGames([]);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your imported Steam library."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadLibrary();

    return () => {
      controller.abort();
    };
  }, [
    isLoggedIn,
    steamConnected,
    accountEmail,
    mode,
  ]);

  /*
   * Reload the games already imported into GameScope.
   */
  async function handleRefresh() {
    if (
      !isLoggedIn ||
      !steamConnected ||
      mode !== "player" ||
      refreshing
    ) {
      return;
    }

    const controller = new AbortController();

    setRefreshing(true);
    setError("");

    try {
      const response = await getImportedSteamLibrary(
        controller.signal
      );

      setGames(response.games ?? []);
    } catch (err) {
      if (
        err instanceof DOMException &&
        err.name === "AbortError"
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to refresh your imported Steam library."
      );
    } finally {
      setRefreshing(false);
    }
  }

  /*
   * Filter the library by game title.
   */
  const filteredGames = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return games;
    }

    return games.filter((game) =>
      game.name.toLowerCase().includes(normalizedSearch)
    );
  }, [games, searchTerm]);

  /*
   * Library statistics.
   */
  const totalGames = games.length;

  const totalPlaytime = games.reduce(
    (total, game) => total + (game.playtime ?? 0),
    0
  );

  const recentlyPlayed = games.filter((game) =>
    wasRecentlyPlayed(game.lastPlayed)
  ).length;

  const formattedPlaytime = totalPlaytime.toLocaleString(
    undefined,
    {
      maximumFractionDigits: 1,
    }
  );

  /*
   * Shared navigation props.
   */
  const navbar = (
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
  );

  /*
   * Developer mode cannot access the Player library.
   */
  if (mode !== "player") {
    return (
      <main
        className={`my-library ${
          darkMode ? "my-library-dark" : ""
        }`}
      >
        {navbar}

        <section className="library-content">
          <div className="library-empty">
            <h3>My Library is a Player feature</h3>
            <p>
              Switch to Player Mode to view your Steam collection.
            </p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main
      className={`my-library ${
        darkMode ? "my-library-dark" : ""
      }`}
    >
      {navbar}

      <section className="library-content">
        {/* Header */}
        <header className="library-header">
          <div className="library-header-copy">
            <p className="library-eyebrow">MY LIBRARY</p>

            <h1>Your Steam games</h1>

            <p className="library-subtitle">
              Everything you own on Steam, with your playtime.
            </p>
          </div>

          <div
            className={`library-connection-status ${
              steamConnected ? "is-connected" : ""
            }`}
          >
            <span
              className="connection-indicator"
              aria-hidden="true"
            />

            {steamConnected
              ? "Steam connected"
              : "Steam not connected"}
          </div>
        </header>

        {/* Steam account not connected */}
        {!steamConnected && (
          <div className="library-empty">
            <h3>Connect your Steam account</h3>

            <p>
              Link your Steam account from your Profile to see
              your owned games and playtime here.
            </p>

            <button
              type="button"
              className="library-analyze-button"
              onClick={() => setCurrentPage("profile")}
            >
              Go to Profile
            </button>
          </div>
        )}

        {/* Connected Steam account */}
        {steamConnected && (
          <>
            {/* Statistics */}
            <div className="library-stats">
              <div className="library-stat-card">
                <span className="stat-label">
                  Games owned
                </span>

                <h2>
                  {loading
                    ? "—"
                    : totalGames.toLocaleString()}
                </h2>

                <p>On Steam</p>
              </div>

              <div className="library-stat-card">
                <span className="stat-label">
                  Total playtime
                </span>

                <h2>
                  {loading
                    ? "—"
                    : `${formattedPlaytime} hrs`}
                </h2>

                <p>Across every game</p>
              </div>

              <div className="library-stat-card">
                <span className="stat-label">
                  Recently played
                </span>

                <h2>
                  {loading ? "—" : recentlyPlayed}
                </h2>

                <p>Games played in the last 14 days</p>
              </div>
            </div>

            {/* Games section */}
            <div className="library-games-section">
              <div className="library-games-heading">
                <div>
                  <h2>Games</h2>

                  <p>
                    Pick one to analyze its Steam reviews.
                  </p>
                </div>

                <label className="library-search">
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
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
                    disabled={loading}
                  />
                </label>
              </div>

              {/* Refresh row */}
              <div className="library-refresh-row">
                <span>
                  {loading
                    ? "Loading your imported games..."
                    : `${filteredGames.length} of ${totalGames} games`}
                </span>

                <button
                  type="button"
                  className="library-analyze-button"
                  onClick={handleRefresh}
                  disabled={loading || refreshing}
                >
                  {refreshing
                    ? "Refreshing..."
                    : "Refresh library"}
                </button>
              </div>

              {/* Error state */}
              {error && (
                <div className="library-empty">
                  <h3>Unable to load your library</h3>

                  <p>{error}</p>

                  <button
                    type="button"
                    className="library-analyze-button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                  >
                    {refreshing
                      ? "Trying again..."
                      : "Try Again"}
                  </button>
                </div>
              )}

              {/* Loading state */}
              {!error && loading && (
                <div className="library-empty">
                  <h3>Loading your games</h3>

                  <p>
                    Please wait while GameScope retrieves your
                    imported Steam collection.
                  </p>
                </div>
              )}

              {/* Empty library */}
              {!error &&
                !loading &&
                games.length === 0 && (
                  <div className="library-empty">
                    <h3>Your Steam library hasn't been imported yet</h3>

                    <p>
                      Connect your Steam account and import your
                      games using the GameScope Steam Library
                      extension.
                    </p>

                    <button
                      type="button"
                      className="library-analyze-button"
                      onClick={() => setCurrentPage("profile")}
                    >
                      Go to Profile
                    </button>
                  </div>
                )}

              {/* Game cards */}
              {!error &&
                !loading &&
                games.length > 0 && (
                  <div className="library-game-grid">
                    {filteredGames.length > 0 ? (
                      filteredGames.map((game) => (
                        <div
                          className="library-game-card"
                          key={game.appId}
                        >
                          <img
                            src={
                              game.image ||
                              `https://cdn.akamai.steamstatic.com/steam/apps/${game.appId}/header.jpg`
                            }
                            alt={game.name}
                            className="library-game-image"
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.style.visibility =
                                "hidden";
                            }}
                          />

                          <div className="library-game-info">
                            <h3>{game.name}</h3>

                            <div className="library-game-meta">
                              <span>
                                {(game.playtime ?? 0).toLocaleString(
                                  undefined,
                                  {
                                    maximumFractionDigits: 1,
                                  }
                                )}{" "}
                                hours played
                              </span>

                              <span>
                                Last played:{" "}
                                {formatLastPlayed(game.lastPlayed)}
                              </span>
                            </div>

                            <TagChips tags={game.tags} />

                            <button
                              type="button"
                              className="library-analyze-button"
                              onClick={() =>
                                onAnalyzeGame(game.appId, game.name)
                              }
                            >
                              Analyze
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="library-empty">
                        <h3>No games found</h3>

                        <p>
                          Try searching with a different game title.
                        </p>
                      </div>
                    )}
                  </div>
                )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

export default MyLibrary;
