
import { useEffect, useMemo, useRef, useState } from "react";
import Navbar from "./Navbar";
import { getReviewCards } from "../api";
import type { GameAnalysis, ReviewCard } from "../api";
import type { Page, Mode } from "../type";
import { loadPreferences } from "../preferences";
import GameThumb from "./GameThumb";
import "./Reviews.css";

interface ReviewsProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  onLogoClick: () => void;
  analyzed: boolean;
  analyzedAppId: string;
  analysis: GameAnalysis | null;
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

type Review = ReviewCard;

// Reviews added to the feed each time you reach the bottom
const FEED_PAGE = 20;

// Long reviews show this many characters before "Read more"
const FULL_PREVIEW = 700;

const SORT_OPTIONS: [string, string][] = [
  ["quality", "Top quality"],
  ["helpful", "Most helpful"],
  ["playtime", "Most playtime"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
];

function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString() : "0";
}

function formatPostedDate(createdAt: string | null): string {
  if (!createdAt) return "Date unavailable";

  const date = new Date(createdAt);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatRelativeTime(createdAt: string | null): string {
  if (!createdAt) return "";

  const date = new Date(createdAt);

  if (Number.isNaN(date.getTime())) return "";

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 0) return "In the future";
  if (seconds < 60) return "Just now";

  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  }

  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  }

  if (seconds < 2592000) {
    const days = Math.floor(seconds / 86400);
    return `${days} ${days === 1 ? "day" : "days"} ago`;
  }

  if (seconds < 31536000) {
    const months = Math.floor(seconds / 2592000);
    return `${months} ${months === 1 ? "month" : "months"} ago`;
  }

  const years = Math.floor(seconds / 31536000);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

/*
 * The review's most useful sentence: the first one that mentions a
 * detected topic, otherwise its opening sentence. Returns the words to
 * highlight too ("Bugs" matches "bug", "bugs", "buggy").
 */
function keyLine(text: string, signals: string[]): { line: string; terms: string[] } {
  const terms = signals
    .map((signal) => signal.toLowerCase().replace(/s$/, ""))
    .filter((term) => term.length >= 2);
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const mentionsTopic = (sentence: string) =>
    terms.some((term) => new RegExp(`\\b${term}`, "i").test(sentence));

  const picked =
    sentences.find(mentionsTopic) ?? sentences[0] ?? text.trim();
  const line = picked.length > 240 ? `${picked.slice(0, 237).trimEnd()}...` : picked;

  return { line, terms };
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>;

  const pattern = new RegExp(`(\\b(?:${terms.join("|")})\\w*)`, "gi");

  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 === 1 ? <mark key={index}>{part}</mark> : part
      )}
    </>
  );
}

function ThumbIcon({ up }: { up: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={up ? "" : "rv-thumb-down"}
    >
      <path d="M7 11v9H4v-9h3Zm2 9h8.2a2 2 0 0 0 2-1.6l1.3-6.4A2 2 0 0 0 18.5 9.6H14l.8-3.9A1.6 1.6 0 0 0 13.2 4L9 11v9Z" />
    </svg>
  );
}

function InfoTip({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  return (
    <span
      className="rv-info"
      tabIndex={0}
      role="img"
      aria-label={`${label}: ${text}`}
    >
      <span className="rv-info-icon" aria-hidden="true">i</span>
      <span className="rv-info-tooltip" role="tooltip">
        {text}
      </span>
    </span>
  );
}

function Reviews({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  onLogoClick,
  analyzed,
  analyzedAppId,
  analysis,
  mode,
  setMode,
  isLoggedIn = false,
  steamConnected = false,
  accountEmail = "",
  onLogout,
  isAdmin = false,
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: ReviewsProps) {
  const [preferences] = useState(loadPreferences);
  const [sentimentFilter, setSentimentFilter] = useState<string>(
    preferences.defaultSentiment
  );
  const [qualityFilter, setQualityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<string>(preferences.defaultSort);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSignal, setActiveSignal] = useState<string | null>(null);

  const [reviewCards, setReviewCards] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(analyzed);
  const [loadError, setLoadError] = useState("");

  const [shownCount, setShownCount] = useState(FEED_PAGE);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [sortOpen, setSortOpen] = useState(false);
  const [fullyOpen, setFullyOpen] = useState<Set<number>>(new Set());
  const feedEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!analyzed || !analyzedAppId) {
      setReviewCards([]);
      setLoadError("");
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();

    setIsLoading(true);
    setLoadError("");
    setReviewCards([]);

    getReviewCards(analyzedAppId, controller.signal)
      .then(setReviewCards)
      .catch((loadFailure: Error) => {
        if (loadFailure.name !== "AbortError") {
          setReviewCards([]);
          setLoadError(loadFailure.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [analyzed, analyzedAppId, analysis]);

  const gameName =
    analysis?.game.name ||
    (analyzedAppId ? `Steam Game ${analyzedAppId}` : "No game selected");

  const playerSignals = analysis?.playerSignals ?? [];

  const visibleReviews = useMemo(
    () =>
      reviewCards.filter(
        (review) =>
          !(preferences.hideLowQuality && review.quality === "low") &&
          review.text.trim().split(/\s+/).length >=
            preferences.minimumReviewLength &&
          review.playtimeAtReview >= preferences.minimumPlaytime
      ),
    [reviewCards, preferences]
  );

  const hiddenBySettings = reviewCards.length - visibleReviews.length;

  const filteredReviews = useMemo(() => {
    let reviews = [...visibleReviews];

    if (sentimentFilter !== "all") {
      reviews = reviews.filter(
        (review) => review.sentiment === sentimentFilter
      );
    }

    if (qualityFilter !== "all") {
      reviews = reviews.filter(
        (review) => review.quality === qualityFilter
      );
    }

    if (activeSignal) {
      reviews = reviews.filter((review) =>
        review.signals.some(
          (signal) =>
            signal.toLowerCase() === activeSignal.toLowerCase()
        )
      );
    }

    const query = searchQuery.trim().toLowerCase();

    if (query) {
      reviews = reviews.filter((review) => {
        const searchableText = [
          review.text,
          ...review.tags,
          ...review.signals,
          review.developerSignal,
          review.sentiment,
          review.quality,
        ]
          .join(" ")
          .toLowerCase();

        return searchableText.includes(query);
      });
    }

    const getTimestamp = (review: Review): number => {
      if (!review.createdAt) return Number.NaN;
      return Date.parse(review.createdAt);
    };

    const compareDates = (
      a: Review,
      b: Review,
      direction: "newest" | "oldest"
    ): number => {
      const dateA = getTimestamp(a);
      const dateB = getTimestamp(b);
      const validA = Number.isFinite(dateA);
      const validB = Number.isFinite(dateB);

      if (!validA && !validB) return 0;
      if (!validA) return 1;
      if (!validB) return -1;

      return direction === "newest"
        ? dateB - dateA
        : dateA - dateB;
    };

    switch (sortBy) {
      case "quality":
        reviews.sort((a, b) => b.qualityScore - a.qualityScore);
        break;

      case "helpful":
        reviews.sort((a, b) => b.helpfulVotes - a.helpfulVotes);
        break;

      case "playtime":
        reviews.sort((a, b) => b.playtime - a.playtime);
        break;

      case "newest":
        reviews.sort((a, b) => compareDates(a, b, "newest"));
        break;

      case "oldest":
        reviews.sort((a, b) => compareDates(a, b, "oldest"));
        break;
    }

    return reviews;
  }, [
    visibleReviews,
    sentimentFilter,
    qualityFilter,
    sortBy,
    searchQuery,
    activeSignal,
  ]);

  // Start the feed from the top whenever the filters change
  useEffect(() => {
    setShownCount(FEED_PAGE);
  }, [filteredReviews]);

  // Load the next batch as the bottom of the feed comes into view
  useEffect(() => {
    const end = feedEndRef.current;
    if (!end || shownCount >= filteredReviews.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShownCount((count) => count + FEED_PAGE);
        }
      },
      { rootMargin: "600px 0px" }
    );

    observer.observe(end);
    return () => observer.disconnect();
  }, [shownCount, filteredReviews.length]);

  const toggleExpanded = (id: number) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleFullyOpen = (id: number) => {
    setFullyOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSignalClick = (signal: string) => {
    setActiveSignal((current) =>
      current === signal ? null : signal
    );
  };

  const resetFilters = () => {
    setSentimentFilter("all");
    setQualityFilter("all");
    setSortBy(preferences.defaultSort);
    setSearchQuery("");
    setActiveSignal(null);
  };

  const filtersActive =
    sentimentFilter !== "all" ||
    qualityFilter !== "all" ||
    searchQuery.trim() !== "" ||
    activeSignal !== null;

  const summary = analysis?.summary;

  const totalReviews = summary?.totalReviews ?? reviewCards.length;
  const positiveReviews = summary?.positiveReviews ?? 0;
  const negativeReviews = summary?.negativeReviews ?? 0;
  const positivePercentage = summary?.positivePercentage ?? 0;
  const negativePercentage = summary?.negativePercentage ?? 0;
  const qualityScore = summary?.reviewQuality ?? 0;
  const highQualityPercentage = summary?.highQualityPercentage ?? 0;
  const detailedPercentage = summary?.detailedPercentage ?? 0;
  const reliablePercentage = summary?.reliablePercentage ?? 0;

  const clampScore = (score: number) =>
    Math.max(0, Math.min(score, 100));

  const pageClass = `reviews-page ${
    mode === "developer" ? "rv-dev" : "rv-player"
  } ${darkMode ? "dark-mode" : ""}`;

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

  if (isLoading) {
    return (
      <main className={pageClass}>
        {navbar}

        <section className="rv-state" aria-live="polite">
          <span className="rv-spinner" aria-hidden="true" />
          <h1>Loading reviews...</h1>
          <p>
            {gameName} · App ID {analyzedAppId}
          </p>
        </section>
      </main>
    );
  }

  const shownReviews = filteredReviews.slice(0, shownCount);

  return (
    <main className={pageClass}>
      {navbar}

      {!analyzed ? (
        <section className="rv-state">
          <h1>No game analyzed</h1>
          <p>
            Analyze a Steam game from the Dashboard to see what players are
            saying about it.
          </p>
          <button
            type="button"
            onClick={() => setCurrentPage(mode === "developer" ? "dashboard" : "player")}
          >
            {mode === "developer" ? "Go to Dashboard" : "Go to Player Home"}
          </button>
        </section>
      ) : loadError ? (
        <section className="rv-state">
          <h1>Couldn't load reviews</h1>
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => setCurrentPage(mode === "developer" ? "dashboard" : "player")}
          >
            Go back
          </button>
        </section>
      ) : (
        <div className="rv-container">
          {/* HEADER */}
          <section className="rv-header">
            <div>
              <p className="rv-eyebrow">PLAYER FEEDBACK</p>
              <h1>Reviews</h1>
              <p className="rv-subtitle">
                The player feedback behind the analysis, ranked by quality,
                detail and engagement.
              </p>
            </div>

            <div className="rv-game-card">
              <GameThumb className="rv-game-thumb" appId={analyzedAppId} name={gameName} />
              <div className="rv-game-info">
                <span className="rv-live">
                  <span className="rv-live-dot" />
                  LIVE ANALYSIS
                </span>
                <strong>{gameName}</strong>
                <small>Steam App ID {analyzedAppId}</small>
              </div>
            </div>
          </section>

          {/* REVIEW INTELLIGENCE */}
          <section className="rv-card rv-intel">
            <div className="rv-card-header">
              <div>
                <span className="rv-label">REVIEW INTELLIGENCE</span>
                <h2>Feedback Overview</h2>
              </div>
              <span className="rv-pill">ANALYSIS COMPLETE</span>
            </div>

            <div className="rv-stats">
              <div className="rv-stat">
                <span>Total reviews</span>
                <strong>{formatNumber(totalReviews)}</strong>
                <small>Reviews analyzed</small>
              </div>

              <div className="rv-stat">
                <span>Positive</span>
                <strong>{formatNumber(positiveReviews)}</strong>
                <small>{positivePercentage}% of reviews</small>
                <div className="rv-bar">
                  <div style={{ width: `${clampScore(positivePercentage)}%` }} />
                </div>
              </div>

              <div className="rv-stat">
                <span>Negative</span>
                <strong>{formatNumber(negativeReviews)}</strong>
                <small>{negativePercentage}% of reviews</small>
                <div className="rv-bar rv-bar-muted">
                  <div style={{ width: `${clampScore(negativePercentage)}%` }} />
                </div>
              </div>

              <div className="rv-stat">
              <span className="rv-stat-label">
                Quality score
                <InfoTip
                  label="Overall Quality"
                  text="The average of individual review quality scores on a scale of 0–100."
                />
              </span>                <strong>{qualityScore}</strong>
                <small>Overall signal</small>
                <div
                  className="rv-bar"
                  role="progressbar"
                  aria-label="Overall review quality"
                  aria-valuenow={clampScore(qualityScore)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div style={{ width: `${clampScore(qualityScore)}%` }} />
                </div>
              </div>
            </div>

            <div className="rv-stats rv-stats-secondary">
              {[
                {
                  label: "Recommendation rate",
                  value: positivePercentage,
                  note: "Recommended by players",
                  info: "The percentage of analyzed Steam reviews that recommend the game, based on Steam's voted_up value. This measures recommendation share, not sentiment analysis of the written review text.",
                },
                {
                  label: "High quality",
                  value: highQualityPercentage,
                  note: "Quality score of 65 or higher",
                  info: "The percentage of reviews with a GameScope quality score of 65 or higher. The score is a heuristic based on helpful votes, playtime when the review was written, review length, and detected topics. It does not guarantee accuracy or usefulness.",
                },
                {
                  label: "Detailed feedback",
                  value: detailedPercentage,
                  note: "Long or topic-rich reviews",
                  info: "The percentage of reviews containing at least 60 words or three detected topics.",
                },
                {
                  label: "Qualified reviews",
                  value: reliablePercentage,
                  note: "Quality score of 40 or higher",
                  info: "The percentage of reviews scoring 40 or higher. This represents moderate-or-better quality, not verification that the review is true or accurate.",
                },
              ].map((metric) => (
                <div className="rv-stat" key={metric.label}>
                  <span className="rv-stat-label">
                    {metric.label}
                    <InfoTip label={metric.label} text={metric.info} />
                  </span>
                  <strong>{metric.value}%</strong>
                  <small>{metric.note}</small>
                </div>
              ))}
            </div>
          </section>

          {/* PLAYER FEEDBACK FEED */}
          <section className="rv-card rv-feed" aria-label="Player feedback">
            <div className="rv-card-header">
              <div>
                <span className="rv-label">PLAYER FEEDBACK</span>
                <h2>What players are talking about</h2>
              </div>
              <span className="rv-count" aria-live="polite">
                {formatNumber(filteredReviews.length)}{" "}
                {filteredReviews.length === 1 ? "review" : "reviews"}
                {hiddenBySettings > 0 &&
                  ` · ${hiddenBySettings} hidden by Settings`}
              </span>
            </div>

            {/* Topics, like YouTube's chip bar */}
            <div className="rv-chips" role="group" aria-label="Filter by topic">
              <button
                type="button"
                className={activeSignal === null ? "active" : ""}
                aria-pressed={activeSignal === null}
                onClick={() => setActiveSignal(null)}
              >
                All
              </button>
              {playerSignals.map((signal) => (
                <button
                  key={signal.name}
                  type="button"
                  className={activeSignal === signal.name ? "active" : ""}
                  aria-pressed={activeSignal === signal.name}
                  onClick={() => handleSignalClick(signal.name)}
                >
                  {signal.name}
                  <span>{formatNumber(signal.count)}</span>
                </button>
              ))}
            </div>

            <div className="rv-toolbar">
              <input
                type="search"
                className="rv-search"
                placeholder="Search reviews..."
                aria-label="Search reviews"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />

              <select
                aria-label="Sentiment"
                value={sentimentFilter}
                onChange={(event) => setSentimentFilter(event.target.value)}
              >
                <option value="all">All sentiment</option>
                <option value="positive">Recommended</option>
                <option value="negative">Not recommended</option>
              </select>

              <select
                aria-label="Quality"
                value={qualityFilter}
                onChange={(event) => setQualityFilter(event.target.value)}
              >
                <option value="all">All quality</option>
                <option value="high">High quality</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low quality</option>
              </select>

              {filtersActive && (
                <button
                  type="button"
                  className="rv-reset"
                  onClick={resetFilters}
                >
                  Reset
                </button>
              )}
            </div>

            {filteredReviews.length === 0 ? (
              <div className="rv-empty-feed">
                <strong>No reviews match these filters</strong>
                <p>Try another topic or clear your search.</p>
                {filtersActive && (
                  <button type="button" onClick={resetFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="fd-head">
                  <h3>
                    {formatNumber(filteredReviews.length)}{" "}
                    {filteredReviews.length === 1 ? "review" : "reviews"}
                  </h3>

                  <div
                    className="fd-sort"
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                        setSortOpen(false);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="fd-sort-button"
                      aria-haspopup="menu"
                      aria-expanded={sortOpen}
                      onClick={() => setSortOpen((current) => !current)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M21 6H3V5h18v1zm-6 5H3v1h12v-1zm-6 6H3v1h6v-1z" />
                      </svg>
                      {SORT_OPTIONS.find(([value]) => value === sortBy)?.[1] ??
                        "Sort by"}
                    </button>

                    {sortOpen && (
                      <div className="fd-sort-menu" role="menu">
                        {SORT_OPTIONS.map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={sortBy === value}
                            className={sortBy === value ? "active" : ""}
                            onClick={() => {
                              setSortBy(value);
                              setSortOpen(false);
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <ol className="fd-list">
                  {shownReviews.map((review) => {
                    const recommended = review.sentiment === "positive";
                    const open = expanded.has(review.id);
                    const { line, terms } = keyLine(review.text, review.signals);
                    const hasMore = review.text.trim().length > line.length + 20;
                    const priority =
                      review.priority === "HIGH PRIORITY"
                        ? "high"
                        : review.priority === "MEDIUM PRIORITY"
                          ? "medium"
                          : null;

                    return (
                      <li
                        className={`fd-entry ${recommended ? "up" : "down"}`}
                        key={review.id}
                      >
                        <div className="fd-top">
                          <span className={`fd-verdict ${recommended ? "up" : "down"}`}>
                            <ThumbIcon up={recommended} />
                            {recommended ? "Recommended" : "Not recommended"}
                          </span>
                          <span className="fd-meta">
                            <strong>{formatNumber(review.playtime)} hrs</strong> on record
                            {" · "}
                            {formatNumber(review.playtimeAtReview)} at review
                          </span>
                          <span
                            className="fd-time"
                            title={formatPostedDate(review.createdAt)}
                          >
                            {formatRelativeTime(review.createdAt) ||
                              formatPostedDate(review.createdAt)}
                          </span>
                        </div>

                        {/* The sentence that talks about the detected topics */}
                        <p className="fd-key">
                          <Highlighted text={line} terms={terms} />
                        </p>

                        {hasMore && open && (
                          <div className="fd-full">
                            <p>
                              <Highlighted
                                text={
                                  review.text.length > FULL_PREVIEW &&
                                  !fullyOpen.has(review.id)
                                    ? `${review.text.slice(0, FULL_PREVIEW).trimEnd()}...`
                                    : review.text
                                }
                                terms={terms}
                              />
                            </p>

                            {review.text.length > FULL_PREVIEW && (
                              <button
                                type="button"
                                className="fd-more"
                                onClick={() => toggleFullyOpen(review.id)}
                              >
                                {fullyOpen.has(review.id) ? "Show less" : "Read more"}
                              </button>
                            )}
                          </div>
                        )}

                        {hasMore && (
                          <button
                            type="button"
                            className="fd-more"
                            onClick={() => toggleExpanded(review.id)}
                          >
                            {open ? "Hide full review" : "Read full review"}
                          </button>
                        )}

                        <div className="fd-signals">
                          <span className="fd-helpful">
                            {review.helpfulVotes > 0
                              ? `${formatNumber(review.helpfulVotes)} found this helpful`
                              : "No helpful votes yet"}
                          </span>

                          <span
                            className="fd-quality"
                            title={`Review quality ${clampScore(review.qualityScore)}/100`}
                          >
                            <span className="fd-meter">
                              <span style={{ width: `${clampScore(review.qualityScore)}%` }} />
                            </span>
                            Quality {clampScore(review.qualityScore)}
                          </span>

                          {review.signals.map((signal) => (
                            <button
                              key={signal}
                              type="button"
                              className={`fd-tag ${activeSignal === signal ? "active" : ""}`}
                              aria-pressed={activeSignal === signal}
                              onClick={() => handleSignalClick(signal)}
                            >
                              {signal}
                            </button>
                          ))}

                          {mode === "developer" && priority && (
                            <span className={`fd-priority ${priority}`}>
                              {priority === "high" ? "High priority" : "Medium priority"}
                            </span>
                          )}
                        </div>

                        {mode === "developer" && priority && review.developerSignal && (
                          <p className="fd-devnote">{review.developerSignal}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </>
            )}

            {shownCount < filteredReviews.length ? (
              <div ref={feedEndRef} className="rv-feed-end">
                <span className="rv-spinner" aria-hidden="true" />
                Loading more reviews...
              </div>
            ) : (
              filteredReviews.length > 0 && (
                <div className="rv-feed-end">
                  You've reached the end · Steam player reviews
                </div>
              )
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default Reviews;
