import { useEffect, useRef, useState } from "react";
import { getGameDetails } from "../api";
import type { GameDetails } from "../api";
import { getSteamImageSources } from "../steamImages";
import "./PlayerHome.css";

/*
 * Shared by Player Home and the developer Dashboard: the scroll-in
 * animation, the Steam store details fetch and the Game overview card.
 * Colors come from the page's .player-home wrapper, so the card is green
 * for players and purple for developers.
 */

// ==================================================
// SCROLL REVEAL
// ==================================================

export function useScrollReveal() {
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
          } else {
            entry.target.classList.remove("is-visible");
          }
        });
      },
      {
        threshold: 0.05,
        rootMargin: "0px 0px -20px 0px",
      }
    );

    const observeRevealElements = (root: Element) => {
      if (root.matches(".scroll-reveal")) {
        revealObserver.observe(root);
      }

      root.querySelectorAll(".scroll-reveal").forEach((element) => {
        revealObserver.observe(element);
      });
    };

    observeRevealElements(container);

    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) {
            observeRevealElements(node);
          }
        });
      });
    });

    mutationObserver.observe(container, {
      childList: true,
      subtree: true,
    });

    return () => {
      revealObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  return containerRef;
}

// ==================================================
// STORE DETAILS
// ==================================================

export function useGameDetails(appId: string) {
  const [details, setDetails] = useState<GameDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  useEffect(() => {
    if (!appId) {
      setDetails(null);
      setDetailsLoading(false);
      setDetailsError("");
      return;
    }

    const controller = new AbortController();

    setDetails(null);
    setDetailsError("");
    setDetailsLoading(true);

    const timeoutId = window.setTimeout(() => {
      getGameDetails(appId, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setDetails(result);
          }
        })
        .catch((error: Error) => {
          console.error("Game details request failed:", error);

          if (!controller.signal.aborted) {
            setDetailsError(
              error.message || "Couldn't load store details for this game."
            );
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setDetailsLoading(false);
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [appId]);

  return { details, loading: detailsLoading, error: detailsError };
}

// ==================================================
// PRICE AND DATE FORMATTING
// ==================================================

function formatPrice(details: GameDetails): string {
  if (details.price === 0) return "Free to Play";
  if (details.price === null) return "Not available";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(details.price);
}

function formatReleaseDate(value: string | null): string {
  if (!value) return "Not listed";

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// ==================================================
// GAME COVER
// ==================================================

function GameCover({
  appId,
  name,
  headerImage,
}: {
  appId: string;
  name: string;
  headerImage?: string | null;
}) {
  const sources = getSteamImageSources(appId, headerImage);
  const [sourceIndex, setSourceIndex] = useState(0);

  useEffect(() => {
    setSourceIndex(0);
  }, [appId, headerImage]);

  if (sourceIndex >= sources.length) {
    return (
      <div
        className="player-game-icon"
        aria-label={`${name} image unavailable`}
      >
        <span>{(name || "G").charAt(0).toUpperCase()}</span>
      </div>
    );
  }

  return (
    <img
      className="player-game-cover"
      src={sources[sourceIndex]}
      alt={`${name} cover art`}
      loading="lazy"
      onError={() => setSourceIndex((index) => index + 1)}
    />
  );
}

// ==================================================
// GAME META
// ==================================================

function GameMeta({
  developer,
  releaseDate,
  price,
}: {
  developer: string;
  releaseDate: string;
  price: string;
}) {
  return (
    <div className="player-game-meta">
      <div className="player-meta-item">
        <span>Developer</span>
        <strong>{developer}</strong>
      </div>

      <div className="player-meta-item">
        <span>Release date</span>
        <strong>{releaseDate}</strong>
      </div>

      <div className="player-meta-item">
        <span>Price</span>
        <strong>{price}</strong>
      </div>
    </div>
  );
}

// ==================================================
// GAME OVERVIEW
// ==================================================

export function GameOverview({
  appId,
  name,
  details,
  loading,
  error,
  eyebrow,
  note,
}: {
  appId: string;
  name: string;
  details: GameDetails | null;
  loading: boolean;
  error: string;
  eyebrow: string;
  note?: string;
}) {
  const title = name || `App ${appId}`;

  return (
    <section className="player-overview scroll-reveal">
      <div className="player-section-heading">
        <div>
          <span className="player-eyebrow">{eyebrow}</span>
          <h2>Game overview</h2>
        </div>
      </div>

      <article className="player-game-card">
        <div className="player-game-heading">
          <GameCover
            key={`${appId}-${details?.headerImage ?? ""}`}
            appId={appId}
            name={title}
            headerImage={details?.headerImage}
          />

          <div>
            <h3>{title}</h3>

            <p>Steam App ID: {appId}</p>
          </div>
        </div>

        {loading && (
          <p className="player-game-description">
            Loading game details...
          </p>
        )}

        {!loading && error && (
          <p className="player-search-error" role="alert">
            {error}
          </p>
        )}

        {details && (
          <>
            {details.shortDescription && (
              <p className="player-game-description">
                {details.shortDescription}
              </p>
            )}

            <GameMeta
              developer={details.developer ?? "Not listed"}
              releaseDate={formatReleaseDate(details.releaseDate)}
              price={formatPrice(details)}
            />
          </>
        )}

        {!loading && !error && !details && (
          <p className="player-game-description">
            No store details were found for this App ID.
          </p>
        )}

        {note && <p className="player-data-disclaimer">{note}</p>}
      </article>
    </section>
  );
}
