"""Shared test configuration.

Point the app at a dedicated test database *before* any ``app`` module is imported:
settings are cached and the engine is created at import time. Environment variables
take precedence over ``.env``, so tests can never touch the development database.
"""

import os

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://taskmanager:taskmanager@localhost:5432/taskmanager_test"
)
if not TEST_DATABASE_URL.rsplit("/", 1)[-1].endswith("_test"):
    raise RuntimeError(f"Refusing to run tests against a non-test database: {TEST_DATABASE_URL}")

os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["SEED_SAMPLE_DATA"] = "false"
