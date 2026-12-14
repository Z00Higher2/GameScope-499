
import { useEffect, useRef, useState } from "react";

import Navbar from "./Navbar";
import ReviewHero from "./ReviewHero";
import { GameOverview, useGameDetails, useScrollReveal } from "./GameOverview";
import {
  analyzeGame,
  searchGames,
} from "../api";
import type { GameAnalysis, GameSearchResult } from "../api";
import type { Page, Mode } from "../type";

import "./Dashboard.css";

interface DashboardProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  mode: Mode;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;

  analyzed: boolean;
  setAnalyzed: React.Dispatch<React.SetStateAction<boolean>>;

  analyzedAppId: string;
  setAnalyzedAppId: React.Dispatch<React.SetStateAction<string>>;

  analysis: GameAnalysis | null;
  setAnalysis: React.Dispatch<React.SetStateAction<GameAnalysis | null>>;

  onLogoClick: () => void;

  // Authentication
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn?: boolean;
  accountEmail?: string;
  onLogout?: () => void;

  onAnalysisComplete?: (result: GameAnalysis) => void;
  isAdmin?: boolean;

  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;
}

function Dashboard({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  analyzed,
  setAnalyzed,
  analyzedAppId,
  setAnalyzedAppId,
  analysis,
  setAnalysis,
  onLogoClick,
  mode,

  // Authentication
  setMode,
  isLoggedIn = false,
  accountEmail = "",
  onLogout,
  onAnalysisComplete,
  isAdmin = false,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: DashboardProps) {
  // ==================================================
  // GAME SEARCH
  // ==================================================

  // One box for both a game name and a Steam App ID
  const [gameSearch, setGameSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedGame, setSelectedGame] =
    useState<GameSearchResult | null>(null);

  const typedAppId = /^\d+$/.test(gameSearch.trim())
    ? gameSearch.trim()
    : "";

  // ==================================================
  // LOADING / ERRORS
  // ==================================================

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ==================================================
  // GAME SEARCH RESULTS
  // ==================================================

  const [gameSearchResults, setGameSearchResults] =
    useState<GameSearchResult[]>([]);
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);
  const [scrollToResults, setScrollToResults] = useState(false);

  useEffect(() => {
    const query = gameSearch.trim();

    if ((!query && selectedTags.length === 0) || selectedGame || typedAppId) {
      setGameSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      setSearching(true);
      searchGames(query, controller.signal, selectedTags)
        .then((results) => {
          setGameSearchResults(results);
          setSearchError(
            results.length === 0
              ? selectedTags.length > 0
                ? "No Steam games found with those tags. Try another tag or game name."
                : "No Steam games found. Try another name or enter the App ID."
              : ""
          );
        })
        .catch((searchFailure: Error) => {
          if (searchFailure.name !== "AbortError") {
            setGameSearchResults([]);
            setSearchError(searchFailure.message);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [gameSearch, selectedGame, selectedTags, typedAppId]);

  // ==================================================
  // ANALYZED GAME
  // ==================================================

  const gameName =
    analysis?.game.name ||
    (analyzedAppId
      ? `Steam Game ${analyzedAppId}`
      : "Enter a Steam App ID");

  // The picked or typed game, otherwise the one already analyzed
  const detailsAppId =
    selectedGame?.appId || typedAppId || (analyzed ? analyzedAppId : "");

  const {
    details,
    loading: detailsLoading,
    error: detailsError,
  } = useGameDetails(detailsAppId);

  const revealRef = useScrollReveal();

  // ==================================================
  // ANALYZE GAME
  // ==================================================

  const handleAnalyze = async (
    gameToAnalyze?: GameSearchResult,
    refresh = false
  ) => {
    const trimmedAppId =
      gameToAnalyze?.appId || selectedGame?.appId || typedAppId;

    if (!trimmedAppId) {
      setError(
        gameSearch.trim()
          ? "Pick a game from the list, or enter its Steam App ID (for example 620 for Portal 2)."
          : "Search for a game or enter its Steam App ID."
      );
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await analyzeGame(trimmedAppId, refresh);

      setAnalysis(result);
      setAnalyzed(true);
      setAnalyzedAppId(result.game.appId);
      onAnalysisComplete?.(result);

      setSelectedGame(null);
      setGameSearch("");

      setScrollToResults(true);
    } catch (analyzeFailure) {
      setError(
        analyzeFailure instanceof Error
          ? analyzeFailure.message
          : "The analysis failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==================================================
  // RE-ANALYZE CURRENT GAME
  // ==================================================

  const handleReanalyze = () => {
    if (!analyzedAppId) return;

    void handleAnalyze(
      {
        name: gameName,
        appId: analyzedAppId,
      },
      true
    );
  };

  // ==================================================
  // SELECT GAME
  // ==================================================

  const handleSelectGame = (game: GameSearchResult) => {
    setSelectedGame(game);
    setGameSearch(game.name);
    setError("");
  };

  const showDeveloperResults =
    mode === "developer" &&
    currentPage === "dashboard" &&
    analyzed &&
    analysis !== null &&
    analysis.game.appId === detailsAppId &&
    !loading;

  // Scroll down once the new results are on screen
  useEffect(() => {
    if (scrollToResults && showDeveloperResults) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth" });
      setScrollToResults(false);
    }
  }, [scrollToResults, showDeveloperResults]);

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
        accountEmail={accountEmail}
        onLogout={onLogout}
        isAdmin={isAdmin}
        isOrganizationAdmin={isOrganizationAdmin}
        organizationAdminAccessError={organizationAdminAccessError}
      />

      <ReviewHero
        mode={mode}
        searchValue={gameSearch}
        onSearchChange={(value) => {
          setGameSearch(value);
          setSelectedGame(null);
          setError("");
        }}
        results={selectedGame ? [] : gameSearchResults}
        searching={searching}
        onSelect={handleSelectGame}
        onSubmit={() => void handleAnalyze()}
        status={
          error ||
          searchError ||
          (loading
            ? "Analyzing reviews... a game analyzed for the first time takes about 15 seconds."
            : searching
              ? "Searching Steam..."
              : selectedGame
                ? `${selectedGame.name} selected. Press ANALYZE GAME.`
                : typedAppId
                  ? `Press ANALYZE GAME to use Steam App ID ${typedAppId}.`
                  : "Type a game's name and pick it from the list, or enter its App ID.")
        }
        statusIsError={error !== "" || searchError !== ""}
        buttonLabel={loading ? "ANALYZING..." : "ANALYZE GAME"}
        buttonDisabled={loading || !gameSearch.trim()}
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
          name={
            details?.name ??
            selectedGame?.name ??
            (analysis?.game.appId === detailsAppId ? analysis.game.name : "")
          }
          details={details}
          loading={detailsLoading}
          error={detailsError}
          eyebrow="DEVELOPER INSIGHTS"
          note={
            showDeveloperResults
              ? undefined
              : "Click Analyze Game to collect this game's Steam reviews and find its recurring issues."
          }
        />
      )}

      {/* ANALYSIS LOADING */}
      {loading && (
        <section className="player-analysis-loading scroll-reveal" aria-live="polite">
          <div className="player-analysis-spinner" />
          <h2>Analyzing reviews...</h2>
          <p>
            Collecting and processing player feedback. A game analyzed for
            the first time takes about 15 seconds.
          </p>
        </section>
      )}

      {/* WHERE TO SEE THE RESULTS */}
      {showDeveloperResults && analysis && (
        <section ref={resultsRef} className="player-analysis scroll-reveal">
          <article className="player-analysis-card">
            <span className="player-eyebrow">ANALYSIS READY</span>
            <h3>{analysis.game.name} has been analyzed</h3>
            <p className="player-analysis-summary">
              Open Analytics for its charts, recurring issues and patch
              impact, or Reviews to read the player feedback behind them.
            </p>

            <div className="player-analysis-actions">
              <button
                type="button"
                className="player-analysis-primary"
                onClick={() => setCurrentPage("analytics")}
              >
                Open Analytics
              </button>

              <button
                type="button"
                className="player-analysis-secondary"
                onClick={() => setCurrentPage("reviews")}
              >
                Read Reviews
              </button>

              <button
                type="button"
                className="player-analysis-secondary"
                onClick={handleReanalyze}
                disabled={loading}
              >
                Re-analyze
              </button>
            </div>
          </article>
        </section>
      )}
    </main>
  );
}

export default Dashboard;
