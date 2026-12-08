import { useEffect, useState } from "react";
import { getGameTags } from "../api";
import "./GameTags.css";

export function TagChips({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;

  return (
    <div className="game-tag-list" aria-label="Game tags">
      {tags.map((tag) => (
        <span className="game-tag" key={tag}>{tag}</span>
      ))}
    </div>
  );
}

export default function GameTags({ appId }: { appId: string }) {
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setTags([]);
    setLoading(true);
    setError("");

    getGameTags(appId, controller.signal)
      .then((response) => setTags(response.tags))
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load game tags."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [appId]);

  return (
    <section className="game-tags-section" aria-label="Steam tags">
      <span className="game-tags-heading">STEAM TAGS</span>
      {loading ? (
        <p className="game-tags-message">Loading tags...</p>
      ) : error ? (
        <p className="game-tags-message" role="alert">{error}</p>
      ) : tags.length ? (
        <TagChips tags={tags} />
      ) : (
        <p className="game-tags-message">No Steam tags are available for this game.</p>
      )}
    </section>
  );
}
