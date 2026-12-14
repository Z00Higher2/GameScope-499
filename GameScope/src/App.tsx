
import { useEffect, useState } from "react";

import Dashboard from "./components/Dashboard";
import Analytics from "./components/Analytics";
import Reviews from "./components/Reviews";
import Intro from "./components/Intro";
import Settings from "./components/Settings";
import MyLibrary from "./components/MyLibrary";
import MyGames from "./components/MyGames";
import PlayerHome from "./components/PlayerHome";
import Login from "./components/Login";
import CompareGames from "./components/CompareGames";
import SignUp from "./components/SignUp";
import ForgotPassword from "./components/ForgotPassword";
import ResetPassword from "./components/ResetPassword";
import Profile from "./components/Profile";
import OrganizationManagement from "./components/OrganizationManagement";

import {
  analyzeGame,
  getAnalysis,
  getCurrentUser,
  getOrganizationMembership,
  STEAM_LOGIN_MODE_KEY,
  getSteamAccount,
  logout,
  startSteamLink,
} from "./api";

import type {
  GameAnalysis,
  AccountRole,
} from "./api";

import { applyMotionPreference, loadPreferences } from "./preferences";

import "./App.css";

import type { Page, Mode, AccentColor } from "./type";

export type { Page, Mode, AccentColor } from "./type";

const SETTINGS_KEY = "gamescope-settings";
const AUTH_KEY = "gamescope-demo-account";

// The site accent follows the mode: green for players, purple for
// developers (the same colours as the nav, Reviews and Analytics)
const DEVELOPER_GAME_KEY = "gamescope-developer-game";
const PLAYER_GAME_KEY = "gamescope-player-game";

const MODE_ACCENTS = {
  player: {
    accent: "#1d9e75",
    strong: "#5dcaa5",
    hover: "#0f6e56",
    soft: "rgba(93, 202, 165, 0.14)",
    glow: "rgba(93, 202, 165, 0.3)",
    rgb: "29, 158, 117",
  },
  developer: {
    accent: "#7f77dd",
    strong: "#afa9ec",
    hover: "#534ab7",
    soft: "rgba(175, 169, 236, 0.18)",
    glow: "rgba(175, 169, 236, 0.3)",
    rgb: "127, 119, 221",
  },
};

interface DemoAccount {
  email: string;
  username: string;
  userId: number;
  roles: AccountRole[];
}

interface RecentActivity {
  appId: string;
  gameName: string;
  analyzedAt: string;
  mode: Extract<Mode, "player" | "developer">;
  positivePercentage: number;
  negativePercentage: number;
  totalReviews: number;
}

function getSavedActivityHistory(
  email: string
): RecentActivity[] {
  try {
    const key =
      `gamescope-analysis-history-${email.toLowerCase()}`;

    const saved = localStorage.getItem(key);

    if (!saved) return [];

    const history = JSON.parse(saved);

    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

const STEAM_LOGIN_ERRORS: Record<string, string> = {
  not_linked:
    "No GameScope account is linked to this Steam account. Sign in with your email, then link Steam from your profile.",
  expired:
    "That Steam sign-in took too long or was already used. Please try again.",
  unavailable:
    "Steam couldn't be reached right now. Please try again in a moment.",
  failed: "Steam sign-in was cancelled or couldn't be verified.",
};

function App() {
  const [resetToken, setResetToken] = useState(
    () =>
      new URLSearchParams(window.location.search).get("token") ??
      ""
  );

  const steamWasLinked =
    new URLSearchParams(window.location.search).get("steam") ===
    "linked";

  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("gamescope-dark-mode") === "true"
  );

  useEffect(() => {
    localStorage.setItem(
      "gamescope-dark-mode",
      String(darkMode)
    );
  }, [darkMode]);

  useEffect(() => {
    applyMotionPreference(loadPreferences().animations);
  }, []);

  // ------------------------------------------
  // AUTHENTICATION / SERVER SESSION
  // ------------------------------------------

  const [account, setAccount] =
    useState<DemoAccount | null>(null);

  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    getCurrentUser()
      .then(({ user }) => {
        if (cancelled) return;

        const restoredAccount: DemoAccount = {
          email: user.email,
          username: user.username,
          userId: user.user_id,
          roles: user.roles,
        };

        localStorage.setItem(
          AUTH_KEY,
          JSON.stringify(restoredAccount)
        );

        setAccount(restoredAccount);
      })
      .catch(() => {
        if (cancelled) return;

        localStorage.removeItem(AUTH_KEY);
        setAccount(null);
      })
      .finally(() => {
        if (!cancelled) {
          setAuthLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // ------------------------------------------
  // STEAM CALLBACK RETURN
  // ------------------------------------------

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("steam") !== "linked") return;
    if (authLoading || !account) return;

    sessionStorage.setItem(
      "gamescope-steam-link-return",
      "true"
    );

    setShowIntro(false);
    setCurrentPage("profile");

    window.history.replaceState({}, "", "/");
  }, [account, authLoading]);

  // ------------------------------------------
  // STEAM SIGN-IN RETURN
  // ------------------------------------------

  const [steamLoginError, setSteamLoginError] = useState("");

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get(
      "steam_login"
    );

    if (!result || authLoading) return;

    window.history.replaceState({}, "", "/");

    const pickedMode = sessionStorage.getItem(STEAM_LOGIN_MODE_KEY);
    sessionStorage.removeItem(STEAM_LOGIN_MODE_KEY);

    if (result === "success" && account) {
      const permittedMode: Mode =
        pickedMode === "developer" && account.roles.includes("developer")
          ? "developer"
          : "player";

      setMode(permittedMode);
      setShowIntro(false);
      sessionStorage.setItem("gamescope-show-intro", "false");
      setCurrentPage(permittedMode === "player" ? "player" : "dashboard");
      return;
    }

    setSteamLoginError(
      STEAM_LOGIN_ERRORS[result] ?? STEAM_LOGIN_ERRORS.failed
    );
    setShowIntro(false);
    setCurrentPage("login");
  }, [account, authLoading]);

  // ------------------------------------------
  // ACCOUNT ROLES
  // ------------------------------------------

  const isLoggedIn = account !== null;

  const isPlayer =
    account?.roles.includes("player") ?? false;

  const isDeveloper =
    account?.roles.includes("developer") ?? false;

  const isAdmin =
    account?.roles.includes("admin") ?? false;

  const [hasOrganizationAdminAccess, setHasOrganizationAdminAccess] =
    useState(false);

  const [organizationAdminAccessError, setOrganizationAdminAccessError] =
    useState("");

  const [organizationMembershipsLoading, setOrganizationMembershipsLoading] =
    useState(true);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      return;
    }

    if (!account) {
      setHasOrganizationAdminAccess(false);
      setOrganizationAdminAccessError("");
      setOrganizationMembershipsLoading(false);

      return () => {
        cancelled = true;
      };
    }

    setOrganizationMembershipsLoading(true);
    setOrganizationAdminAccessError("");

    getOrganizationMembership()
      .then(({ memberships }) => {
        if (cancelled) return;

        setHasOrganizationAdminAccess(
          memberships.some(
            (membership) =>
              membership.membership_role === "admin" &&
              membership.affiliation_status === "verified"
          )
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        setHasOrganizationAdminAccess(false);

        setOrganizationAdminAccessError(
          error instanceof Error
            ? error.message
            : "Unable to check organization administrator access."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setOrganizationMembershipsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [account?.userId, authLoading]);

  // Guests can browse either side; logged-in accounts
  // can only access features allowed by their roles.
  const canUsePlayer = !isLoggedIn || isPlayer;
  const canUseDeveloper = !isLoggedIn || isDeveloper;

  // ------------------------------------------
  // STEAM CALLBACK NAVIGATION
  // ------------------------------------------

  useEffect(() => {
    if (!steamWasLinked || authLoading) {
      return;
    }

    if (isLoggedIn && isPlayer) {
      setShowIntro(false);

      sessionStorage.setItem(
        "gamescope-show-intro",
        "false"
      );

      setCurrentPage("profile");
    } else {
      console.error(
        "Steam linking returned without an authenticated GameScope player session."
      );

      setCurrentPage("login");
    }
  }, [
    steamWasLinked,
    authLoading,
    isLoggedIn,
    isPlayer,
  ]);

  // ------------------------------------------
  // STEAM CONNECTION STATE
  // ------------------------------------------

  const [steamConnected, setSteamConnected] =
    useState(false);

  useEffect(() => {
    if (!account?.email || !isPlayer) {
      setSteamConnected(false);
      return;
    }

    let cancelled = false;

    const loadSteamConnection = async () => {
      try {
        const response = await getSteamAccount();

        if (!cancelled) {
          setSteamConnected(
            response.linked && response.steam_account !== null
          );
        }
      } catch (error) {
        console.error(
          "Unable to retrieve Steam connection:",
          error
        );

        if (!cancelled) {
          setSteamConnected(false);
        }
      }
    };

    void loadSteamConnection();

    return () => {
      cancelled = true;
    };
  }, [account?.email, isPlayer]);

  const handleSteamConnect = () => {
    if (!account?.email || !isPlayer) return;

    startSteamLink();
  };

  const handleSteamDisconnect = () => {
    setSteamConnected(false);
  };

  // ------------------------------------------
  // ACTIVITY HISTORY
  // ------------------------------------------

  const [activityHistory, setActivityHistory] =
    useState<RecentActivity[]>([]);

  useEffect(() => {
    if (!account?.email) {
      setActivityHistory([]);
      return;
    }

    setActivityHistory(
      getSavedActivityHistory(account.email)
    );
  }, [account?.email]);

  const clearRecentActivity = () => {
    if (!account?.email) return;

    const storageKey =
      `gamescope-analysis-history-${account.email.toLowerCase()}`;

    localStorage.removeItem(storageKey);
    setActivityHistory([]);
  };

  const recordAnalysis = (
    result: GameAnalysis,
    mode: Extract<Mode, "player" | "developer">
  ) => {
    if (!account?.email) return;

    const storageKey =
      `gamescope-analysis-history-${account.email.toLowerCase()}`;

    const newActivity: RecentActivity = {
      appId: result.game.appId,
      gameName: result.game.name,
      analyzedAt:
        result.analyzedAt ?? new Date().toISOString(),
      mode,
      positivePercentage:
        result.summary.positivePercentage,
      negativePercentage:
        result.summary.negativePercentage,
      totalReviews: result.summary.totalReviews,
    };

    setActivityHistory((previousHistory) => {
      const updatedHistory = [
        newActivity,
        ...previousHistory,
      ].slice(0, 50);

      localStorage.setItem(
        storageKey,
        JSON.stringify(updatedHistory)
      );

      return updatedHistory;
    });
  };

  // ------------------------------------------
  // MODE
  // ------------------------------------------

  const [mode, setMode] = useState<Mode>(
    () =>
      localStorage.getItem("gamescope-mode") === "player"
        ? "player"
        : "developer"
  );

  useEffect(() => {
    localStorage.setItem("gamescope-mode", mode);
  }, [mode]);

  // ------------------------------------------
  // INTRO
  // ------------------------------------------

  const [showIntro, setShowIntro] = useState(
    () =>
      sessionStorage.getItem("gamescope-show-intro") !==
      "false"
  );

  // ------------------------------------------
  // CURRENT PAGE
  // ------------------------------------------

    // ------------------------------------------
  // CURRENT PAGE
  // ------------------------------------------

  const [currentPage, setCurrentPage] = useState<Page>(
    () => {
      if (
        window.location.pathname === "/reset-password"
      ) {
        return "reset-password";
      }

      const validPages: Page[] = [
        "player",
        "dashboard",
        "organization-management",
        "library",
        "compare",
        "login",
        "signup",
        "forgot-password",
        "reset-password",
        "my-games",
        "reviews",
        "analytics",
        "issues",
        "profile",
        "settings",
      ];

      const savedPage = sessionStorage.getItem(
        "gamescope-current-page"
      );

      if (
        savedPage &&
        validPages.includes(savedPage as Page)
      ) {
        return savedPage as Page;
      }

      const savedMode =
        localStorage.getItem("gamescope-mode");

      return savedMode === "player"
        ? "player"
        : "dashboard";
    }
  );

  useEffect(() => {
    if (currentPage === "reset-password") return;

    sessionStorage.setItem(
      "gamescope-current-page",
      currentPage
    );
  }, [currentPage]);

  const [loginFromIntro, setLoginFromIntro] =
    useState(false);

  // Role picked on the Sign In card, so Sign Up and Forgot Password keep its color.
  const [signInMode, setSignInMode] =
    useState<Mode>("player");

  // A Steam sign-in error only shows on the visit it came back on.
  useEffect(() => {
    if (currentPage !== "login") setSteamLoginError("");
  }, [currentPage]);

  // Account-only pages send guests to Login instead of a blank page.
  useEffect(() => {
    if (
      !authLoading &&
      !isLoggedIn &&
      ["profile", "library", "my-games"].includes(currentPage)
    ) {
      setCurrentPage("login");
    }
  }, [authLoading, isLoggedIn, currentPage]);

  // ------------------------------------------
  // ORGANIZATION MANAGEMENT ACCESS
  // ------------------------------------------

  useEffect(() => {
    if (
      !authLoading &&
      !organizationMembershipsLoading &&
      currentPage === "organization-management" &&
      (!isLoggedIn ||
        (!isAdmin && !hasOrganizationAdminAccess))
    ) {
      setCurrentPage(isLoggedIn ? "player" : "login");
    }
  }, [
    authLoading,
    organizationMembershipsLoading,
    currentPage,
    isLoggedIn,
    isAdmin,
    hasOrganizationAdminAccess,
  ]);

  // ------------------------------------------
  // DEVELOPER ANALYSIS STATE
  // ------------------------------------------

  const [developerAnalyzed, setDeveloperAnalyzed] =
    useState(false);

  const [developerAppId, setDeveloperAppId] =
    useState("");

  const [developerAnalysis, setDeveloperAnalysis] =
    useState<GameAnalysis | null>(null);

  const clearDeveloperAnalysis = () => {
    setDeveloperAnalyzed(false);
    setDeveloperAppId("");
    setDeveloperAnalysis(null);
    sessionStorage.removeItem(DEVELOPER_GAME_KEY);
  };

  // ------------------------------------------
  // PLAYER ANALYSIS STATE
  // ------------------------------------------

  const [playerAnalyzed, setPlayerAnalyzed] =
    useState(false);

  const [playerAppId, setPlayerAppId] =
    useState("");

  const [playerAnalysis, setPlayerAnalysis] =
    useState<GameAnalysis | null>(null);

  // Selected Steam library game waiting for Player Home.
  const [libraryGameToAnalyze, setLibraryGameToAnalyze] =
    useState<{ appId: string; gameName: string } | null>(null);

  const clearPlayerAnalysis = () => {
    setPlayerAnalyzed(false);
    setPlayerAppId("");
    setPlayerAnalysis(null);
    sessionStorage.removeItem(PLAYER_GAME_KEY);
  };

  // The analyzed game survives a page reload
  useEffect(() => {
    const restore = (
      key: string,
      setAppId: (appId: string) => void,
      setAnalysis: (analysis: GameAnalysis) => void,
      setAnalyzed: (analyzed: boolean) => void
    ) => {
      const appId = sessionStorage.getItem(key);
      if (!appId) return;

      getAnalysis(appId)
        .then((result) => {
          if (sessionStorage.getItem(key) !== appId) return;
          setAppId(result.game.appId || appId);
          setAnalysis(result);
          setAnalyzed(true);
        })
        .catch(() => sessionStorage.removeItem(key));
    };

    restore(DEVELOPER_GAME_KEY, setDeveloperAppId, setDeveloperAnalysis, setDeveloperAnalyzed);
    restore(PLAYER_GAME_KEY, setPlayerAppId, setPlayerAnalysis, setPlayerAnalyzed);
  }, []);

  useEffect(() => {
    if (developerAppId) sessionStorage.setItem(DEVELOPER_GAME_KEY, developerAppId);
  }, [developerAppId]);

  useEffect(() => {
    if (playerAppId) sessionStorage.setItem(PLAYER_GAME_KEY, playerAppId);
  }, [playerAppId]);

  // ------------------------------------------
  // SETTINGS: REVIEW TIME RANGE
  // ------------------------------------------

  const [timeRange, setTimeRange] = useState(
    () => loadPreferences().reviewTimeRange
  );

  useEffect(() => {
    if (currentPage === "settings") return;

    const latest =
      loadPreferences().reviewTimeRange;

    if (latest === timeRange) return;

    setTimeRange(latest);

    if (developerAppId) {
      getAnalysis(developerAppId)
        .then(setDeveloperAnalysis)
        .catch(() => undefined);
    }

    if (playerAppId) {
      getAnalysis(playerAppId)
        .then(setPlayerAnalysis)
        .catch(() => undefined);
    }
  }, [
    currentPage,
    timeRange,
    developerAppId,
    playerAppId,
  ]);

  // ------------------------------------------
  // MODE SELECTION
  // ------------------------------------------

  const handleModeChange: React.Dispatch<
    React.SetStateAction<Mode>
  > = (nextMode) => {
    const resolvedMode =
      typeof nextMode === "function"
        ? nextMode(mode)
        : nextMode;

    if (resolvedMode === mode) return;

    if (isLoggedIn) {
      if (
        resolvedMode === "developer" &&
        !isDeveloper
      ) {
        return;
      }

      if (
        resolvedMode === "player" &&
        !isPlayer
      ) {
        return;
      }
    }

    if (mode === "developer") {
      clearDeveloperAnalysis();
    } else {
      clearPlayerAnalysis();
    }

    setMode(resolvedMode);

    setCurrentPage(
      resolvedMode === "player"
        ? "player"
        : "dashboard"
    );
  };

  // ------------------------------------------
  // INTRO NAVIGATION
  // ------------------------------------------

  const handleGetStarted = () => {
    setShowIntro(false);

    sessionStorage.setItem(
      "gamescope-show-intro",
      "false"
    );

    if (isLoggedIn) {
      setCurrentPage(
        mode === "developer" && isDeveloper
          ? "dashboard"
          : "player"
      );
    } else {
      setCurrentPage(
        mode === "developer" ? "dashboard" : "player"
      );
    }

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });
  };


const handleLogoClick = () => {
  setShowIntro(true);

  sessionStorage.setItem(
    "gamescope-show-intro",
    "true"
  );

  window.scrollTo({
    top: 0,
    left: 0,
    behavior: "smooth",
  });
};

  // Settings > Exit guest mode: back to the landing page
  const handleExitGuest = () => {
    clearDeveloperAnalysis();
    clearPlayerAnalysis();
    setLibraryGameToAnalyze(null);

    setShowIntro(true);

    sessionStorage.setItem(
      "gamescope-show-intro",
      "true"
    );

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "smooth",
    });
  };

  // ------------------------------------------
  // PLAYER ANALYSIS
  // ------------------------------------------

  const handlePlayerAnalysis = (
    appId: string,
    result: GameAnalysis
  ) => {
    if (!canUsePlayer) return;

    setPlayerAppId(appId);
    setPlayerAnalysis(result);
    setPlayerAnalyzed(true);

    recordAnalysis(result, "player");
  };

  // ------------------------------------------
  // MY LIBRARY: ANALYZE SELECTED GAME
  // ------------------------------------------

  const handleLibraryAnalyzeGame = (
    appId: string,
    gameName: string
  ) => {
    if (!canUsePlayer) return;

    setLibraryGameToAnalyze({ appId, gameName });
    setMode("player");
    setShowIntro(false);

    sessionStorage.setItem(
      "gamescope-show-intro",
      "false"
    );

    setCurrentPage("player");
  };

  const handleLibraryGameConsumed = () => {
    setLibraryGameToAnalyze(null);
  };

  // ------------------------------------------
  // LOGIN
  // ------------------------------------------

  const handleLogin = async (
    email: string,
    password: string,
    selectedMode: Mode
  ) => {
    if (!email.trim() || !password.trim()) {
      alert("Please enter your email and password.");
      return;
    }

    try {
      const { user } = await getCurrentUser();

      const authenticatedAccount: DemoAccount = {
        email: user.email,
        username: user.username,
        userId: user.user_id,
        roles: user.roles,
      };

      localStorage.setItem(
        AUTH_KEY,
        JSON.stringify(authenticatedAccount)
      );

      setAccount(authenticatedAccount);

      const permittedMode: Mode =
        selectedMode === "developer" &&
        user.roles.includes("developer")
          ? "developer"
          : "player";

      setMode(permittedMode);

      setShowIntro(false);

      sessionStorage.setItem(
        "gamescope-show-intro",
        "false"
      );

      setCurrentPage(
        permittedMode === "player"
          ? "player"
          : "dashboard"
      );

      setLoginFromIntro(false);
    } catch (error) {
      console.error(
        "Unable to retrieve authenticated user:",
        error
      );

      alert(
        "Your login could not be verified. Please try again."
      );
    }
  };

  // ------------------------------------------
  // SIGN UP
  // ------------------------------------------

  const handleSignUp = (
    email: string,
    password: string,
    selectedMode: Mode
  ) => {
    void email;
    void password;

    setMode(selectedMode);

    setCurrentPage("login");

    setShowIntro(false);

    sessionStorage.setItem(
      "gamescope-show-intro",
      "false"
    );
  };

  // ------------------------------------------
  // LOGOUT
  // ------------------------------------------

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error(
        "Unable to revoke the server session:",
        error
      );
    } finally {
      localStorage.removeItem(AUTH_KEY);

      setAccount(null);

      clearPlayerAnalysis();
      clearDeveloperAnalysis();
      setLibraryGameToAnalyze(null);

      setSteamConnected(false);

      setShowIntro(true);

      sessionStorage.setItem(
        "gamescope-show-intro",
        "true"
      );

      setCurrentPage("player");
    }
  };

  // ------------------------------------------
  // ISSUES / MY GAMES: OPEN GAME ANALYSIS
  // ------------------------------------------

  const openDeveloperGame = async (appId: string) => {
    if (!canUseDeveloper) {
      alert(
        "You need a developer account to access this feature."
      );

      return;
    }

    try {
      setDeveloperAnalyzed(false);
      setDeveloperAppId("");
      setDeveloperAnalysis(null);

      const result = await analyzeGame(appId);

      setDeveloperAppId(result.game.appId);
      setDeveloperAnalysis(result);
      setDeveloperAnalyzed(true);

      recordAnalysis(result, "developer");

      setCurrentPage("dashboard");
    } catch (error) {
      console.error(
        "Unable to analyze selected game:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "Unable to analyze this game. Please try again."
      );
    }
  };

  // ------------------------------------------
  // SHARED PROPS
  // ------------------------------------------

  const sharedProps = {
    darkMode,
    setDarkMode,
    currentPage,
    setCurrentPage,
    onLogoClick: handleLogoClick,
    mode,
    setMode: handleModeChange,
    isLoggedIn,
    accountEmail: account?.email ?? "",
    onLogout: handleLogout,
    steamConnected,
    onSteamConnect: handleSteamConnect,
    onSteamDisconnect: handleSteamDisconnect,
    isAdmin,
    isOrganizationAdmin: hasOrganizationAdminAccess,
    organizationAdminAccessError,
  };

  const accentValues =
    mode === "player" ? MODE_ACCENTS.player : MODE_ACCENTS.developer;

  const accentColor: AccentColor =
    mode === "player" ? "green" : "purple";

  const activeAnalyzed =
    mode === "player"
      ? playerAnalyzed
      : developerAnalyzed;

  const activeAppId =
    mode === "player"
      ? playerAppId
      : developerAppId;

  const activeAnalysis =
    mode === "player"
      ? playerAnalysis
      : developerAnalysis;

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <div
      className={`app-container ${
        darkMode ? "dark-mode" : ""
      } ${
        mode === "player"
          ? "player-mode"
          : "developer-mode"
      }`}
      style={
        {
          "--accent-color": accentValues.accent,
          "--accent-strong": accentValues.strong,
          "--accent-hover": accentValues.hover,
          "--accent-soft": accentValues.soft,
          "--accent-glow": accentValues.glow,
          "--accent-rgb": accentValues.rgb,
        } as React.CSSProperties
      }
    >
      {showIntro &&
      currentPage !== "login" &&
      currentPage !== "signup" &&
      currentPage !== "forgot-password" &&
      currentPage !== "reset-password" ? (
        <Intro
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          mode={mode}
          setMode={handleModeChange}
          onGetStarted={handleGetStarted}
          onLoginClick={() => {
            setLoginFromIntro(true);
            setCurrentPage("login");
          }}
          isLoggedIn={isLoggedIn}
          username={account?.username ?? ""}
          onProfileClick={() => {
            setShowIntro(false);
            sessionStorage.setItem("gamescope-show-intro", "false");
            setCurrentPage("profile");
          }}
        />
      ) : (
        <>
          {/* PLAYER HOMEPAGE */}
          {currentPage === "player" &&
            canUsePlayer &&
            mode === "player" && (
              <PlayerHome
                {...sharedProps}
                savedAnalysis={playerAnalysis}
                onAnalyzeGame={handlePlayerAnalysis}
                libraryGameToAnalyze={libraryGameToAnalyze}
                onLibraryGameConsumed={handleLibraryGameConsumed}
              />
            )}

          {/* ORGANIZATION MANAGEMENT */}
          {currentPage === "organization-management" &&
            isLoggedIn &&
            (isAdmin || hasOrganizationAdminAccess) &&
            !organizationMembershipsLoading && (
              <OrganizationManagement
                {...sharedProps}
                currentUserId={account?.userId ?? 0}
                accentColor={accentColor}
                setAccentColor={() => undefined}
              />
            )}

          {/* PLAYER-ONLY: MY LIBRARY */}
          {currentPage === "library" &&
            isLoggedIn &&
            isPlayer &&
            mode === "player" &&
            steamConnected && (
              <MyLibrary
                {...sharedProps}
                onAnalyzeGame={handleLibraryAnalyzeGame}
              />
            )}

          {/* PLAYER-ONLY: COMPARE GAMES */}
          {currentPage === "compare" &&
            ((mode === "developer" && canUseDeveloper) ||
              (mode === "player" && canUsePlayer)) && (
              <CompareGames {...sharedProps} />
            )}

          {/* LOGIN */}
          {currentPage === "login" && (
            <Login
              darkMode={darkMode}
              mode={mode}
              onLogin={handleLogin}
              onSignUpClick={(selectedMode) => {
                setSignInMode(selectedMode);
                setCurrentPage("signup");
              }}
              onBack={() => {
                if (loginFromIntro) {
                  setCurrentPage(
                    mode === "player"
                      ? "player"
                      : "dashboard"
                  );

                  setShowIntro(true);

                  sessionStorage.setItem(
                    "gamescope-show-intro",
                    "true"
                  );
                } else {
                  setCurrentPage(
                    mode === "player"
                      ? "player"
                      : "dashboard"
                  );
                }

                setLoginFromIntro(false);
              }}
              steamLoginError={steamLoginError}
              onForgotPasswordClick={(selectedMode) => {
                setSignInMode(selectedMode);
                setCurrentPage("forgot-password");
              }}
            />
          )}

          {/* SIGN UP */}
          {currentPage === "signup" && (
            <SignUp
              darkMode={darkMode}
              mode={signInMode}
              onSignUp={handleSignUp}
              onBack={() => setCurrentPage("login")}
            />
          )}

          {/* FORGOT PASSWORD */}
          {currentPage === "forgot-password" && (
            <ForgotPassword
              darkMode={darkMode}
              mode={signInMode}
              onBack={() => setCurrentPage("login")}
            />
          )}

          {/* RESET PASSWORD */}
          {currentPage === "reset-password" && (
            <ResetPassword
              darkMode={darkMode}
              mode={mode}
              token={resetToken}
              onBack={() => {
                setResetToken("");

                window.history.replaceState(
                  {},
                  "",
                  "/"
                );

                setCurrentPage("login");
              }}
            />
          )}

          {/* DEVELOPER: MY GAMES */}
          {currentPage === "my-games" &&
            isLoggedIn &&
            isDeveloper &&
            mode === "developer" && (
              <MyGames
                {...sharedProps}
                onOpenGame={openDeveloperGame}
              />
            )}

          {/* DEVELOPER DASHBOARD */}
          {currentPage === "dashboard" &&
            canUseDeveloper &&
            mode === "developer" && (
              <Dashboard
                {...sharedProps}
                analyzed={developerAnalyzed}
                setAnalyzed={setDeveloperAnalyzed}
                analyzedAppId={developerAppId}
                setAnalyzedAppId={setDeveloperAppId}
                analysis={developerAnalysis}
                setAnalysis={setDeveloperAnalysis}
                onAnalysisComplete={(result) =>
                  recordAnalysis(result, "developer")
                }
              />
            )}

          {/* REVIEW ANALYSIS */}
          {currentPage === "reviews" &&
            ((mode === "developer" && canUseDeveloper) ||
              (mode === "player" && canUsePlayer)) && (
              <Reviews
                {...sharedProps}
                analyzed={activeAnalyzed}
                analyzedAppId={activeAppId}
                analysis={activeAnalysis}
              />
            )}

          {/* ANALYTICS */}
          {(currentPage === "analytics" || currentPage === "issues") &&
            canUseDeveloper &&
            mode === "developer" && (
              <Analytics
                {...sharedProps}
                analyzed={developerAnalyzed}
                analyzedAppId={developerAppId}
                analysis={developerAnalysis}
                initialTab={currentPage === "issues" ? "issues" : "overview"}
              />
            )}

          {/* PROFILE */}
          {currentPage === "profile" &&
            isLoggedIn &&
            account && (
              <Profile
                {...sharedProps}
                onSteamConnect={handleSteamConnect}
                onSteamDisconnect={handleSteamDisconnect}
                activityHistory={activityHistory}
                activityError=""
                onClearActivity={clearRecentActivity}
                roles={account.roles}
              />
            )}

          {/* SETTINGS */}
          {currentPage === "settings" && (
            <Settings
              {...sharedProps}
              onExitGuest={handleExitGuest}
              accentColor={accentColor}
              setAccentColor={() => undefined}
            />
          )}
        </>
      )}
    </div>
  );
}

export default App;
