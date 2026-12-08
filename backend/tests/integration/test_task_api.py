"""End-to-end API tests for tasks, including assignment, against PostgreSQL."""

from sqlalchemy import text

from app.db.session import engine


def create_task(client, **body):
    payload = {"title": "Integration task", **body}
    res = client.post("/api/tasks", json=payload)
    assert res.status_code == 201, res.text
    return res.json()


# ---- Existing CRUD keeps working -------------------------------------------------


def test_crud_roundtrip_unassigned_by_default(client):
    task = create_task(client, description="desc", priority="HIGH", due_date="2026-12-31")
    assert task["assignee_id"] is None and task["assignee"] is None

    res = client.get(f"/api/tasks/{task['id']}")
    assert res.status_code == 200 and res.json()["title"] == "Integration task"

    res = client.patch(f"/api/tasks/{task['id']}", json={"status": "DONE", "title": "Renamed"})
    assert res.status_code == 200
    assert res.json()["status"] == "DONE" and res.json()["title"] == "Renamed"

    assert client.delete(f"/api/tasks/{task['id']}").status_code == 204
    assert client.get(f"/api/tasks/{task['id']}").status_code == 404


def test_create_validation_still_enforced(client):
    res = client.post("/api/tasks", json={"title": "  ", "status": "NOPE"})
    assert res.status_code == 422
    fields = {e["loc"][-1] for e in res.json()["detail"]}
    assert {"title", "status"} <= fields


# ---- Assignment -----------------------------------------------------------------


def test_assign_change_unassign_via_dedicated_endpoints(client, members):
    task = create_task(client)

    res = client.put(f"/api/tasks/{task['id']}/assignee", json={"member_id": members["ada"]})
    assert res.status_code == 200
    assert res.json()["assignee"] == {"id": members["ada"], "full_name": "Ada Lovelace", "role": "Engineer", "is_active": True}

    res = client.put(f"/api/tasks/{task['id']}/assignee", json={"member_id": members["alan"]})
    assert res.json()["assignee_id"] == members["alan"]

    # Persisted: a fresh GET sees the change.
    assert client.get(f"/api/tasks/{task['id']}").json()["assignee"]["full_name"] == "Alan Turing"

    res = client.delete(f"/api/tasks/{task['id']}/assignee")
    assert res.status_code == 200 and res.json()["assignee"] is None
    # Idempotent
    assert client.delete(f"/api/tasks/{task['id']}/assignee").status_code == 200
    assert client.get(f"/api/tasks/{task['id']}").json()["assignee_id"] is None


def test_assign_via_create_and_patch(client, members):
    task = create_task(client, assignee_id=members["ada"])
    assert task["assignee"]["full_name"] == "Ada Lovelace"

    # Omitting assignee_id leaves it unchanged
    res = client.patch(f"/api/tasks/{task['id']}", json={"priority": "LOW"})
    assert res.json()["assignee_id"] == members["ada"]

    res = client.patch(f"/api/tasks/{task['id']}", json={"assignee_id": members["alan"]})
    assert res.json()["assignee_id"] == members["alan"]

    res = client.patch(f"/api/tasks/{task['id']}", json={"assignee_id": None})
    assert res.status_code == 200 and res.json()["assignee"] is None


def test_assignee_validation_errors(client, members):
    task = create_task(client)

    res = client.put(f"/api/tasks/{task['id']}/assignee", json={"member_id": 9999})
    assert res.status_code == 422
    assert res.json()["detail"][0]["loc"] == ["body", "member_id"]
    assert "does not exist" in res.json()["detail"][0]["msg"]

    res = client.put(f"/api/tasks/{task['id']}/assignee", json={"member_id": members["grace"]})
    assert res.status_code == 422 and "inactive" in res.json()["detail"][0]["msg"]

    res = client.post("/api/tasks", json={"title": "Bad assignee", "assignee_id": 9999})
    assert res.status_code == 422 and res.json()["detail"][0]["loc"] == ["body", "assignee_id"]

    res = client.patch(f"/api/tasks/{task['id']}", json={"assignee_id": members["grace"]})
    assert res.status_code == 422

    for bad in (0, -5, "x"):
        assert client.put(f"/api/tasks/{task['id']}/assignee", json={"member_id": bad}).status_code == 422
    assert client.put(f"/api/tasks/{task['id']}/assignee", json={}).status_code == 422

    # Failed attempts didn't change anything
    assert client.get(f"/api/tasks/{task['id']}").json()["assignee_id"] is None


def test_assignment_endpoints_404_for_missing_task(client, members):
    assert client.put("/api/tasks/9999/assignee", json={"member_id": members["ada"]}).status_code == 404
    assert client.delete("/api/tasks/9999/assignee").status_code == 404


def test_member_who_becomes_inactive_stays_assigned(client, members, db):
    task = create_task(client, assignee_id=members["ada"])
    db.execute(text("UPDATE team_members SET is_active = false WHERE id = :id"), {"id": members["ada"]})
    db.commit()

    res = client.patch(f"/api/tasks/{task['id']}", json={"title": "Still Ada's", "assignee_id": members["ada"]})
    assert res.status_code == 200
    assert res.json()["assignee"]["is_active"] is False


def test_list_filters_and_stats(client, members):
    a = create_task(client, title="Ada task", assignee_id=members["ada"])
    create_task(client, title="Alan task", assignee_id=members["alan"])
    create_task(client, title="Open unassigned")
    create_task(client, title="Done unassigned", status="DONE")

    items = client.get("/api/tasks", params={"page_size": 100}).json()["items"]
    assert {t["title"]: (t["assignee"] or {}).get("full_name") for t in items}["Ada task"] == "Ada Lovelace"

    res = client.get("/api/tasks", params={"assignee_id": members["ada"]}).json()
    assert res["total"] == 1 and res["items"][0]["id"] == a["id"]

    res = client.get("/api/tasks", params={"unassigned": "true"}).json()
    assert res["total"] == 2 and all(t["assignee_id"] is None for t in res["items"])

    res = client.get("/api/tasks", params={"assignee_id": members["ada"], "unassigned": "true"})
    assert res.status_code == 422

    stats = client.get("/api/tasks/stats").json()
    assert stats["total"] == 4
    assert stats["unassigned_open"] == 1  # DONE tasks aren't counted


def test_deleting_member_unassigns_tasks(client, members, db):
    """The FK is ON DELETE SET NULL, so removing a member never orphans or deletes tasks."""
    task = create_task(client, assignee_id=members["alan"])
    db.execute(text("DELETE FROM team_members WHERE id = :id"), {"id": members["alan"]})
    db.commit()
    res = client.get(f"/api/tasks/{task['id']}")
    assert res.status_code == 200 and res.json()["assignee"] is None


def test_schema_has_assignee_fk_and_index(client):
    with engine.connect() as conn:
        fk = conn.execute(
            text(
                "SELECT confdeltype FROM pg_constraint WHERE conname = 'fk_tasks_assignee_id_team_members'"
            )
        ).scalar_one()
        idx = conn.execute(text("SELECT 1 FROM pg_indexes WHERE indexname = 'ix_tasks_assignee_id'")).scalar_one()
        version = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    assert fk == "n"  # 'n' = SET NULL
    assert idx == 1
    assert version == "0002_task_assignee"
