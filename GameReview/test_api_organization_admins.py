from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

import api
import pipeline


@pytest.fixture
def client():
    previous_dependency = api.app.dependency_overrides.get(
        api.get_current_account
    )
    yield TestClient(api.app)
    if previous_dependency is None:
        api.app.dependency_overrides.pop(api.get_current_account, None)
    else:
        api.app.dependency_overrides[
            api.get_current_account
        ] = previous_dependency


def override_account(user_id=1, roles=None):
    api.app.dependency_overrides[api.get_current_account] = lambda: {
        "user_id": user_id,
        "roles": roles or ["player"],
    }


def mock_database(fetchone_values=(), fetchall_value=()):
    cursor = MagicMock()
    cursor.fetchone.side_effect = list(fetchone_values)
    cursor.fetchall.return_value = list(fetchall_value)
    connection = MagicMock()
    connection.cursor.return_value = cursor
    connection.is_connected.return_value = True
    return connection, cursor


@pytest.mark.parametrize(
    ("members", "expected_cap", "expected_quota"),
    [
        (0, 0, 1),
        (1, 1, 1),
        (15, 3, 1),
        (16, 5, 2),
        (49, 5, 2),
        (50, 8, 4),
        (199, 8, 4),
        (200, 12, 7),
        (499, 12, 7),
        (500, 15, 10),
    ],
)
def test_organization_admin_limits_at_tier_boundaries(
    members,
    expected_cap,
    expected_quota,
):
    assert api.organization_admin_limits(members) == (
        expected_cap,
        expected_quota,
    )


def test_organization_admin_limits_reject_negative_member_count():
    with pytest.raises(ValueError):
        api.organization_admin_limits(-1)


def test_organization_admin_cannot_list_another_organizations_requests(client):
    override_account(user_id=7)
    connection, cursor = mock_database(fetchone_values=[None])

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.get(
            "/api/organizations/22/membership-requests",
        )

    assert response.status_code == 403
    cursor.execute.assert_called_once()
    assert cursor.execute.call_args.args[1] == (22, 7)
    cursor.fetchall.assert_not_called()


def test_organization_admin_cannot_review_another_organizations_request(client):
    override_account(user_id=7)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            None,
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.patch(
            "/api/organizations/22/membership-requests/8",
            json={"decision": "verified"},
        )

    assert response.status_code == 403
    assert not any(
        "UPDATE organization_memberships" in call.args[0]
        for call in cursor.execute.call_args_list
    )
    connection.rollback.assert_called_once()


def test_stale_membership_request_cannot_be_reviewed_twice(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
        ],
    )
    cursor.rowcount = 0

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.patch(
            "/api/organizations/22/membership-requests/8",
            json={"decision": "verified"},
        )

    assert response.status_code == 404
    assert "No pending membership request" in response.json()["detail"]
    assert not any(
        "INSERT INTO organization_admin_events" in call.args[0]
        for call in cursor.execute.call_args_list
    )
    connection.rollback.assert_called_once()


def test_invalid_membership_decision_is_rejected(client):
    override_account(user_id=3)

    with patch("api.importer.connect_database") as connect_database:
        response = client.patch(
            "/api/organizations/22/membership-requests/8",
            json={"decision": "admin"},
        )

    assert response.status_code == 422
    connect_database.assert_not_called()


def test_duplicate_pending_membership_request_is_rejected(client):
    override_account(user_id=8)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {"affiliation_status": "pending"},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/organizations/request",
            json={
                "organization_name": "Studio",
                "organization_email": "dev@studio.example",
            },
        )

    assert response.status_code == 409
    assert "already pending" in response.json()["detail"]
    assert not any(
        "INSERT INTO organization_memberships" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_organization_admin_database_errors_use_standard_response(client):
    override_account(user_id=3)

    with patch(
        "api.importer.connect_database",
        side_effect=api.MySQLError(
            msg="Sensitive internal database details",
        ),
    ):
        response = client.get(
            "/api/organizations/22/membership-requests",
        )

    assert response.status_code == 503
    assert response.json()["detail"] == (
        "The database is temporarily unavailable."
    )
    assert "Sensitive internal database details" not in response.text


def test_org_admin_can_list_requests_without_global_admin_role(client):
    override_account(user_id=7, roles=["player"])
    connection, cursor = mock_database(
        fetchone_values=[
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            }
        ],
        fetchall_value=[
            {
                "organization_id": 22,
                "user_id": 8,
                "username": "applicant",
            }
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.get(
            "/api/organizations/22/membership-requests",
        )

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert response.json()["organization_id"] == 22
    assert not any(
        "user_roles" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_only_platform_admin_can_appoint_initial_admin(client):
    override_account(user_id=3, roles=["player"])

    with patch("api.importer.connect_database") as connect_database:
        response = client.post(
            "/api/admin/organizations/22/admins/7",
        )

    assert response.status_code == 403
    connect_database.assert_not_called()


def test_platform_admin_appointment_sets_org_role_without_global_role(client):
    override_account(user_id=3, roles=["admin"])
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {"verified_members": 0, "active_admins": 0},
            {"user_id": 7},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/admin/organizations/22/admins/7",
        )

    assert response.status_code == 200
    assert response.json()["user_id"] == 7
    assert connection.commit.called
    membership_insert = next(
        call.args[0]
        for call in cursor.execute.call_args_list
        if "INSERT INTO organization_memberships" in call.args[0]
    )
    assert "'admin', 'verified'" in membership_insert
    assert not any(
        "INSERT INTO user_roles" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_last_platform_admin_removal_is_blocked(client):
    override_account(user_id=3, roles=["admin"])
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 1, "active_admins": 1},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.request(
            "DELETE",
            "/api/admin/organizations/membership",
            json={"organization_id": 22, "user_id": 7},
        )

    assert response.status_code == 409
    assert "at least one active administrator" in response.json()["detail"]
    assert not any(
        "UPDATE organization_memberships" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_initial_appointment_rejects_organization_with_active_admin(client):
    override_account(user_id=3, roles=["admin"])
    connection, _ = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {"verified_members": 1, "active_admins": 1},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/admin/organizations/22/admins/7",
        )

    assert response.status_code == 409
    connection.rollback.assert_called_once()


def test_org_admin_can_review_only_scoped_pending_request(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
        ],
    )
    cursor.rowcount = 1

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.patch(
            "/api/organizations/22/membership-requests/8",
            json={"decision": "verified"},
        )

    assert response.status_code == 200
    assert response.json()["status"] == "verified"
    update_call = next(
        call
        for call in cursor.execute.call_args_list
        if "UPDATE organization_memberships" in call.args[0]
    )
    assert update_call.args[1][-2:] == (22, 8)
    assert any(
        "INSERT INTO organization_admin_events" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_org_admin_can_remove_verified_member(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "member",
                "affiliation_status": "verified",
                "removed_at": None,
            },
        ],
    )
    cursor.rowcount = 1

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.delete(
            "/api/organizations/22/members/8",
        )

    assert response.status_code == 200
    assert response.json()["user_id"] == 8
    assert any(
        "affiliation_status = 'removed'" in call.args[0]
        for call in cursor.execute.call_args_list
    )
    assert any(
        "INSERT INTO organization_admin_events" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_org_admin_can_demote_another_admin(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 2, "active_admins": 2},
        ],
    )
    cursor.rowcount = 1

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.delete(
            "/api/organizations/22/admins/8",
        )

    assert response.status_code == 200
    assert response.json()["user_id"] == 8
    assert any(
        "event_type" in call.args[0]
        and "INSERT INTO organization_admin_events" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_org_admin_cannot_demote_themself(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.delete(
            "/api/organizations/22/admins/3",
        )

    assert response.status_code == 400
    connection.rollback.assert_called_once()
    assert cursor.fetchone.call_count == 2


def test_promotion_uses_org_lock_and_records_success(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "member",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 15, "active_admins": 2},
            {"promotions": 0},
        ],
    )
    cursor.rowcount = 1

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/organizations/22/members/8/admin",
        )

    assert response.status_code == 200
    assert response.json()["admin_limit"] == 3
    assert response.json()["promotions_remaining"] == 0
    queries = [call.args[0] for call in cursor.execute.call_args_list]
    assert "FOR UPDATE" in queries[0]
    assert "UPDATE organization_memberships" in queries[-2]
    assert "INSERT INTO organization_admin_events" in queries[-1]
    connection.commit.assert_called_once()


def test_promotion_quota_is_enforced_after_locking_org_row(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "member",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 15, "active_admins": 2},
            {"promotions": 1},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/organizations/22/members/8/admin",
        )

    assert response.status_code == 409
    assert "promotion quota" in response.json()["detail"]
    queries = [call.args[0] for call in cursor.execute.call_args_list]
    assert "FOR UPDATE" in queries[0]
    assert any("INTERVAL 30 DAY" in query for query in queries)
    assert not any(
        "SET membership_role = 'admin'" in query
        for query in queries
    )
    connection.rollback.assert_called_once()


def test_existing_admins_are_not_auto_demoted_when_cap_shrinks(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "member",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 15, "active_admins": 3},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.post(
            "/api/organizations/22/members/8/admin",
        )

    assert response.status_code == 409
    assert "administrator limit" in response.json()["detail"]
    assert not any(
        "SET membership_role = 'member'" in call.args[0]
        for call in cursor.execute.call_args_list
    )
    assert not any(
        "SET membership_role = 'admin'" in call.args[0]
        for call in cursor.execute.call_args_list
    )


def test_last_active_admin_cannot_be_demoted(client):
    override_account(user_id=3)
    connection, cursor = mock_database(
        fetchone_values=[
            {"organization_id": 22},
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {
                "membership_role": "admin",
                "affiliation_status": "verified",
                "removed_at": None,
            },
            {"verified_members": 1, "active_admins": 1},
        ],
    )

    with patch(
        "api.importer.connect_database",
        return_value=connection,
    ):
        response = client.delete(
            "/api/organizations/22/admins/7",
        )

    assert response.status_code == 409
    assert "at least one active administrator" in response.json()["detail"]
    assert not any(
        "SET membership_role = 'member'" in call.args[0]
        for call in cursor.execute.call_args_list
    )
    connection.rollback.assert_called_once()


def test_last_active_admin_cannot_delete_their_account(monkeypatch):
    cursor = MagicMock()
    cursor.fetchone.side_effect = [
        {"password_hash": "hashed"},
        {"organization_count": 0},
        {"organization_id": 22},
    ]
    cursor.fetchall.side_effect = [
        [{"organization_id": 22}],
        [{"user_id": 7}],
    ]
    connection = MagicMock()
    connection.cursor.return_value = cursor
    connection.close.return_value = None

    monkeypatch.setattr(
        api.auth.importer,
        "connect_database",
        lambda use_database=True: connection,
    )
    monkeypatch.setattr(
        api.auth.password_hasher,
        "verify",
        lambda password, password_hash: True,
    )

    with pytest.raises(
        ValueError,
        match="Appoint another organization administrator",
    ):
        api.auth.delete_user_account(7, "password")

    connection.rollback.assert_called_once()
    assert not any(
        "DELETE FROM users" in call.args[0]
        for call in cursor.execute.call_args_list
    )


class FakeSchemaCursor:
    def __init__(self):
        self.executed = []
        self.last_query = ""
        self.last_params = ()

    def execute(self, query, params=()):
        self.last_query = query
        self.last_params = params
        self.executed.append((query, params))

    def fetchone(self):
        if "SELECT column_type" in self.last_query:
            if "table_name = 'user_roles'" in self.last_query:
                return ("enum('player','developer')",)
            if "column_name = 'membership_role'" in self.last_query:
                return ("enum('member')", "member")
            return ("enum('pending','verified','rejected')", "verified")
        if "information_schema.columns" in self.last_query:
            if len(self.last_params) == 1:
                return (0,)
            table_name, column_name = self.last_params[1:]
            if table_name == "organization_memberships":
                return (0,)
            return (1,)
        if "information_schema.statistics" in self.last_query:
            return (0,)
        return (0,)

    def close(self):
        pass


class FakeSchemaConnection:
    def __init__(self):
        self.fake_cursor = FakeSchemaCursor()

    def cursor(self):
        return self.fake_cursor

    def commit(self):
        pass

    def close(self):
        pass


def test_schema_migration_adds_membership_fields_and_admin_audit(monkeypatch):
    connection = FakeSchemaConnection()
    monkeypatch.setattr(pipeline, "_schema_ready", False)
    monkeypatch.setattr(pipeline.importer, "DATABASE", "test_db")
    monkeypatch.setattr(
        pipeline.importer,
        "connect_database",
        lambda use_database=True: connection,
    )

    pipeline.ensure_schema()

    queries = [query for query, _ in connection.fake_cursor.executed]
    assert any(
        "CREATE TABLE IF NOT EXISTS organization_admin_events" in query
        for query in queries
    )
    assert any(
        "ADD COLUMN membership_role" in query
        for query in queries
    )
    assert any(
        "ADD COLUMN affiliation_status" in query
        and "DEFAULT 'verified'" in query
        for query in queries
    )
    assert any(
        "MODIFY COLUMN affiliation_status" in query
        and "'removed'" in query
        and "DEFAULT 'pending'" in query
        for query in queries
    )
    assert any(
        "MODIFY COLUMN role" in query
        and "'admin'" in query
        for query in queries
    )
    assert any(
        "MODIFY COLUMN membership_role" in query
        and "'admin'" in query
        for query in queries
    )
    assert any(
        "CREATE INDEX idx_org_membership_status_requested" in query
        for query in queries
    )
