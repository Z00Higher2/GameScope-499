from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

import api
import auth


def test_steam_login_start_redirects_and_sets_one_time_state_cookie():
    response = TestClient(api.app).get(
        "/api/auth/steam/login",
        follow_redirects=False,
    )

    assert response.status_code == 303
    assert response.headers["location"].startswith(
        f"{api.STEAM_OPENID_URL}?"
    )
    state = response.cookies.get(api.STEAM_LOGIN_STATE_COOKIE)
    assert state and len(state) >= 20
    set_cookie = response.headers["set-cookie"].lower()
    assert "httponly" in set_cookie
    assert "secure" in set_cookie
    assert f"max-age={api.STEAM_LOGIN_STATE_MINUTES * 60}" in set_cookie


def test_steam_login_callback_creates_session_for_linked_account():
    state = "a" * 43
    account = {
        "user_id": 7,
        "username": "player",
        "email": "player@example.com",
        "roles": ["player"],
    }

    with (
        patch(
            "api.verify_steam_assertion",
            return_value="76561198000000000",
        ),
        patch("api.auth.get_user_by_steam_id", return_value=account),
        patch(
            "api.auth.create_session",
            return_value={"token": "session-token"},
        ),
    ):
        client = TestClient(api.app)
        client.cookies.set(api.STEAM_LOGIN_STATE_COOKIE, state)
        response = client.get(
            "/api/auth/steam/login/callback",
            params={"state": state},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert "steam_login=success" in response.headers["location"]
    assert any(
        f"{api.SESSION_COOKIE_NAME}=session-token" in value
        for value in response.headers.get_list("set-cookie")
    )


def test_get_user_by_steam_id_returns_effective_roles():
    cursor = MagicMock()
    cursor.fetchone.side_effect = [
        {
            "user_id": 7,
            "username": "player",
            "email": "player@example.com",
        },
        {"is_verified_developer": False},
    ]
    cursor.fetchall.return_value = [{"role": "player"}]
    connection = MagicMock()
    connection.cursor.return_value = cursor

    with patch(
        "auth.importer.connect_database",
        return_value=connection,
    ):
        account = auth.get_user_by_steam_id("76561198000000000")

    assert account == {
        "user_id": 7,
        "username": "player",
        "email": "player@example.com",
        "roles": ["player"],
    }
    assert cursor.execute.call_count == 3
    connection.close.assert_called_once()


def test_get_user_by_steam_id_rejects_invalid_id_without_database_access():
    with patch("auth.importer.connect_database") as connect_database:
        assert auth.get_user_by_steam_id("not-a-steam-id") is None

    connect_database.assert_not_called()
