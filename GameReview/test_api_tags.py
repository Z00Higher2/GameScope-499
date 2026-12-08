from unittest.mock import patch

from fastapi.testclient import TestClient

import api


class FakeTagCursor:
    def __init__(self):
        self.query = ""
        self.params = ()
        self.executed = []

    def execute(self, query, params=()):
        self.query = query
        self.params = params
        self.executed.append((query, params))

    def fetchall(self):
        if "WHERE LOWER(gt.tag_name) IN" in self.query:
            return [{"tag_name": tag} for tag in ("Action", "RPG")]
        if "FROM games g" in self.query and "WHERE EXISTS" in self.query:
            return [{"app_id": 440, "game_name": "Team Fortress 2"}]
        if "LEFT JOIN game_tag_assignments assignment" in self.query:
            return [
                {"app_id": 440, "tag_name": "Action"},
                {"app_id": 440, "tag_name": "Action"},
            ]
        if "SELECT g.app_id, gt.tag_name" in self.query:
            return [{"app_id": 440, "tag_name": "Action"}]
        if "SELECT DISTINCT gt.tag_name" in self.query:
            return [{"tag_name": "Action"}, {"tag_name": "RPG"}]
        return []

    def close(self):
        pass


class FakeTagConnection:
    def __init__(self):
        self.fake_cursor = FakeTagCursor()

    def cursor(self, dictionary=False):
        return self.fake_cursor

    def is_connected(self):
        return True

    def close(self):
        pass


def test_tag_search_matches_any_selected_tag_and_can_be_tag_only():
    connection = FakeTagConnection()
    client = TestClient(api.app)

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ), patch("api.requests.get") as steam_search:
        response = client.get(
            "/api/search",
            params={"tags": "Action,RPG"},
        )

    assert response.status_code == 200
    assert response.json() == [
        {
            "name": "Team Fortress 2",
            "appId": "440",
            "image": api.get_fallback_capsule(440),
            "tags": ["Action"],
        }
    ]
    assert "IN (%s, %s)" in connection.fake_cursor.executed[1][0]
    steam_search.assert_not_called()


def test_tag_search_combines_text_and_tags():
    connection = FakeTagConnection()
    client = TestClient(api.app)

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.get(
            "/api/search",
            params={"q": "Team", "tags": "Action"},
        )

    assert response.status_code == 200
    search_query, search_params = connection.fake_cursor.executed[1]
    assert "g.game_name LIKE %s" in search_query
    assert search_params == ("Action", "%Team%", "Team")


def test_text_search_without_tags_keeps_steam_fallback():
    client = TestClient(api.app)
    steam_response = type(
        "SteamResponse",
        (),
        {
            "raise_for_status": lambda self: None,
            "json": lambda self: {
                "items": [
                    {
                        "type": "app",
                        "id": 440,
                        "name": "Team Fortress 2",
                        "tiny_image": "https://example.test/440.jpg",
                    }
                ]
            },
        },
    )()

    with patch("api.requests.get", return_value=steam_response):
        response = client.get("/api/search", params={"q": "Team"})

    assert response.status_code == 200
    assert response.json() == [
        {
            "name": "Team Fortress 2",
            "appId": "440",
            "image": "https://example.test/440.jpg",
        }
    ]


def test_tag_search_rejects_more_than_ten_tags():
    client = TestClient(api.app)

    response = client.get(
        "/api/search",
        params={"tags": ",".join(f"Tag {index}" for index in range(11))},
    )

    assert response.status_code == 422
    assert "at most 10 tags" in response.json()["detail"]


def test_tag_search_rejects_malformed_and_unknown_tags():
    client = TestClient(api.app)

    malformed = client.get("/api/search", params={"tags": "Action,,RPG"})
    assert malformed.status_code == 422

    connection = FakeTagConnection()
    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        unknown = client.get("/api/search", params={"tags": "Unlisted"})

    assert unknown.status_code == 422
    assert "Unknown tag" in unknown.json()["detail"]


def test_available_tags_and_game_tags_are_deduplicated():
    client = TestClient(api.app)

    with patch(
        "api.importer.connect_database",
        return_value=FakeTagConnection(),
    ):
        available = client.get("/api/tags")
        game_tags = client.get("/api/games/440/tags")

    assert available.status_code == 200
    assert available.json() == {"tags": ["Action", "RPG"]}
    assert game_tags.status_code == 200
    assert game_tags.json() == {"appId": "440", "tags": ["Action"]}


def test_imported_steam_library_includes_game_tags():
    class ImportedLibraryCursor:
        def __init__(self):
            self.query = ""

        def execute(self, query, params=()):
            self.query = query

        def fetchall(self):
            if "FROM steam_library_games" in self.query:
                return [
                    {
                        "app_id": 440,
                        "game_name": "Team Fortress 2",
                        "playtime_minutes": 120,
                        "last_played": None,
                        "image_url": None,
                    }
                ]
            return [
                {"app_id": 440, "tag_name": "Action"},
                {"app_id": 440, "tag_name": "RPG"},
            ]

        def close(self):
            pass

    class ImportedLibraryConnection:
        def __init__(self):
            self.fake_cursor = ImportedLibraryCursor()

        def cursor(self, dictionary=False):
            return self.fake_cursor

        def is_connected(self):
            return True

        def close(self):
            pass

    with patch(
        "api.auth.get_steam_account",
        return_value={"steam_id": "76561198000000000"},
    ), patch(
        "api.importer.connect_database",
        return_value=ImportedLibraryConnection(),
    ):
        response = api.get_imported_steam_library({"user_id": 7})

    assert response["games"][0]["tags"] == ["Action", "RPG"]
