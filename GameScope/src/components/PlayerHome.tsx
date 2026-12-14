
import { useEffect, useRef, useState } from "react";
import {
  searchGames,
  analyzeGame,
} from "../api";
import type { GameAnalysis } from "../api";
import Navbar from "./Navbar";
import ReviewHero from "./ReviewHero";
import GameTags from "./GameTags";
import type { SearchGame } from "./ReviewHero";
import type { Page, Mode } from "../type";
import "./PlayerHome.css";
import { GameOverview, useGameDetails, useScrollReveal } from "./GameOverview";
import RightGameForPlayer from "./RightGameForPlayer";

interface PlayerHomeProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
  mode: Mode;
  onAnalyzeGame?: (appId: string, analysis: GameAnalysis) => void;
  // The last analysis, shown again when the player comes back
  savedAnalysis?: GameAnalysis | null;

  // My Library: selected game to analyze
  libraryGameToAnalyze: {
    appId: string;
    gameName: string;
  } | null;
  onLibraryGameConsumed: () => void;

  // Authentication
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn: boolean;
  accountEmail: string;
  onLogout: () => void;
  steamConnected: boolean;
  isAdmin?: boolean;
  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

// ==================================================
// ANALYSIS RESULTS
// ==================================================

function AnalysisResults({
  analysis,
  onChooseAnother,
  onRefresh,
  refreshing,
}: {
  analysis: GameAnalysis;
  onChooseAnother: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { summary } = analysis;

  return (
    <section className="player-analysis scroll-reveal">
      <div className="player-section-heading">
        <div>
          <span className="player-eyebrow">GAME INTELLIGENCE</span>
          <h2>Analysis results</h2>
          <p>Player feedback for {analysis.game.name}.</p>
        </div>
      </div>

      <GameTags appId={analysis.game.appId} />

      <div className="player-analysis-stats">
        <article className="player-analysis-stat">
          <span>Total reviews</span>
          <strong>{formatNumber(summary.totalReviews)}</strong>
        </article>

        <article className="player-analysis-stat positive">
          <span>Positive sentiment</span>
          <strong>{summary.positivePercentage.toFixed(1)}%</strong>
          <small>{formatNumber(summary.positiveReviews)} reviews</small>
        </article>

        <article className="player-analysis-stat negative">
          <span>Negative sentiment</span>
          <strong>{summary.negativePercentage.toFixed(1)}%</strong>
          <small>{formatNumber(summary.negativeReviews)} reviews</small>
        </article>

        <article className="player-analysis-stat">
          <span>Review quality</span>
          <strong>{summary.reviewQuality.toFixed(0)}/100</strong>
        </article>
      </div>

      <article className="player-analysis-card scroll-reveal">
        <span className="player-eyebrow">SENTIMENT BREAKDOWN</span>
        <h3>What are players saying?</h3>

        <div className="player-sentiment-bar" aria-label="Review sentiment">
          <div
            className="player-sentiment-positive"
            style={{
              width: `${Math.max(
                0,
                Math.min(100, summary.positivePercentage)
              )}%`,
            }}
          />

          <div
            className="player-sentiment-negative"
            style={{
              width: `${Math.max(
                0,
                Math.min(100, summary.negativePercentage)
              )}%`,
            }}
          />
        </div>

        <div className="player-sentiment-legend">
          <span>
            <i className="player-legend-dot positive-dot" />
            Positive {summary.positivePercentage.toFixed(1)}%
          </span>

          <span>
            <i className="player-legend-dot negative-dot" />
            Negative {summary.negativePercentage.toFixed(1)}%
          </span>
        </div>

        {analysis.analysisSummary && (
          <p className="player-analysis-summary">
            {analysis.analysisSummary}
          </p>
        )}
      </article>

      <div className="player-analysis-columns">
        <article className="player-analysis-card scroll-reveal">
          <span className="player-eyebrow">PLAYER COMPLAINTS</span>
          <h3>Top issues</h3>

          {analysis.topIssues.length > 0 ? (
            <div className="player-analysis-list">
              {analysis.topIssues.slice(0, 6).map((issue, index) => (
                <div className="player-analysis-list-item" key={issue.name}>
                  <span className="player-analysis-rank">{index + 1}</span>
                  <span className="player-analysis-issue-name">
                    {issue.name}
                  </span>
                  <strong>{formatNumber(issue.count)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="player-analysis-empty">
              No common issues were returned for this analysis.
            </p>
          )}
        </article>

        <article className="player-analysis-card scroll-reveal">
          <span className="player-eyebrow">KEY TAKEAWAYS</span>
          <h3>Player insights</h3>

          {analysis.keyInsights.length > 0 ? (
            <div className="player-insights-list">
              {analysis.keyInsights.slice(0, 5).map((insight, index) => (
                <div
                  className={`player-insight-item ${insight.tone}`}
                  key={`${insight.label}-${index}`}
                >
                  <strong>{insight.label}</strong>
                  <p>{insight.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="player-analysis-empty">
              No additional insights were returned.
            </p>
          )}
        </article>
      </div>

      <div className="player-analysis-extra scroll-reveal">
        <div>
          <span>Average player playtime</span>
          <strong>{summary.averagePlaytime.toFixed(1)} hours</strong>
        </div>

        <div>
          <span>High-quality reviews</span>
          <strong>{summary.highQualityPercentage.toFixed(1)}%</strong>
        </div>

        <div>
          <span>Detailed reviews</span>
          <strong>{summary.detailedPercentage.toFixed(1)}%</strong>
        </div>

        <div>
          <span>Reliable feedback</span>
          <strong>{summary.reliablePercentage.toFixed(1)}%</strong>
        </div>
      </div>

      {analysis.mostHelpfulReviews.length > 0 && (
        <article className="player-analysis-card scroll-reveal">
          <span className="player-eyebrow">COMMUNITY FEEDBACK</span>
          <h3>Most helpful reviews</h3>

          <div className="player-helpful-reviews">
            {analysis.mostHelpfulReviews.slice(0, 3).map((review) => (
              <div
                className="player-helpful-review"
                key={review.reviewNumber}
              >
                <div className="player-helpful-review-heading">
                  <span
                    className={
                      review.sentiment === "Positive"
                        ? "positive"
                        : "negative"
                    }
                  >
                    {review.sentiment}
                  </span>

                  <small>
                    {formatNumber(review.helpfulVotes)} helpful votes
                  </small>
                </div>

                <p>{review.text}</p>
              </div>
            ))}
          </div>
        </article>
      )}

      {analysis.analyzedAt && (
        <p className="player-analysis-timestamp">
          Analysis timestamp: {new Date(analysis.analyzedAt).toLocaleString()}
        </p>
      )}

      <div className="player-analysis-actions">
        <button
          type="button"
          className="player-analysis-secondary"
          onClick={onChooseAnother}
        >
          Choose Another Game
        </button>

        <button
          type="button"
          className="player-analysis-primary"
          onClick={onRefresh}
          disabled={refreshing}
        >
          {refreshing ? "Refreshing reviews..." : "Refresh Analysis"}
        </button>
      </div>
    </section>
  );
}

// ==================================================
// PLAYER HOME
// ==================================================

function PlayerHome({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
  mode,
  onAnalyzeGame,
  savedAnalysis = null,

  // My Library
  libraryGameToAnalyze,
  onLibraryGameConsumed,

  // Authentication
  setMode,
  isLoggedIn = false,
  steamConnected = false,
  accountEmail = "",
  onLogout,
  isAdmin = false,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: PlayerHomeProps) {
  const revealRef = useScrollReveal();

  const [searchValue, setSearchValue] = useState(
    () => savedAnalysis?.game.name ?? ""
  );
  const [libraryGameName, setLibraryGameName] = useState("");

  // Prevent the same library selection from being processed twice.
  const lastLibraryGameRef = useRef<string | null>(null);

  const [searchResults, setSearchResults] = useState<SearchGame[]>([]);
  const [selectedGame, setSelectedGame] = useState<SearchGame | null>(() =>
    savedAnalysis
      ? { appId: savedAnalysis.game.appId, name: savedAnalysis.game.name }
      : null
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");


  const [analysis, setAnalysis] = useState<GameAnalysis | null>(savedAnalysis);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const searchRequestId = useRef(0);
  const analysisRequestId = useRef(0);

  // After a reload the saved analysis arrives after the first render
  useEffect(() => {
    if (!savedAnalysis || analysis || analysisLoading) return;

    setAnalysis(savedAnalysis);
    setSelectedGame({
      appId: savedAnalysis.game.appId,
      name: savedAnalysis.game.name,
    });
    setSearchValue(savedAnalysis.game.name);
  }, [savedAnalysis]);

  const typedValue = searchValue.trim();

  const detailsAppId =
    selectedGame?.appId ??
    (/^\d+$/.test(typedValue) ? typedValue : "");

  const {
    details,
    loading: detailsLoading,
    error: detailsError,
  } = useGameDetails(detailsAppId);

  // Search suggestions only. Selecting a result does not analyze it.
  useEffect(() => {
    const query = searchValue.trim();

    if (
      (query.length < 2 && selectedTags.length === 0) ||
      (/^\d+$/.test(query) && selectedTags.length === 0) ||
      selectedGame !== null
    ) {
      searchRequestId.current += 1;
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError("");
      return;
    }

    const controller = new AbortController();
    const requestId = ++searchRequestId.current;

    const timeoutId = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");

      try {
        const games = await searchGames(query, controller.signal, selectedTags);

        if (
          !controller.signal.aborted &&
          requestId === searchRequestId.current
        ) {
          setSearchResults(games);
        }
      } catch {
        if (
          !controller.signal.aborted &&
          requestId === searchRequestId.current
        ) {
          setSearchError("Unable to search games. Please try again.");
          setSearchResults([]);
        }
      } finally {
        if (
          !controller.signal.aborted &&
          requestId === searchRequestId.current
        ) {
          setSearchLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchValue, selectedGame, selectedTags]);

  

  
  // This is the only function that requests a review analysis.
  const runAnalysis = async (appId: string, refresh = false) => {
    if (!appId || analysisLoading || refreshing) return;

    const requestId = ++analysisRequestId.current;

    setAnalysisError("");

    if (refresh) {
      setRefreshing(true);
    } else {
      setAnalysis(null);
      setAnalysisLoading(true);
    }

    try {
      const result = await analyzeGame(appId, refresh);

      // Ignore stale responses if the user changed games.
      if (requestId !== analysisRequestId.current) return;

      setAnalysis(result);
      onAnalyzeGame?.(result.game.appId || appId, result);
    } catch (error) {
      if (requestId !== analysisRequestId.current) return;

      setAnalysisError(
        error instanceof Error
          ? error.message
          : "Unable to analyze this game. Please try again."
      );
    } finally {
      if (requestId === analysisRequestId.current) {
        setAnalysisLoading(false);
        setRefreshing(false);
      }
    }
  };

  // Automatically analyze a game selected from My Library.
  useEffect(() => {
    if (!libraryGameToAnalyze) {
      lastLibraryGameRef.current = null;
      return;
    }

    const { appId, gameName } = libraryGameToAnalyze;

    if (!appId || lastLibraryGameRef.current === appId) {
      return;
    }

    lastLibraryGameRef.current = appId;

    // Populate the overview with the selected game's information.
    setSearchValue(appId);
    setSelectedGame(null);
    setLibraryGameName(gameName);

    setSearchResults([]);
    setSearchError("");
    setAnalysis(null);
    setAnalysisError("");
    setAnalysisLoading(false);
    setRefreshing(false);

    // Invalidate any previous in-flight analysis.
    analysisRequestId.current += 1;

    // Start analysis using the existing Player Home analysis function.
    void runAnalysis(appId);

    // Tell App.tsx that this selection has been handled.
    onLibraryGameConsumed();
  }, [libraryGameToAnalyze, onLibraryGameConsumed]);

  // An unreleased game has nothing to review, so it is never analyzed.
  const notReleased =
    details !== null &&
    details.appId === detailsAppId &&
    details.comingSoon;

  const earlyAccess =
    details !== null &&
    details.appId === detailsAppId &&
    details.earlyAccess;

  // Form submission is what starts the analysis.
  const handleSearch = () => {
    const value = searchValue.trim();

    if (!value) {
      setSearchError("Enter a game name or Steam App ID.");
      return;
    }

    if (notReleased) {
      setSearchError("Waiting for this game to be reviewed...");
      return;
    }

    if (selectedGame && selectedGame.name === value) {
      setLibraryGameName("");
      void runAnalysis(selectedGame.appId);
      return;
    }

    if (/^\d+$/.test(value)) {
      setLibraryGameName("");
      void runAnalysis(value);
      return;
    }

    setSearchError(
      "Select a game from the search results before analyzing it."
    );
  };

  const handleSearchChange = (value: string) => {
    searchRequestId.current += 1;
    analysisRequestId.current += 1;

    setSearchValue(value);
    setSelectedGame(null);
    setLibraryGameName("");
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError("");

    setAnalysis(null);
    setAnalysisError("");
    setAnalysisLoading(false);
    setRefreshing(false);
  };

  const handleSelectGame = (game: SearchGame) => {
    searchRequestId.current += 1;
    analysisRequestId.current += 1;

    setSelectedGame(game);
    setSearchValue(game.name);
    setLibraryGameName("");
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError("");

    setAnalysis(null);
    setAnalysisError("");
    setAnalysisLoading(false);
    setRefreshing(false);
  };

  const handleChooseAnother = () => {
    searchRequestId.current += 1;
    analysisRequestId.current += 1;

    setSearchValue("");
    setSelectedGame(null);
    setLibraryGameName("");
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError("");

    setAnalysis(null);
    setAnalysisError("");
    setAnalysisLoading(false);
    setRefreshing(false);

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const displayedGameName =
    details?.name ??
    selectedGame?.name ??
    libraryGameName ??
    "";

  return (
    <main
      ref={revealRef}
      className={`player-home ${darkMode ? "player-home-dark" : ""}`}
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

      <ReviewHero
        mode={mode}
        searchValue={searchValue}
        onSearchChange={handleSearchChange}
        results={selectedGame ? [] : searchResults}
        searching={searchLoading}
        onSelect={handleSelectGame}
        onSubmit={handleSearch}
        status={
          searchError ||
          (searchLoading
            ? "Searching Steam..."
            : selectedTags.length > 0 && !searchValue.trim()
              ? "Searching games with the selected tags..."
            : notReleased
              ? "Waiting for this game to be reviewed... It isn't out on Steam yet."
              : earlyAccess
                ? "This game is in Early Access, so its reviews can change a lot between updates."
                : "Type a game's name and pick it from the list, or enter its App ID.")
        }
        statusIsError={searchError !== ""}
        buttonLabel={
          notReleased
            ? "NOT OUT YET"
            : analysisLoading
              ? "ANALYZING..."
              : refreshing
                ? "REFRESHING..."
                : "ANALYZE GAME"
        }
        buttonDisabled={analysisLoading || refreshing || notReleased}
        links={[
          { label: "COMPARE GAMES", onClick: () => setCurrentPage("compare") },
        ]}
        selectedTags={selectedTags}
        onSelectedTagsChange={setSelectedTags}
      />

      {/* SELECTED GAME DETAILS */}
      {detailsAppId && (
        <GameOverview
          appId={detailsAppId}
          name={displayedGameName}
          details={details}
          loading={detailsLoading}
          error={detailsError}
          eyebrow="PLAYER INSIGHTS"
          note="Click Analyze Game to view review sentiment, common issues, and personalized game-fit insights."
        />
      )}

      {/* ANALYSIS LOADING */}
      {analysisLoading && (
        <section className="player-analysis-loading scroll-reveal" aria-live="polite">
          <div className="player-analysis-spinner" />
          <h2>Analyzing player feedback...</h2>
          <p>
            GameScope is requesting review statistics and player insights.
            This may take a little while for a game that has not been
            analyzed before.
          </p>
        </section>
      )}

      {/* ANALYSIS ERROR */}
      {analysisError && !analysisLoading && (
        <section className="player-analysis-error scroll-reveal" role="alert">
          <h2>Analysis could not be completed</h2>
          <p>{analysisError}</p>

          <button
            type="button"
            className="player-analysis-primary"
            onClick={() => {
              if (detailsAppId) void runAnalysis(detailsAppId);
            }}
          >
            Try Again
          </button>
        </section>
      )}

      {/* RESULTS APPEAR AFTER ANALYSIS */}
      {analysis && !analysisLoading && (
        <>
          <AnalysisResults
            analysis={analysis}
            onChooseAnother={handleChooseAnother}
            onRefresh={() => void runAnalysis(analysis.game.appId, true)}
            refreshing={refreshing}
          />

          {/* Personalized assessment is hidden until analysis succeeds. */}
          <section className="scroll-reveal">
            <RightGameForPlayer
              key={analysis.game.appId}
              appId={analysis.game.appId}
              gameName={analysis.game.name}
              darkMode={darkMode}
            />
          </section>
        </>
      )}

      <footer className="player-footer scroll-reveal">
        <span>GameScope</span>
        <span>Make informed gaming decisions.</span>
      </footer>
    </main>
  );
}

export default PlayerHome;
