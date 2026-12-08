
import { useEffect, useRef, useState } from "react";
import Navbar from "./Navbar";
import "./CompareGames.css";

import {
  searchGames,
  getGameDetails,
  analyzeGame,
  getIssues,
  getReviewCards,
} from "../api";

import type {
  GameSearchResult,
  GameAnalysis,
  GameDetails,
  IssuesReport,
  ReviewCard,
} from "../api";

import type { Page, Mode } from "../type";

interface CompareGamesProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
  mode: Mode;
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn?: boolean;
  steamConnected?: boolean;
  accountEmail?: string;
  onLogout?: () => void;
  isAdmin?: boolean;
  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;
}

interface Game {
  appId: string;
  name: string;
  image?: string;
}

interface GameData {
  appId: string;
  name: string;
  image?: string;
  description?: string;
  totalReviews?: number;
  positiveReviews?: number;
  negativeReviews?: number;
  positiveRate?: number;
  averageQuality?: number;
  helpfulVotes?: number;
  issues: string[];
  strengths: string[];
  warnings: string[];
}

function normalizeGame(game: GameSearchResult): Game {
  return {
    appId: String(game.appId),
    name: game.name,
    image: game.image ?? undefined,
  };
}

function getSteamImage(
  appId: string,
  preferred?: string
): string[] {
  return [
    preferred,
    `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
    `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`,
    `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`,
    `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/capsule_616x353.jpg`,
  ].filter((url): url is string => Boolean(url));
}

function GameArtwork({
  appId,
  image,
  name,
}: {
  appId: string;
  image?: string;
  name: string;
}) {
  const sources = getSteamImage(appId, image);
  const [sourceIndex, setSourceIndex] = useState(0);

  useEffect(() => {
    setSourceIndex(0);
  }, [appId, image]);

  return (
    <div className="compare-artwork">
      {sources[sourceIndex] ? (
        <img
          src={sources[sourceIndex]}
          alt={`${name} cover`}
          onError={() =>
            setSourceIndex((current) => current + 1)
          }
        />
      ) : (
        <div className="compare-artwork-fallback">
          <span>GAME</span>
          <strong>{name.slice(0, 1).toUpperCase()}</strong>
          <small>Artwork unavailable</small>
        </div>
      )}
    </div>
  );
}

async function loadGameData(game: Game): Promise<GameData> {
  const [
    detailsResult,
    analysisResult,
    issuesResult,
    reviewsResult,
  ] = await Promise.allSettled([
    getGameDetails(game.appId),
    analyzeGame(game.appId),
    getIssues(game.appId, 1),
    getReviewCards(game.appId),
  ]);

  // A valid analysis is required for a meaningful comparison.
  if (analysisResult.status === "rejected") {
    throw new Error(
      `Unable to analyze ${game.name}: ${
        analysisResult.reason instanceof Error
          ? analysisResult.reason.message
          : "Analysis request failed."
      }`
    );
  }

  const analysis: GameAnalysis = analysisResult.value;

  const details: GameDetails | null =
    detailsResult.status === "fulfilled"
      ? detailsResult.value
      : null;

  const issues: IssuesReport | null =
    issuesResult.status === "fulfilled"
      ? issuesResult.value
      : null;

  const reviews: ReviewCard[] =
    reviewsResult.status === "fulfilled"
      ? reviewsResult.value
      : [];

  const warnings: string[] = [];

  if (!details) {
    warnings.push("Game details could not be loaded.");
  }

  if (!issues) {
    warnings.push("The issue report could not be loaded.");
  }

  if (reviewsResult.status === "rejected") {
    warnings.push("Review-card data could not be loaded.");
  }

  const helpfulVotes = reviews.reduce(
    (total, review) => total + review.helpfulVotes,
    0
  );

  const issueNames =
    issues?.issues.map((issue) => issue.name) ??
    analysis.topIssues.map((issue) => issue.name);

  const strengths =
    analysis.prosAndCons.pros.map((item) => item.topic);

  return {
    appId: game.appId,
    name: details?.name ?? analysis.game.name ?? game.name,
    image:
      details?.headerImage ??
      game.image,
    description:
      details?.shortDescription ?? undefined,

    totalReviews: analysis.summary.totalReviews,
    positiveReviews: analysis.summary.positiveReviews,
    negativeReviews: analysis.summary.negativeReviews,
    positiveRate: analysis.summary.positivePercentage,
    averageQuality: analysis.summary.reviewQuality,

    helpfulVotes:
      reviewsResult.status === "fulfilled"
        ? helpfulVotes
        : undefined,

    issues: issueNames.slice(0, 5),
    strengths: strengths.slice(0, 5),
    warnings,
  };
}

function formatNumber(value?: number): string {
  if (value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  return Math.round(value).toLocaleString();
}

function formatPercent(value?: number): string {
  if (value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  return `${Math.round(value)}%`;
}

function CompareMetric({
  label,
  left,
  right,
}: {
  label: string;
  left: string;
  right: string;
}) {
  return (
    <div className="compare-metric">
      <div className="compare-metric-value">{left}</div>
      <div className="compare-metric-label">{label}</div>
      <div className="compare-metric-value">{right}</div>
    </div>
  );
}

function CompareGames({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
  mode,
  setMode,
  isLoggedIn = false,
  steamConnected = false,
  accountEmail = "",
  onLogout,
  isAdmin = false,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: CompareGamesProps) {
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Game[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [searchTarget, setSearchTarget] =
    useState<"left" | "right">("left");

  const [leftGame, setLeftGame] = useState<Game | null>(null);
  const [rightGame, setRightGame] = useState<Game | null>(null);

  const [leftData, setLeftData] = useState<GameData | null>(null);
  const [rightData, setRightData] = useState<GameData | null>(null);

  const [loadingComparison, setLoadingComparison] =
    useState(false);

  const [comparisonError, setComparisonError] = useState("");
  const [showResults, setShowResults] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  // -------------------------------------------------
  // GAME SEARCH
  // -------------------------------------------------

  useEffect(() => {
    if (search.trim().length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    const controller = new AbortController();

    const timeout = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");

      try {
        const result = await searchGames(
          search.trim(),
          controller.signal
        );

        if (!controller.signal.aborted) {
          const games = result
            .map(normalizeGame);

          setSearchResults(games.slice(0, 8));

          if (games.length === 0) {
            setSearchError(
              "No games found. Try another title."
            );
          }
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          !(error instanceof DOMException &&
            error.name === "AbortError")
        ) {
          setSearchResults([]);
          setSearchError(
            error instanceof Error
              ? error.message
              : "Couldn't search games. Check your API connection."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [search]);

  // -------------------------------------------------
  // CLOSE SEARCH WHEN CLICKING OUTSIDE
  // -------------------------------------------------

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchResults([]);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };
  }, []);

  // -------------------------------------------------
  // SCROLL TO RESULTS
  // -------------------------------------------------

  useEffect(() => {
    if (showResults && resultsRef.current) {
      resultsRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [showResults]);

  // -------------------------------------------------
  // SELECT GAME
  // -------------------------------------------------

  const selectGame = (game: Game) => {
    if (searchTarget === "left") {
      setLeftGame(game);
      setLeftData(null);
    } else {
      setRightGame(game);
      setRightData(null);
    }

    setSearch("");
    setSearchResults([]);
    setSearchError("");
    setShowResults(false);
    setComparisonError("");
  };

  // -------------------------------------------------
  // COMPARE GAMES
  // -------------------------------------------------

  const handleCompare = async () => {
    if (!leftGame || !rightGame) return;

    if (leftGame.appId === rightGame.appId) {
      setComparisonError(
        "Choose two different games to compare."
      );
      return;
    }

    setLoadingComparison(true);
    setComparisonError("");
    setShowResults(false);

    try {
      const [first, second] = await Promise.all([
        loadGameData(leftGame),
        loadGameData(rightGame),
      ]);

      setLeftData(first);
      setRightData(second);
      setShowResults(true);
    } catch (error) {
      console.error(
        "Game comparison failed:",
        error
      );

      setComparisonError(
        error instanceof Error
          ? error.message
          : "We couldn't load the comparison. Please try again."
      );
    } finally {
      setLoadingComparison(false);
    }
  };

  // -------------------------------------------------
  // CLEAR GAME SELECTION
  // -------------------------------------------------

  const clearSelection = (side: "left" | "right") => {
    if (side === "left") {
      setLeftGame(null);
      setLeftData(null);
    } else {
      setRightGame(null);
      setRightData(null);
    }

    setShowResults(false);
    setComparisonError("");
  };

  const sharedNavbarProps = {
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
    isAdmin,
    isOrganizationAdmin,
    organizationAdminAccessError,
  };

  // -------------------------------------------------
  // RENDER
  // -------------------------------------------------

  return (
    <div className={`compare-page ${darkMode ? "compare-dark" : ""}`}>
      <Navbar {...sharedNavbarProps} />

      <main className="compare-main">
        <section className="compare-hero">
          <div className="compare-eyebrow">
            <span className="compare-eyebrow-dot" />
            PLAYER INTELLIGENCE
          </div>

          <h1>
            Two games.
            <br />
            <span>One clear choice.</span>
          </h1>

          <p>
            Compare real player feedback, recommendations, and recurring
            complaints before you decide what to play.
          </p>
        </section>

        <section className="compare-builder">
          <div className="compare-builder-heading">
            <div>
              <span className="compare-section-kicker">
                BUILD YOUR MATCHUP
              </span>
              <h2>Choose your games</h2>
            </div>

            <span className="compare-step-label">
              01 / SELECT
            </span>
          </div>

          <div className="compare-game-slots">
            {[
              { side: "left" as const, game: leftGame, label: "GAME A" },
              { side: "right" as const, game: rightGame, label: "GAME B" },
            ].map(({ side, game, label }) => (
              <div className="compare-game-slot" key={side}>
                <div className="compare-slot-label">
                  {label}
                </div>

                {game ? (
                  <div className="compare-selected-game">
                    <GameArtwork
                      appId={game.appId}
                      image={game.image}
                      name={game.name}
                    />

                    <div className="compare-selected-info">
                      <strong>{game.name}</strong>
                      <span>Steam App ID: {game.appId}</span>

                      <button
                        type="button"
                        className="compare-text-button"
                        onClick={() => {
                          setSearchTarget(side);
                          setSearch("");
                          setSearchError("");
                          setSearchResults([]);
                          searchRef.current
                            ?.querySelector("input")
                            ?.focus();
                        }}
                      >
                        Change game
                      </button>

                      <button
                        type="button"
                        className="compare-remove-button"
                        onClick={() => clearSelection(side)}
                        aria-label={`Remove ${game.name}`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="compare-empty-slot"
                    onClick={() => {
                      setSearchTarget(side);
                      setSearch("");
                      setSearchResults([]);
                      setSearchError("");
                      searchRef.current
                        ?.querySelector("input")
                        ?.focus();
                    }}
                  >
                    <span className="compare-plus">+</span>
                    <strong>Add a game</strong>
                    <span>Search Steam's catalog</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="compare-search-area" ref={searchRef}>
            <label htmlFor="compare-game-search">
              {searchTarget === "left"
                ? "Find Game A"
                : "Find Game B"}
            </label>

            <div className="compare-search-box">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
              </svg>

              <input
                id="compare-game-search"
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search by game title..."
                autoComplete="off"
              />

              {searching && (
                <span className="compare-search-spinner" />
              )}
            </div>

            {search.length > 0 &&
              search.trim().length < 2 && (
                <p className="compare-search-hint">
                  Enter at least two characters.
                </p>
              )}

            {searchResults.length > 0 && (
              <div className="compare-search-results">
                {searchResults.map((game) => (
                  <button
                    type="button"
                    className="compare-search-result"
                    key={game.appId}
                    onClick={() => selectGame(game)}
                  >
                    <GameArtwork
                      appId={game.appId}
                      image={game.image}
                      name={game.name}
                    />

                    <span className="compare-result-name">
                      <strong>{game.name}</strong>
                      <small>App ID: {game.appId}</small>
                    </span>

                    <span className="compare-result-add">
                      Add
                    </span>
                  </button>
                ))}
              </div>
            )}

            {searchError && (
              <p className="compare-search-hint compare-error">
                {searchError}
              </p>
            )}

            <div className="compare-search-targets">
              <span>Adding to:</span>

              <button
                type="button"
                className={searchTarget === "left" ? "selected" : ""}
                onClick={() => setSearchTarget("left")}
              >
                Game A
              </button>

              <button
                type="button"
                className={searchTarget === "right" ? "selected" : ""}
                onClick={() => setSearchTarget("right")}
              >
                Game B
              </button>
            </div>
          </div>

          {comparisonError && (
            <div className="compare-inline-error" role="alert">
              {comparisonError}
            </div>
          )}

          <button
            type="button"
            className="compare-submit-button"
            disabled={
              !leftGame ||
              !rightGame ||
              loadingComparison
            }
            onClick={handleCompare}
          >
            {loadingComparison ? (
              <>
                <span className="compare-button-spinner" />
                Analyzing both games...
              </>
            ) : (
              <>
                Compare games
                <span aria-hidden="true">→</span>
              </>
            )}
          </button>

          <p className="compare-privacy-note">
            Comparisons use available GameScope and Steam review data.
          </p>
        </section>

        {showResults && leftData && rightData && (
          <section
            className="compare-results"
            ref={resultsRef}
          >
            <div className="compare-results-heading">
              <div>
                <span className="compare-section-kicker">
                  YOUR MATCHUP
                </span>
                <h2>The side-by-side</h2>
              </div>

              <span className="compare-step-label">
                02 / RESULTS
              </span>
            </div>

            <div className="compare-result-cards">
              {[leftData, rightData].map((game, index) => (
                <article
                  className="compare-result-card"
                  key={game.appId}
                >
                  <GameArtwork
                    appId={game.appId}
                    image={game.image}
                    name={game.name}
                  />

                  <div className="compare-result-card-content">
                    <span className="compare-card-letter">
                      GAME {index === 0 ? "A" : "B"}
                    </span>

                    <h3>{game.name}</h3>

                    {game.description && (
                      <p className="compare-description">
                        {game.description}
                      </p>
                    )}

                    {game.warnings.length > 0 && (
                      <p
                        className="compare-description compare-data-warning"
                        role="status"
                      >
                        Some comparison data is unavailable:{" "}
                        {game.warnings.join(" ")}
                      </p>
                    )}

                    <div className="compare-primary-stat">
                      <span>
                        Positive recommendation rate
                      </span>

                      <strong>
                        {formatPercent(game.positiveRate)}
                      </strong>

                      {game.positiveRate !== undefined && (
                        <div className="compare-progress">
                          <span
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  game.positiveRate
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="compare-mini-stats">
                      <div>
                        <span>Total reviews</span>
                        <strong>
                          {formatNumber(game.totalReviews)}
                        </strong>
                      </div>

                      <div>
                        <span>Positive</span>
                        <strong className="compare-positive">
                          {formatNumber(game.positiveReviews)}
                        </strong>
                      </div>

                      <div>
                        <span>Negative</span>
                        <strong className="compare-negative">
                          {formatNumber(game.negativeReviews)}
                        </strong>
                      </div>
                    </div>

                    <div className="compare-detail-stat">
                      <span>Average review quality</span>
                      <strong>
                        {game.averageQuality !== undefined
                          ? game.averageQuality.toFixed(1)
                          : "Not available"}
                      </strong>
                    </div>

                    <div className="compare-detail-stat">
                      <span>Helpful votes in loaded reviews</span>
                      <strong>
                        {formatNumber(game.helpfulVotes)}
                      </strong>
                    </div>

                    <div className="compare-detail-list">
                      <h4>Common complaints</h4>

                      {game.issues.length > 0 ? (
                        <ul>
                          {game.issues.map((issue) => (
                            <li key={issue}>{issue}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>
                          No issue summary was returned.
                        </p>
                      )}
                    </div>

                    <div className="compare-detail-list">
                      <h4>Reported strengths</h4>

                      {game.strengths.length > 0 ? (
                        <ul>
                          {game.strengths.map((strength) => (
                            <li key={strength}>{strength}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>
                          No separate strengths summary was returned.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="compare-metrics-panel">
              <h3>Quick comparison</h3>

              <CompareMetric
                label="Positive recommendation rate"
                left={formatPercent(leftData.positiveRate)}
                right={formatPercent(rightData.positiveRate)}
              />

              <CompareMetric
                label="Total reviews"
                left={formatNumber(leftData.totalReviews)}
                right={formatNumber(rightData.totalReviews)}
              />

              <CompareMetric
                label="Positive reviews"
                left={formatNumber(leftData.positiveReviews)}
                right={formatNumber(rightData.positiveReviews)}
              />

              <CompareMetric
                label="Negative reviews"
                left={formatNumber(leftData.negativeReviews)}
                right={formatNumber(rightData.negativeReviews)}
              />

              <CompareMetric
                label="Helpful votes in loaded reviews"
                left={formatNumber(leftData.helpfulVotes)}
                right={formatNumber(rightData.helpfulVotes)}
              />
            </div>

            <p className="compare-disclaimer">
              A dash means the API did not provide enough data to
              calculate that metric. Review totals reflect GameScope's
              analysis. Helpful votes are calculated from the loaded
              review cards. Review quality uses GameScope's analysis
              score.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default CompareGames;
