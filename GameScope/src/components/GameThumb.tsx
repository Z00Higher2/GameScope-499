import { useState } from "react";
import { getSteamImageSources } from "../steamImages";

/*
 * A game's Steam header image, trying each fallback URL in turn and
 * ending on the game's first letter if none load.
 */
function GameThumb({
  appId,
  name,
  className,
}: {
  appId: string;
  name: string;
  className: string;
}) {
  const sources = getSteamImageSources(appId);
  const [sourceIndex, setSourceIndex] = useState(0);

  if (sourceIndex >= sources.length) {
    return (
      <span className={`${className} ${className}-empty`}>
        {name.charAt(0)}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={sources[sourceIndex]}
      alt=""
      onError={() => setSourceIndex((index) => index + 1)}
    />
  );
}

export default GameThumb;
