import { useEffect, useRef, useState } from "react";
import {
  getAvailableTags,
  getSteamStanding,
} from "../api";

import { getSteamImageSources } from "../steamImages";
import type { Mode } from "../type";
import "./ReviewHero.css";

/*
 * The big GAMESCOPE hero on Player Home and the developer Dashboard:
 * a game search with live results.
 * Green for players, purple for developers.
 */

export interface SearchGame {
  name: string;
  appId: string;
  image?: string | null;
  tags?: string[];
}

// ==================================================
// SEARCH RESULT
// Thumbnail, name and Steam's rating ("Very Positive", ...)
// ==================================================

function standingTone(score: number): string {
  if (score >= 6) return "positive";
  if (score === 5) return "mixed";
  if (score >= 1) return "negative";
  return "unknown";
}

function ResultThumb({ game }: { game: SearchGame }) {
  const sources = getSteamImageSources(game.appId, game.image);
  const [sourceIndex, setSourceIndex] = useState(0);

  useEffect(() => {
    setSourceIndex(0);
  }, [game.appId, game.image]);

  if (sourceIndex >= sources.length) {
    return (
      <span className="ph-result-thumb ph-result-thumb-fallback">
        {(game.name || "G").charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className="ph-result-thumb"
      src={sources[sourceIndex]}
      alt=""
      loading="lazy"
      onError={() => setSourceIndex((index) => index + 1)}
    />
  );
}

function ResultRow({
  game,
  active,
  onHover,
  onPick,
}: {
  game: SearchGame;
  active: boolean;
  onHover: () => void;
  onPick: () => void;
}) {
  const [standing, setStanding] = useState({
    text: "Checking Steam...",
    tone: "unknown",
  });

  useEffect(() => {
    const controller = new AbortController();

    getSteamStanding(game.appId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setStanding({
            text: result.summary ?? "No Steam reviews yet",
            tone: standingTone(result.score),
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStanding({ text: "Rating unavailable", tone: "unknown" });
        }
      });

    return () => controller.abort();
  }, [game.appId]);

  return (
    <button
      type="button"
      id={`ph-result-${game.appId}`}
      className={`ph-result ${active ? "active" : ""}`}
      role="option"
      aria-selected={active}
      onClick={onPick}
      onMouseEnter={onHover}
    >
      <span className="ph-result-main">
        <ResultThumb game={game} />
        <span className="ph-result-copy">
          <span className="ph-result-name">{game.name}</span>
          {game.tags && game.tags.length > 0 && (
            <span className="ph-result-tags">
              {game.tags.map((tag) => (
                <span className="ph-result-tag" key={tag}>{tag}</span>
              ))}
            </span>
          )}
        </span>
      </span>

      <span className="ph-result-details">
        <span className="ph-result-appid">App ID: {game.appId}</span>
        <strong
          className={`ph-result-standing standing-${
            active ? "cta" : standing.tone
          }`}
        >
          {active ? "FIGURE OUT WHY →" : standing.text}
        </strong>
      </span>
    </button>
  );
}

// ==================================================
// HERO
// ==================================================

interface ReviewHeroProps {
  mode: Mode;
  searchValue: string;
  onSearchChange: (value: string) => void;
  // Results to list; pass none once a game is picked
  results: SearchGame[];
  searching: boolean;
  onSelect: (game: SearchGame) => void;
  onSubmit: () => void;
  status: string;
  statusIsError?: boolean;
  buttonLabel: string;
  buttonDisabled?: boolean;
  links: { label: string; onClick: () => void }[];
  selectedTags: string[];
  onSelectedTagsChange: (tags: string[]) => void;
}

function HeroInfo({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  return (
    <span
      className="ph-info"
      tabIndex={0}
      role="img"
      aria-label={`${label}: ${text}`}
    >
      <span className="ph-info-icon" aria-hidden="true">i</span>
      <span className="ph-info-tooltip" role="tooltip">
        {text}
      </span>
    </span>
  );
}


function ReviewHero({
  mode,
  searchValue,
  onSearchChange,
  results,
  searching,
  onSelect,
  onSubmit,
  status,
  statusIsError = false,
  buttonLabel,
  buttonDisabled = false,
  links,
  selectedTags,
  onSelectedTagsChange,
}: ReviewHeroProps) {
  const [activeResult, setActiveResult] = useState(-1);
  const [dismissed, setDismissed] = useState(true);
  const searchFormRef = useRef<HTMLFormElement>(null);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [tagLoadError, setTagLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getAvailableTags(controller.signal)
      .then(({ tags }) => {
        setAvailableTags(tags);
        setTagLoadError("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setTagLoadError(
            error instanceof Error ? error.message : "Unable to load game tags."
          );
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    setActiveResult(-1);
  }, [results]);

  useEffect(() => {
    const dismissOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        searchFormRef.current &&
        !searchFormRef.current.contains(event.target)
      ) {
        setDismissed(true);
      }
    };

    document.addEventListener("pointerdown", dismissOnOutsideClick);
    return () => document.removeEventListener("pointerdown", dismissOnOutsideClick);
  }, []);

  const open = results.length > 0 && !dismissed;

  // ↑ / ↓ move the highlight, Enter picks it, Esc closes the list
  const handleKeys = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveResult((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveResult((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && activeResult >= 0) {
      event.preventDefault();
      onSelect(results[activeResult]);
    } else if (event.key === "Escape") {
      setDismissed(true);
    }
  };

  return (
    <section className={`ph-hero ${mode === "developer" ? "ph-hero-dev" : ""}`}>
      {/* Roughens the edges of the big title */}
      <svg className="ph-filters" aria-hidden="true">
        <filter id="ph-rough">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="2"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="4"
            result="rough"
          />
          <feTurbulence type="fractalNoise" baseFrequency="1.4" result="specks" />
          <feColorMatrix
            in="specks"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -24 0 0 0 18.5"
            result="speckMask"
          />
          <feComposite in="rough" in2="speckMask" operator="in" />
        </filter>
      </svg>

      <div className="ph-hero-inner">
        <div className="ph-hero-copy">
          <h1 className="ph-title">GAMESCOPE</h1>
          <p className="ph-subtitle">REVIEW TRACKER</p>
          <div className="ph-section-label">
            Game Search
            <HeroInfo
              label="Game Search"
              text="Search for a Steam game by its title or enter its Steam App ID directly."
            />
          </div>
          <form
            ref={searchFormRef}
            className="ph-search"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <div className="ph-search-field">
              <svg className="ph-search-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>

              <input
                value={searchValue}
                onChange={(event) => {
                  setDismissed(false);
                  onSearchChange(event.target.value);
                }}
                onFocus={() => setDismissed(false)}
                onKeyDown={handleKeys}
                placeholder="SEARCH A GAME..."
                aria-label="Search a Steam game or enter its App ID"
                aria-autocomplete="list"
                aria-controls="ph-search-results"
                aria-activedescendant={
                  open && activeResult >= 0
                    ? `ph-result-${results[activeResult]?.appId}`
                    : undefined
                }
                autoComplete="off"
              />

              {searching && (
                <span className="ph-spinner" role="status" aria-label="Searching Steam" />
              )}
            </div>

            <button
              type="submit"
              className="ph-search-button"
              disabled={buttonDisabled}
            >
              {buttonLabel}
            </button>

            {open && (
              <div
                id="ph-search-results"
                className="ph-results"
                role="listbox"
                aria-label="Matching Steam games"
                onMouseLeave={() => setActiveResult(-1)}
              >
                {results.map((game, index) => (
                  <ResultRow
                    key={game.appId}
                    game={game}
                    active={index === activeResult}
                    onHover={() => setActiveResult(index)}
                    onPick={() => onSelect(game)}
                  />
                ))}
              </div>
            )}
          </form>

          <div
            className="ph-tag-search"
            onFocusCapture={() => setDismissed(true)}
          >
            <label htmlFor="ph-tag-filter" className="ph-tag-label">
              Filter games by tag
              <HeroInfo
                label="Filter games by tag"
                text="Select one or more tags to narrow your game search. Selected tags appear below and can be removed individually or cleared together."
              />
            </label>
            <select
              id="ph-tag-filter"
              value=""
              disabled={availableTags.length === 0}
              onChange={(event) => {
                const tag = event.target.value;
                if (tag && !selectedTags.includes(tag)) {
                  onSelectedTagsChange([...selectedTags, tag]);
                }
              }}
            >
              <option value="">
                {availableTags.length ? "Add a tag..." : "Tags unavailable"}
              </option>
              {availableTags
                .filter((tag) => !selectedTags.includes(tag))
                .map((tag) => (
                  <option value={tag} key={tag}>{tag}</option>
                ))}
            </select>
            {selectedTags.length > 0 && (
              <div className="ph-selected-tags" aria-label="Selected tags">
                {selectedTags.map((tag) => (
                  <button
                    type="button"
                    className="ph-selected-tag"
                    key={tag}
                    onClick={() =>
                      onSelectedTagsChange(
                        selectedTags.filter((selected) => selected !== tag)
                      )
                    }
                    aria-label={`Remove ${tag} tag filter`}
                  >
                    {tag}<span aria-hidden="true"> ×</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="ph-clear-tags"
                  onClick={() => onSelectedTagsChange([])}
                >
                  Clear tags
                </button>
              </div>
            )}
            {tagLoadError && (
              <span className="ph-tag-error" role="status">{tagLoadError}</span>
            )}
          </div>

          <p className="ph-status" aria-live="polite">
            {statusIsError ? (
              <span className="ph-status-error" role="alert">
                {status}
              </span>
            ) : (
              status
            )}
          </p>

          {links.length > 0 && (
            <div className="ph-links">
              {links.map((link) => (
                <button type="button" key={link.label} onClick={link.onClick}>
                  {link.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default ReviewHero;
