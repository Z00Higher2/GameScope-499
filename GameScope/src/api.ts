
/*
 * GameScope API client.
 *
 * Talks to the FastAPI server in GameReview/api.py.
 * During development, Vite forwards /api requests to it
 * (see vite.config.ts).
 */

import { loadPreferences, timeRangeDays } from "./preferences";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

/*
 * Settings > Review time range, added to every request that reads reviews.
 */
function daysParam(): string {
  const days = timeRangeDays();
  return days ? `days=${days}` : "";
}

function withParams(path: string, ...params: string[]): string {
  const query = params.filter(Boolean).join("&");
  return query ? `${path}?${query}` : path;
}

// =========================================================
// AUTHENTICATION TYPES
// =========================================================

/*
 * AccountMode represents the modes users can select
 * during registration.
 *
 * Admin is intentionally excluded.
 */
export type AccountMode = "player" | "developer";

/*
 * AccountRole represents roles returned by the backend.
 *
 * Admin accounts are assigned by GameScope administrators,
 * not selected during registration.
 */
export type AccountRole = "player" | "developer" | "admin";

export interface SignUpRequest {
  username: string;
  email: string;
  password: string;
  mode: AccountMode;
  organization_name?: string;
  organization_email?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthUser {
  user_id: number;
  username: string;
  email: string;
  roles: AccountRole[];
}

export interface SignUpResponse {
  message: string;
  user: AuthUser;
}

export interface LoginResponse {
  message: string;
  user: AuthUser;
  expires_at: string;
}

export interface CurrentUserResponse {
  user: AuthUser;
}

export interface LogoutResponse {
  message: string;
}

export interface ActiveSession {
  session_id: number;
  expires_at: string;
  last_seen_at: string | null;
  is_current: boolean;
}

export interface ActiveSessionsResponse {
  sessions: ActiveSession[];
}

export interface LogoutAllResponse {
  message: string;
  revoked_sessions: number;
}

export interface ForgotPasswordResponse {
  message: string;
}

export interface ResetPasswordRequest {
  token: string;
  new_password: string;
}

export interface ResetPasswordResponse {
  message: string;
}

export interface SteamAccount {
  steam_id: string;
  steam_display_name: string | null;
  profile_url: string | null;
  linked_at: string | null;
}

export interface SteamAccountResponse {
  linked: boolean;
  steam_account: SteamAccount | null;
}

export interface DeveloperProfile {
  companyName: string;
  developerRole: string;
  companyWebsite: string;
  managedGames: string[];
}

export interface UserProfile {
  username: string;
  displayName: string;
  profilePictureData: string | null;
  favoriteGenres: string[];
  developerProfile: DeveloperProfile;
}

export interface UserProfileUpdate {
  displayName?: string;
  profilePictureData?: string | null;
  favoriteGenres?: string[];
  developerProfile?: DeveloperProfile;
}

export interface ProfileActivity {
  appId: string;
  gameName: string;
  analyzedAt: string;
  mode: AccountMode;
  positivePercentage: number;
  negativePercentage: number;
  totalReviews: number;
}

export interface ProfileActivitiesResponse {
  activities: ProfileActivity[];
}

// =========================================================
// ORGANIZATION TYPES
// =========================================================

export interface AdminOrganization {
  organization_id: number;
  organization_name: string;
  created_by_user_id: number;
  created_at: string;
  verified_members: number;
  verified_game_relationships: number;
}

export interface AdminOrganizationsResponse {
  organizations: AdminOrganization[];
  count: number;
}

export function getAdminOrganizations(): Promise<AdminOrganizationsResponse> {
  return request<AdminOrganizationsResponse>(
    "/api/admin/organizations"
  );
}

export interface AdminOrganizationMember {
  organization_id: number;
  user_id: number;
  username: string;
  email: string;
  organization_email: string | null;
  membership_role: "admin" | "member";
  affiliation_status: "pending" | "verified" | "rejected" | "removed";
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by_user_id: number | null;
}

export interface AdminOrganizationMembersResponse {
  organization_id: number;
  members: AdminOrganizationMember[];
  count: number;
}

export function getAdminOrganizationMembers(
  organizationId: number
): Promise<AdminOrganizationMembersResponse> {
  return request<AdminOrganizationMembersResponse>(
    `/api/admin/organizations/${organizationId}/members`
  );
}

export type OrganizationGameRelationship =
  | "developed"
  | "published"
  | "owned";

export type OrganizationGameStatus =
  | "pending"
  | "verified"
  | "rejected";

export interface AdminOrganizationGame {
  organization_id: number;
  game_id: number;
  app_id: number;
  game_name: string;
  relationship: OrganizationGameRelationship;
  relationship_status: OrganizationGameStatus;
  added_by_user_id: number;
  submitted_by: string | null;
  added_at: string;
  reviewed_by_user_id: number | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface AdminOrganizationGamesResponse {
  organization_id: number;
  games: AdminOrganizationGame[];
  count: number;
}

export function getAdminOrganizationGames(
  organizationId: number
): Promise<AdminOrganizationGamesResponse> {
  return request<AdminOrganizationGamesResponse>(
    `/api/admin/organizations/${organizationId}/games`
  );
}

export interface AdminOrganizationCreateRequest {
  organization_name: string;
}

export interface AdminOrganizationCreateResponse {
  message: string;
  organization_id: number;
  organization_name: string;
}

export interface AdminOrganizationRequest {
  organization_id: number;
  organization_name: string;
  user_id: number;
  username: string;
  account_email: string;
  organization_email: string;
  requested_at: string;
}

export interface AdminOrganizationRequestsResponse {
  requests: AdminOrganizationRequest[];
  count: number;
}

export interface AdminOrganizationGameSubmission {
  organization_id: number;
  organization_name: string;
  game_id: number;
  app_id: number;
  game_name: string;
  relationship: OrganizationGameRelationship;
  relationship_status: OrganizationGameStatus;
  added_by_user_id: number;
  submitted_by: string | null;
  submitter_email: string | null;
  added_at: string;
}

export interface AdminOrganizationGameSubmissionsResponse {
  submissions: AdminOrganizationGameSubmission[];
  count: number;
}

// =========================================================
// ORGANIZATION CREATION REQUESTS
// =========================================================

/*
 * A player can request the creation of a new organization.
 *
 * These requests are reviewed by GameScope platform administrators.
 * Approval creates the organization and grants its requester
 * verified organization-admin membership.
 *
 * It does NOT grant the platform-wide admin role.
 */
export interface AdminOrganizationCreationRequest {
  request_id: number;
  user_id: number;
  username: string;
  account_email: string;
  organization_name: string;
  organization_email: string;
  request_status: "pending";
  created_at: string;
}

export interface AdminOrganizationCreationRequestsResponse {
  requests: AdminOrganizationCreationRequest[];
  count: number;
}

export type OrganizationCreationDecision =
  | "approved"
  | "rejected";

export interface AdminOrganizationCreationReviewResponse {
  message: string;
  request_id: number;
  organization_id?: number;
  status: OrganizationCreationDecision;
  platform_admin_granted: false;
}

/*
 * Retrieve pending requests to create new organizations.
 *
 * Platform-admin only.
 */
export function getAdminOrganizationCreationRequests(): Promise<AdminOrganizationCreationRequestsResponse> {
  return request<AdminOrganizationCreationRequestsResponse>(
    "/api/admin/organization-creation-requests"
  );
}

/*
 * Approve or reject a new organization creation request.
 *
 * Approval creates the organization and gives the requester
 * verified organization-admin membership.
 *
 * The requester does not receive platform-wide admin privileges.
 */
export function reviewAdminOrganizationCreationRequest(
  requestId: number,
  decision: OrganizationCreationDecision
): Promise<AdminOrganizationCreationReviewResponse> {
  return request<AdminOrganizationCreationReviewResponse>(
    `/api/admin/organization-creation-requests/${requestId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ decision }),
    }
  );
}

// =========================================================
// ORGANIZATION REVIEW TYPES
// =========================================================

export type OrganizationMembershipDecision =
  | "verified"
  | "rejected";

export interface AdminOrganizationMembershipReviewRequest {
  organization_id: number;
  user_id: number;
  decision: OrganizationMembershipDecision;
}

export interface AdminOrganizationMembershipReviewResponse {
  message: string;
  organization_id: number;
  user_id: number;
  status: OrganizationMembershipDecision;
}

export interface AdminOrganizationGameReviewRequest {
  organization_id: number;
  game_id: number;
  relationship: OrganizationGameRelationship;
  decision: OrganizationGameDecision;
}

export type OrganizationGameDecision = "verified" | "rejected";

export interface AdminOrganizationGameReviewResponse {
  message: string;
  organization_id: number;
  game_id: number;
  relationship: OrganizationGameRelationship;
  status: OrganizationGameDecision;
}

export interface AdminOrganizationMembershipRemovalResponse {
  message: string;
  organization_id: number;
  user_id: number;
}

export interface AdminOrganizationGameRemovalResponse {
  message: string;
  organization_id: number;
  game_id: number;
  relationship: OrganizationGameRelationship;
}

// =========================================================
// STEAM LIBRARY TYPES
// =========================================================

/*
 * One game returned by the authenticated user's Steam library.
 *
 * playtime is represented in hours.
 * lastPlayed is an ISO date string, or null if the game
 * has never been played.
 */
export interface SteamLibraryGame {
  appId: string;
  name: string;
  playtime: number;
  lastPlayed: string | null;
  image: string | null;
}

/*
 * Complete Steam library response.
 */
export interface SteamLibraryResponse {
  steamId: string;
  gameCount: number;
  games: SteamLibraryGame[];
}

export interface SteamLibraryImportGame {
  appId: string;
  name: string;
  playtimeMinutes: number;
  lastPlayed: string | null;
  image: string | null;
}

export interface SteamLibraryImportResponse {
  message: string;
  steamId: string;
  importedCount: number;
  gameCount: number;
}

// =========================================================
// GAME TYPES
// =========================================================

export interface GameSearchResult {
  name: string;
  appId: string;
  image?: string | null;
}

export interface GameDetails {
  appId: string;
  name: string;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  price: number | null;
  shortDescription: string | null;
  headerImage?: string | null;
  comingSoon: boolean;
  earlyAccess: boolean;
}

export interface SteamStanding {
  appId: string;
  summary: string | null;
  score: number;
  totalReviews: number;
  positivePercent: number | null;
}

export interface GameAnalysis {
  game: {
    appId: string;
    name: string;
    developer: string | null;
    publisher: string | null;
    releaseDate: string | null;
    price: number | null;
  };

  analyzedAt: string | null;

  summary: {
    totalReviews: number;
    positiveReviews: number;
    negativeReviews: number;
    positivePercentage: number;
    negativePercentage: number;
    averagePlaytime: number;
    averageHelpfulVotes: number;
    reviewQuality: number;
    highQualityPercentage: number;
    detailedPercentage: number;
    reliablePercentage: number;
  };

  filter: {
    collected: number;
    kept: number;
    removed: Record<string, number>;
  } | null;

  sentimentTrend: {
    period: string;
    positive: number;
    negative: number;
    reviews: number;
  }[];

  topIssues: { name: string; count: number }[];
  positiveTopics: { topic: string; mentions: number }[];
  negativeTopics: { topic: string; mentions: number }[];

  prosAndCons: {
    pros: {
      topic: string;
      mentions: number;
      totalMentions: number;
      sentiment: "positive";
    }[];
    cons: {
      topic: string;
      mentions: number;
      totalMentions: number;
      sentiment: "negative";
    }[];
  };

  playtimeDistribution: { range: string; reviews: number }[];

  playtimeRecommendation: {
    range: string;
    recommended: number;
    notRecommended: number;
    reviews: number;
  }[];

  reliability: { name: string; value: number }[];

  mostHelpfulReviews: {
    reviewNumber: number;
    sentiment: "Positive" | "Negative";
    helpfulVotes: number;
    text: string;
  }[];

  recentFeedback: {
    type: "positive" | "negative";
    text: string;
  }[];

  playerSignals: { name: string; count: number }[];

  analysisSummary: string;

  keyInsights: {
    label: string;
    tone: "positive" | "negative";
    text: string;
  }[];
}

export interface ReviewCard {
  id: number;
  createdAt: string | null;
  sentiment: "positive" | "negative";
  quality: "high" | "moderate" | "low";
  qualityScore: number;
  text: string;
  tags: string[];
  playtime: number;
  playtimeAtReview: number;
  helpfulVotes: number;
  signals: string[];
  developerSignal: string;
  priority: "HIGH PRIORITY" | "MEDIUM PRIORITY" | "LOW PRIORITY";
  detailed: boolean;
}

export type IssueStatus =
  | "Detected"
  | "Investigating"
  | "In Progress"
  | "Resolved";

export interface IssuesReport {
  trendLabels: string[];
  minComplaints: number;
  totalReviews: number;
  issues: {
    name: string;
    mentions: number;
    negative: number;
    positive: number;
    helpfulVotes: number;
    description: string;
    priority: "Critical" | "High" | "Medium" | "Low";
    status: IssueStatus;
    examples: {
      type: "positive" | "negative";
      text: string;
    }[];
    trend: number[];
  }[];
}

export interface TopicSearchResult {
  topic: string;
  minMentions: number;
  games: {
    appId: string;
    name: string;
    status: IssueStatus | null;
    totalReviews: number;
    mentions: number;
    praised: number;
    complaints: number;
    praiseRate: number;
    complaintRate: number;
    trend: {
      since: string;
      earlierComplaintRate: number;
      recentComplaintRate: number;
      change: number;
    } | null;
  }[];
}

// =========================================================
// PATCH IMPACT TYPES
// =========================================================

export interface PatchWindow {
  reviews: number;
  positive: number;
  positivePct: number;
  from: string | null;
  to: string | null;
}

export type PatchChange = "improved" | "worsened" | "steady";

export interface PatchTopicChange {
  topic: string;
  beforeComplaints: number;
  afterComplaints: number;
  beforeRate: number;
  afterRate: number;
  change: number;
  direction: PatchChange;
  issueStatus: IssueStatus | null;
}

export interface PatchImpactEntry {
  id: string;
  title: string;
  url: string | null;
  postedAt: string;
  isPatchNotes: boolean;
  state: "measured" | "too_few_reviews" | "outside_reviews";
  verdict: PatchChange | "unknown";
  before: PatchWindow;
  after: PatchWindow;
  sentimentChange?: number;
  topics?: PatchTopicChange[];
  summary?: string;
}

export interface PatchImpactReport {
  windowDays: number;
  minReviews: number;
  includeAnnouncements: boolean;
  reviewsFrom: string | null;
  reviewsTo: string | null;
  totalReviews: number;
  totalUpdates: number;
  patchNotes: number;
  measured: number;
  patches: PatchImpactEntry[];
}

// =========================================================
// SHARED API REQUEST
// =========================================================

async function request<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      // Required for the browser to send/receive the HttpOnly session cookie.
      credentials: "include",
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      error.name === "AbortError"
    ) {
      throw error;
    }

    throw new Error(
      "Can't reach the GameScope API. Is it running on port 8000?"
    );
  }

  if (!response.ok) {
    let detail =
      `The GameScope API returned an error (${response.status}). ` +
      "Check that it's running on port 8000 and look at its terminal for details.";

    try {
      const body = await response.json();

      if (typeof body.detail === "string") {
        detail = body.detail;
      }
    } catch {
      // Not JSON, e.g. the dev server's proxy error when the API is down.
    }

    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

// =========================================================
// AUTHENTICATION API
// =========================================================

/*
 * Register a new GameScope account.
 *
 * Every account receives the player role.
 * Developer access is granted through verified organization membership.
 */
export function signUp(data: SignUpRequest) {
  return request<SignUpResponse>("/api/auth/signup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

/*
 * Authenticate an existing GameScope account.
 */
export function login(data: LoginRequest) {
  return request<LoginResponse>("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

/*
 * Restore the authenticated user when the app loads or refreshes.
 * The browser automatically sends the HttpOnly session cookie.
 */
export function getCurrentUser() {
  return request<CurrentUserResponse>("/api/auth/me");
}

export function getUserProfile() {
  return request<UserProfile>("/api/profile");
}

export function updateUserProfile(data: UserProfileUpdate) {
  return request<UserProfile>("/api/profile", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

export function getProfileActivities() {
  return request<ProfileActivitiesResponse>("/api/profile/activity");
}

export function saveProfileActivities(activities: ProfileActivity[]) {
  return request<ProfileActivitiesResponse>("/api/profile/activity", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ activities }),
  });
}

/*
 * Revoke the current server-side session and clear the session cookie.
 */
export function logout() {
  return request<LogoutResponse>("/api/auth/logout", {
    method: "POST",
  });
}

export interface DeleteAccountResponse {
  message: string;
}

export function deleteAccount(password: string) {
  return request<DeleteAccountResponse>("/api/auth/account", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
  });
}

/*
 * Retrieve all active sessions for the authenticated account.
 */
export function getActiveSessions() {
  return request<ActiveSessionsResponse>("/api/auth/sessions");
}

/*
 * Revoke every active session belonging to the account.
 */
export function logoutAllDevices() {
  return request<LogoutAllResponse>("/api/auth/logout-all", {
    method: "POST",
  });
}

/*
 * Request a password-reset email.
 *
 * The backend returns a generic message whether or not
 * the supplied email belongs to an account.
 */
export function forgotPassword(email: string) {
  return request<ForgotPasswordResponse>(
    "/api/auth/forgot-password",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    }
  );
}

/*
 * Reset the account password using the emailed reset token.
 */
export function resetPassword(data: ResetPasswordRequest) {
  return request<ResetPasswordResponse>(
    "/api/auth/reset-password",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );
}

// =========================================================
// STEAM ACCOUNT LINKING API
// =========================================================

/*
 * Retrieve the Steam account linked to the current
 * authenticated GameScope account.
 */
export function getSteamAccount() {
  return request<SteamAccountResponse>(
    "/api/auth/steam/account"
  );
}

/*
 * Begin Steam OpenID account linking.
 *
 * The backend redirects the browser to Steam.
 */
export function startSteamLink() {
  window.location.assign(
    `${API_BASE_URL}/api/auth/steam/link`
  );
}

/*
 * Begin Steam OpenID sign-in for an account with a linked Steam account.
 *
 * The backend redirects to Steam, then back to
 * /?steam_login=<result>.
 */
export const STEAM_LOGIN_MODE_KEY = "gamescope-steam-login-mode";

export function startSteamLogin(selectedMode: string) {
  sessionStorage.setItem(STEAM_LOGIN_MODE_KEY, selectedMode);
  window.location.assign(
    `${API_BASE_URL}/api/auth/steam/login`
  );
}

/*
 * Disconnect the Steam account from the current
 * authenticated GameScope account.
 */
export function unlinkSteamAccount() {
  return request<{
    message: string;
    unlinked: boolean;
  }>("/api/auth/steam/unlink", {
    method: "POST",
  });
}

// =========================================================
// STEAM LIBRARY API
// =========================================================

/*
 * Retrieve the owned games using the original Steam Web API.
 *
 * Kept as a fallback. The Steam API key stays on the backend.
 */
export function getSteamLibrary(
  signal?: AbortSignal
) {
  return request<SteamLibraryResponse>(
    "/api/auth/steam/library",
    { signal }
  );
}

/*
 * Retrieve games previously imported by the GameScope
 * Chrome extension and stored in the GameScope database.
 */
export function getImportedSteamLibrary(
  signal?: AbortSignal
) {
  return request<SteamLibraryResponse>(
    "/api/auth/steam/library/imported",
    { signal }
  );
}

/*
 * Import games collected by the GameScope Chrome extension.
 *
 * The backend verifies that the supplied Steam ID matches
 * the Steam account linked to the authenticated GameScope user.
 */
export function importSteamLibrary(
  steamId: string,
  games: SteamLibraryImportGame[]
) {
  return request<SteamLibraryImportResponse>(
    "/api/auth/steam/library/imported",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        steamId,
        games,
      }),
    }
  );
}

// =========================================================
// STEAM GAME API
// =========================================================

/*
 * Find Steam games by name.
 */
export function searchGames(
  query: string,
  signal?: AbortSignal
) {
  return request<GameSearchResult[]>(
    `/api/search?q=${encodeURIComponent(query)}`,
    { signal }
  );
}

/*
 * Store details for a game (developer, release date, price)
 * straight from Steam. Works before the game has been analyzed.
 */
export function getGameDetails(
  appId: string,
  signal?: AbortSignal
) {
  return request<GameDetails>(
    `/api/games/${encodeURIComponent(appId)}/details`,
    { signal }
  );
}

// =========================================================
// GAME ANALYSIS API
// =========================================================

/*
 * Count a search for a game. Returns its new total.
 */
export function recordSearch(appId: string) {
  return request<{ appId: string; searches: number }>(
    `/api/games/${encodeURIComponent(appId)}/searches`,
    { method: "POST" }
  );
}

export interface TrendingGame {
  appId: string;
  name: string;
  searches: number;
}

/*
 * The most-searched games on the site, most first.
 */
export function getTrending(
  limit: number,
  signal?: AbortSignal
) {
  return request<TrendingGame[]>(
    `/api/trending?limit=${limit}`,
    { signal }
  );
}

/*
 * Steam's overall review rating for a game ("Very Positive", ...).
 * Works before the game has been analyzed.
 */
export function getSteamStanding(
  appId: string,
  signal?: AbortSignal
) {
  return request<SteamStanding>(
    `/api/games/${encodeURIComponent(appId)}/standing`,
    { signal }
  );
}

/*
 * Run the review pipeline for a game (or load it from MySQL
 * if it was analyzed before) and return its analysis.
 *
 * refresh = true collects fresh reviews from Steam.
 * Settings > Review collection size sets how many are collected.
 */
export function analyzeGame(
  appId: string,
  refresh = false
) {
  return request<GameAnalysis>(
    withParams(
      `/api/analyze/${encodeURIComponent(appId)}`,
      refresh ? "refresh=true" : "",
      `max_reviews=${loadPreferences().reviewLimit}`,
      daysParam()
    ),
    { method: "POST" }
  );
}

/*
 * The analysis of a game that is already stored, without collecting.
 */
export function getAnalysis(appId: string) {
  return request<GameAnalysis>(
    withParams(
      `/api/games/${encodeURIComponent(appId)}/analysis`,
      daysParam()
    )
  );
}

// =========================================================
// ISSUES API
// =========================================================

export function getIssues(
  appId: string,
  minMentions: number,
  signal?: AbortSignal
) {
  return request<IssuesReport>(
    withParams(
      `/api/games/${encodeURIComponent(appId)}/issues`,
      `min_mentions=${minMentions}`,
      daysParam()
    ),
    { signal }
  );
}

/*
 * The topics GameScope detects (Bugs, Story, ...), for Issue Search.
 */
export function getTopics(signal?: AbortSignal) {
  return request<string[]>("/api/topics", { signal });
}

/*
 * How players talk about one topic in every analyzed game.
 */
export function searchTopic(
  topic: string,
  minMentions: number,
  signal?: AbortSignal
) {
  return request<TopicSearchResult>(
    withParams(
      `/api/topics/${encodeURIComponent(topic)}/games`,
      `min_mentions=${minMentions}`,
      daysParam()
    ),
    { signal }
  );
}

/*
 * Update the status of an issue.
 */
export function updateIssueStatus(
  appId: string,
  topic: string,
  status: IssueStatus
) {
  return request<{ topic: string; status: IssueStatus }>(
    `/api/games/${encodeURIComponent(appId)}/issues/${encodeURIComponent(topic)}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }
  );
}

// =========================================================
// REVIEWS API
// =========================================================

/*
 * Reviews ranked by quality score, for the Reviews page.
 * The API returns at most 2,000.
 */
export function getReviewCards(
  appId: string,
  signal?: AbortSignal
) {
  return request<ReviewCard[]>(
    withParams(
      `/api/games/${encodeURIComponent(appId)}/reviews`,
      "limit=2000",
      daysParam()
    ),
    { signal }
  );
}

// =========================================================
// PATCH IMPACT API
// =========================================================

/*
 * Patch Impact: reviews just before each developer update vs just after.
 * refresh = true collects the latest announcements from Steam first.
 */
export function getPatchImpact(
  appId: string,
  options: {
    windowDays: number;
    includeAnnouncements: boolean;
    refresh?: boolean;
  },
  signal?: AbortSignal
) {
  return request<PatchImpactReport>(
    withParams(
      `/api/games/${encodeURIComponent(appId)}/patches`,
      `window_days=${options.windowDays}`,
      options.includeAnnouncements ? "include_announcements=true" : "",
      options.refresh ? "refresh=true" : "",
      daysParam()
    ),
    { signal }
  );
}

// =========================================================
// ORGANIZATION API
// =========================================================

export interface AddOrganizationGameRequest {
  organization_id: number;
  app_id: number;
  relationship: OrganizationGameRelationship;
}

export interface AddOrganizationGameResponse {
  message: string;
  organization_id: number;
  game_id: number;
  app_id: number;
  game_name: string;
  relationship: OrganizationGameRelationship;
  status: OrganizationGameStatus;
}

export function addOrganizationGame(
  data: AddOrganizationGameRequest
): Promise<AddOrganizationGameResponse> {
  return request<AddOrganizationGameResponse>(
    "/api/organizations/games",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );
}

export interface OrganizationMembership {
  organization_id: number;
  organization_name: string;
  organization_email: string | null;
  membership_role: "admin" | "member";
  affiliation_status: "pending" | "verified" | "rejected" | "removed";
  requested_at: string | null;
  reviewed_at: string | null;
}

export interface OrganizationMembershipResponse {
  memberships: OrganizationMembership[];
  count: number;
}

export interface OrganizationMembershipRequest {
  organization_name: string;
  organization_email: string;
}

export interface OrganizationMembershipRequestResponse {
  message: string;
  status: "pending";
}

export function requestOrganizationMembership(
  data: OrganizationMembershipRequest
): Promise<OrganizationMembershipRequestResponse> {
  return request<OrganizationMembershipRequestResponse>(
    "/api/organizations/request",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );
}

export interface OrganizationGame {
  organization_id: number;
  organization_name: string;
  game_id: number;
  app_id: number;
  game_name: string;
  game_release_date: string | null;
  game_developer: string | null;
  game_publisher: string | null;
  relationship: OrganizationGameRelationship;
  relationship_status: OrganizationGameStatus;
  added_at: string | null;
}

export interface OrganizationGamesResponse {
  games: OrganizationGame[];
  count: number;
}

export function getOrganizationMembership() {
  return request<OrganizationMembershipResponse>(
    "/api/organizations/membership"
  );
}

export interface OrganizationAdminRequest {
  organization_id: number;
  organization_name: string;
  user_id: number;
  username: string;
  account_email: string;
  organization_email: string | null;
  requested_at: string;
}

export interface OrganizationAdminRequestsResponse {
  organization_id: number;
  requests: OrganizationAdminRequest[];
  count: number;
}

export interface OrganizationAdminMember {
  organization_id: number;
  user_id: number;
  username: string;
  email: string;
  organization_email: string | null;
  membership_role: "admin" | "member";
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by_user_id: number | null;
}

export interface OrganizationAdminMembersResponse {
  organization_id: number;
  members: OrganizationAdminMember[];
  count: number;
}

export interface OrganizationAdminActionResponse {
  message: string;
  organization_id: number;
  user_id: number;
}

export interface OrganizationMemberPromotionResponse
  extends OrganizationAdminActionResponse {
  admin_limit: number;
  promotions_remaining: number;
}

export function getOrganizationAdminRequests(
  organizationId: number
): Promise<OrganizationAdminRequestsResponse> {
  return request<OrganizationAdminRequestsResponse>(
    `/api/organizations/${organizationId}/membership-requests`
  );
}

export function getOrganizationAdminMembers(
  organizationId: number
): Promise<OrganizationAdminMembersResponse> {
  return request<OrganizationAdminMembersResponse>(
    `/api/organizations/${organizationId}/members`
  );
}

export function reviewOrganizationAdminRequest(
  organizationId: number,
  userId: number,
  decision: OrganizationMembershipDecision
): Promise<OrganizationAdminActionResponse> {
  return request<OrganizationAdminActionResponse>(
    `/api/organizations/${organizationId}/membership-requests/${userId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    }
  );
}

export function removeOrganizationAdminMember(
  organizationId: number,
  userId: number
): Promise<OrganizationAdminActionResponse> {
  return request<OrganizationAdminActionResponse>(
    `/api/organizations/${organizationId}/members/${userId}`,
    { method: "DELETE" }
  );
}

export function promoteOrganizationAdmin(
  organizationId: number,
  userId: number
): Promise<OrganizationMemberPromotionResponse> {
  return request<OrganizationMemberPromotionResponse>(
    `/api/organizations/${organizationId}/members/${userId}/admin`,
    { method: "POST" }
  );
}

export function demoteOrganizationAdmin(
  organizationId: number,
  userId: number
): Promise<OrganizationAdminActionResponse> {
  return request<OrganizationAdminActionResponse>(
    `/api/organizations/${organizationId}/admins/${userId}`,
    { method: "DELETE" }
  );
}

export function appointInitialOrganizationAdmin(
  organizationId: number,
  userId: number
): Promise<OrganizationAdminActionResponse> {
  return request<OrganizationAdminActionResponse>(
    `/api/admin/organizations/${organizationId}/admins/${userId}`,
    { method: "POST" }
  );
}

export function getOrganizationGames() {
  return request<OrganizationGamesResponse>(
    "/api/organizations/games"
  );
}

export function createAdminOrganization(
  organizationName: string
): Promise<AdminOrganizationCreateResponse> {
  return request<AdminOrganizationCreateResponse>(
    "/api/admin/organizations",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organization_name: organizationName,
      }),
    }
  );
}

export function getAdminOrganizationRequests(): Promise<AdminOrganizationRequestsResponse> {
  return request<AdminOrganizationRequestsResponse>(
    "/api/admin/organization-requests"
  );
}

export function getAdminOrganizationGameSubmissions(): Promise<AdminOrganizationGameSubmissionsResponse> {
  return request<AdminOrganizationGameSubmissionsResponse>(
    "/api/admin/organization-games"
  );
}

export function reviewAdminOrganizationMembership(
  organizationId: number,
  userId: number,
  decision: OrganizationMembershipDecision
): Promise<AdminOrganizationMembershipReviewResponse> {
  return request<AdminOrganizationMembershipReviewResponse>(
    "/api/admin/organizations/membership",
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organization_id: organizationId,
        user_id: userId,
        decision,
      }),
    }
  );
}

export function reviewAdminOrganizationGame(
  organizationId: number,
  gameId: number,
  relationship: OrganizationGameRelationship,
  decision: OrganizationGameDecision
): Promise<AdminOrganizationGameReviewResponse> {
  return request<AdminOrganizationGameReviewResponse>(
    "/api/admin/organization-games",
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organization_id: organizationId,
        game_id: gameId,
        relationship,
        decision,
      }),
    }
  );
}

export function removeAdminOrganizationMembership(
  organizationId: number,
  userId: number
): Promise<AdminOrganizationMembershipRemovalResponse> {
  return request<AdminOrganizationMembershipRemovalResponse>(
    "/api/admin/organizations/membership",
    {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organization_id: organizationId,
        user_id: userId,
      }),
    }
  );
}

export function removeAdminOrganizationGame(
  organizationId: number,
  gameId: number,
  relationship: OrganizationGameRelationship
): Promise<AdminOrganizationGameRemovalResponse> {
  return request<AdminOrganizationGameRemovalResponse>(
    "/api/admin/organizations/games",
    {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organization_id: organizationId,
        game_id: gameId,
        relationship,
      }),
    }
  );
}
