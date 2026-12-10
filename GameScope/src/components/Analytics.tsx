import { useEffect, useRef, useState } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

import Navbar from "./Navbar";
import Issues from "./Issues";
import type { IssuesTab } from "./Issues";
import GameThumb from "./GameThumb";
import type { GameAnalysis } from "../api";
// Still loaded for the Dashboard, My Library, Issues and navbar classes it styles
import "./Analytics.css";
import "./AnalyticsPage.css";
import type { Page, Mode } from "../type";

export type AnalyticsTab = "overview" | "issues" | "patches" | "compare";

interface AnalyticsProps {
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  currentPage: Page;
  setCurrentPage: React.Dispatch<React.SetStateAction<Page>>;
  mode: Mode;
  setMode: React.Dispatch<React.SetStateAction<Mode>>;
  isLoggedIn?: boolean;
  accountEmail?: string;
  onLogout?: () => void;
  analyzed: boolean;
  analyzedAppId: string;
  analysis: GameAnalysis | null;
  onLogoClick: () => void;
  isAdmin?: boolean;
  // Opens a game picked from Compare games (the old Issues page did this)
  onOpenGame: (appId: string) => Promise<void>;
  initialTab?: AnalyticsTab;

  isOrganizationAdmin?: boolean;
  organizationAdminAccessError?: string;
}

const TABS: { id: AnalyticsTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "issues", label: "Issues" },
  { id: "patches", label: "Patch impact" },
  { id: "compare", label: "Compare games" },
];

const ISSUE_TABS: Record<Exclude<AnalyticsTab, "overview">, IssuesTab> = {
  issues: "game",
  patches: "patches",
  compare: "compare",
};

function describeQuality(score: number): string {
  if (score >= 65) return "High quality";
  if (score >= 40) return "Good quality";
  return "Mixed quality";
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="an-tooltip">
      {label && <span className="an-tooltip-label">{label}</span>}
      {payload.map((entry, index) => (
        <div className="an-tooltip-row" key={`${entry.name}-${index}`}>
          <span className="an-tooltip-dot" style={{ background: entry.color }} />
          <span>{entry.name}</span>
          <strong>
            {typeof entry.value === "number"
              ? entry.value.toLocaleString()
              : entry.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

function AnalyticsInfo({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  return (
    <span
      className="an-info"
      tabIndex={0}
      role="img"
      aria-label={`${label}: ${text}`}
    >
      <span className="an-info-icon" aria-hidden="true">i</span>
      <span className="an-info-tooltip" role="tooltip">
        {text}
      </span>
    </span>
  );
}

function Analytics({
  darkMode,
  setDarkMode,
  currentPage,
  setCurrentPage,
  analyzed,
  analyzedAppId,
  analysis,
  onLogoClick,
  mode,
  setMode,
  isLoggedIn = false,
  accountEmail = "",
  onLogout,
  isAdmin = false,
  onOpenGame,
  initialTab = "overview",
  isOrganizationAdmin = false,
  organizationAdminAccessError = "",
}: AnalyticsProps) {
 const [tab, setTab] = useState<AnalyticsTab>(() => {
  const savedTab = sessionStorage.getItem("gamescope-analytics-tab");
  const validTabs: AnalyticsTab[] = [
    "overview",
    "issues",
    "patches",
    "compare",
  ];

  return savedTab && validTabs.includes(savedTab as AnalyticsTab)
    ? (savedTab as AnalyticsTab)
    : initialTab;
});

const [topicView, setTopicView] = useState<"complaints" | "praise">(() => {
  const savedView = sessionStorage.getItem("gamescope-analytics-topic-view");

  return savedView === "praise" ? "praise" : "complaints";
});

useEffect(() => {
  sessionStorage.setItem("gamescope-analytics-tab", tab);
}, [tab]);

useEffect(() => {
  sessionStorage.setItem("gamescope-analytics-topic-view", topicView);
}, [topicView]);

const previousInitialTab = useRef(initialTab);

useEffect(() => {
  if (previousInitialTab.current !== initialTab) {
    previousInitialTab.current = initialTab;
    setTab(initialTab);
  }
}, [initialTab]);

  const hasGame = analyzed && Boolean(analysis);
  const isDeveloper = mode === "developer";

  // One accent per mode; "not recommended" is a neutral grey
  const colors = {
    accent: darkMode
      ? isDeveloper ? "#afa9ec" : "#5dcaa5"
      : isDeveloper ? "#7f77dd" : "#1d9e75",
    accentSoft: isDeveloper ? "#cecbf6" : "#9fe1cb",
    neutral: darkMode ? "#5f5e5a" : "#c9c7c0",
    grid: darkMode ? "rgba(255,255,255,0.07)" : "rgba(15,23,42,0.07)",
    text: darkMode ? "#a1a1aa" : "#737373",
  };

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
      accountEmail={accountEmail}
      onLogout={onLogout}
      isAdmin={isAdmin}
      isOrganizationAdmin={isOrganizationAdmin}
      organizationAdminAccessError={organizationAdminAccessError}
    />
  );

  const renderOverview = () => {
    if (!hasGame || !analysis) {
      return (
        <section className="an-card an-empty">
          <strong>No game analyzed yet</strong>
          <p>
            Analyze a Steam game on the Dashboard to see its analytics.
            Compare games works without one.
          </p>
          <button type="button" onClick={() => setCurrentPage("dashboard")}>
            Go to Dashboard
          </button>
        </section>
      );
    }

    const { summary } = analysis;
    const recommendation = [
      { name: "Recommended", value: summary.positiveReviews },
      { name: "Not recommended", value: summary.negativeReviews },
    ];
    const topics = (
      topicView === "complaints" ? analysis.negativeTopics : analysis.positiveTopics
    )
      .slice(0, 6)
      .map((topic) => ({ topic: topic.topic, mentions: topic.mentions }));

    return (
      <>
        {/* KEY NUMBERS */}
        <section className="an-kpis">
          <div className="an-kpi">
            <span>Reviews analyzed</span>
            <strong>{summary.totalReviews.toLocaleString()}</strong>
          </div>
          <div className="an-kpi">
            <span>Recommended</span>
            <strong>{summary.positivePercentage}%</strong>
            <div className="an-bar">
              <div style={{ width: `${summary.positivePercentage}%` }} />
            </div>
          </div>
          <div className="an-kpi">
            <span>Average playtime</span>
            <strong>{summary.averagePlaytime.toLocaleString()} hrs</strong>
          </div>
          <div className="an-kpi">
            <span>Review quality</span>
            <strong>{summary.reviewQuality}</strong>
            <small>{describeQuality(summary.reviewQuality)}</small>
          </div>
        </section>

        {/* SUMMARY */}
        {(analysis.analysisSummary || analysis.keyInsights.length > 0) && (
          <section className="an-card an-summary">
            <span className="an-label">SUMMARY</span>
            <p>{analysis.analysisSummary}</p>
            {analysis.keyInsights.length > 0 && (
              <ul className="an-insights">
                {analysis.keyInsights.slice(0, 4).map((insight) => (
                  <li key={insight.label} className={insight.tone}>
                    <strong>{insight.label}</strong> {insight.text}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* CHARTS */}
        <div className="an-grid">
          <section className="an-card an-wide">
            <div className="an-card-head">
            <h2>
              Recommendation trend
              <AnalyticsInfo
                label="Recommendation trend"
                text="Shows Steam Recommended and Not recommended votes over time. This is based on players' vote choices, not sentiment analysis of the review text. Topic praise and complaints are detected separately using review text."
              />
            </h2>              <div className="an-legend">
                <span><i style={{ background: colors.accent }} />Recommended</span>
                <span><i style={{ background: colors.neutral }} />Not recommended</span>
              </div>
            </div>
            <div className="an-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analysis.sentimentTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="period" tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Line type="monotone" dataKey="positive" name="Recommended" stroke={colors.accent} strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="negative" name="Not recommended" stroke={colors.neutral} strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="an-card">
            <div className="an-card-head">
              <h2>Recommended</h2>
            </div>
            <div className="an-chart an-donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={recommendation}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="68%"
                    outerRadius="92%"
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                  >
                    <Cell fill={colors.accent} />
                    <Cell fill={colors.neutral} />
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="an-donut-center">
                <strong>{summary.positivePercentage}%</strong>
                <span>
                  {summary.positiveReviews.toLocaleString()} of{" "}
                  {summary.totalReviews.toLocaleString()}
                </span>
              </div>
            </div>
          </section>

          <section className="an-card">
            <div className="an-card-head">
                <h2>
                  Topics
                  <AnalyticsInfo
                    label="Topics"
                    text="Topics are detected using predefined keyword patterns in review text. A topic appears as a complaint when its mention reads negatively, or when it appears in a Not recommended review. Praise and complaints are separate text-based classifications, not confirmed bugs."
                  />
                </h2>              
                <div className="an-toggle" role="group" aria-label="Topic view">
                <button
                  type="button"
                  className={topicView === "complaints" ? "active" : ""}
                  aria-pressed={topicView === "complaints"}
                  onClick={() => setTopicView("complaints")}
                >
                  Complaints
                </button>
                <button
                  type="button"
                  className={topicView === "praise" ? "active" : ""}
                  aria-pressed={topicView === "praise"}
                  onClick={() => setTopicView("praise")}
                >
                  Praise
                </button>
              </div>
            </div>
            <div className="an-chart">
              {topics.length === 0 ? (
                <p className="an-none">No topics found.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topics} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
                    <CartesianGrid stroke={colors.grid} horizontal={false} />
                    <XAxis type="number" tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="topic" width={92} tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: colors.grid }} />
                    <Bar
                      dataKey="mentions"
                      name="Mentions"
                      fill={topicView === "complaints" ? colors.neutral : colors.accent}
                      radius={[0, 6, 6, 0]}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="an-card">
            <div className="an-card-head">
              <h2>Playtime vs. recommendation</h2>
            </div>
            <div className="an-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.playtimeRecommendation} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="range" tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: colors.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: colors.grid }} />
                  <Bar dataKey="recommended" name="Recommended" stackId="a" fill={colors.accent} />
                  <Bar dataKey="notRecommended" name="Not recommended" stackId="a" fill={colors.neutral} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </>
    );
  };

  return (
    <div
      className={`an-page ${isDeveloper ? "an-dev" : "an-player"} ${
        darkMode ? "dark-mode" : ""
      }`}
    >
      {navbar}

      <main className="an-container">
        <section className="an-header">
          <div>
            <p className="an-eyebrow">ANALYTICS</p>
            <h1>Analytics</h1>
            <p className="an-subtitle">
              Patterns in player feedback, the issues behind them, and how
              updates and other games compare.
            </p>
          </div>

          {hasGame && analysis && (
            <div className="an-game-card">
              <GameThumb className="an-game-thumb" appId={analyzedAppId} name={analysis.game.name} />
              <div className="an-game-info">
                <span className="an-live">
                  <span className="an-live-dot" />
                  LIVE ANALYSIS
                </span>
                <strong>{analysis.game.name}</strong>
                <small>Steam App ID {analyzedAppId}</small>
              </div>
            </div>
          )}
        </section>

        <div className="an-tabs" role="tablist" aria-label="Analytics view">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "active" : ""}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "overview" ? (
          renderOverview()
        ) : (
          <Issues
            embedded
            tab={ISSUE_TABS[tab]}
            onTabChange={(next) =>
              setTab(next === "game" ? "issues" : next)
            }
            darkMode={darkMode}
            setDarkMode={setDarkMode}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            onLogoClick={onLogoClick}
            analyzed={analyzed}
            analyzedAppId={analyzedAppId}
            analysis={analysis}
            mode={mode}
            setMode={setMode}
            isLoggedIn={isLoggedIn}
            accountEmail={accountEmail}
            onLogout={onLogout}
            onOpenGame={onOpenGame}
            isAdmin={isAdmin}
          />
        )}
      </main>
    </div>
  );
}

export default Analytics;
