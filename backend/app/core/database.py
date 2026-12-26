import threading
import duckdb
from contextlib import contextmanager
from typing import Any, List, Dict, Optional
from .config import settings


class DuckDBManager:
    """
    Thread-safe Singleton Connection Manager for DuckDB.
    Maintains a single open write connection and serializes queries with a re-entrant Lock.
    Supports atomic multi-statement transactions via `with db_manager.transaction() as tx:`.
    """
    _instance = None
    _lock = threading.RLock()
    _conn = None

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super(DuckDBManager, cls).__new__(cls)
                    cls._instance._init_connection()
        return cls._instance

    def _init_connection(self):
        self._conn = duckdb.connect(database=settings.DUCKDB_PATH, read_only=False)
        self._conn.execute("PRAGMA threads=4;")

    def get_connection(self):
        if self._conn is None:
            self._init_connection()
        return self._conn

    @contextmanager
    def transaction(self):
        """Executes multiple SQL operations atomically inside BEGIN / COMMIT / ROLLBACK."""
        with self._lock:
            cursor = self.get_connection().cursor()
            cursor.execute("BEGIN TRANSACTION;")
            try:
                yield cursor
                cursor.execute("COMMIT;")
            except Exception:
                try:
                    cursor.execute("ROLLBACK;")
                except Exception:
                    pass
                raise
            finally:
                cursor.close()

    def execute_query(self, query: str, params: Optional[List[Any]] = None) -> List[Dict[str, Any]]:
        """Executes a read query (SELECT) and returns results as a list of dictionaries."""
        with self._lock:
            cursor = self.get_connection().cursor()
            try:
                if params:
                    cursor.execute(query, params)
                else:
                    cursor.execute(query)
                columns = [desc[0] for desc in cursor.description] if cursor.description else []
                rows = cursor.fetchall()
                return [dict(zip(columns, row)) for row in rows]
            finally:
                cursor.close()

    def execute_one(self, query: str, params: Optional[List[Any]] = None) -> Optional[Dict[str, Any]]:
        results = self.execute_query(query, params)
        return results[0] if results else None

    def execute_write(self, query: str, params: Optional[List[Any]] = None) -> int:
        """Executes a write query (INSERT, UPDATE, DELETE, CREATE) within the lock."""
        with self._lock:
            cursor = self.get_connection().cursor()
            try:
                if params:
                    cursor.execute(query, params)
                else:
                    cursor.execute(query)
                return cursor.rowcount if hasattr(cursor, "rowcount") else 1
            finally:
                cursor.close()

    def execute_script(self, script: str):
        """Executes multiple SQL statements sequentially inside a single transaction."""
        with self.transaction() as cursor:
            cursor.execute(script)

    def close(self):
        with self._lock:
            if self._conn:
                self._conn.close()
                self._conn = None


db_manager = DuckDBManager()


def get_db():
    """Dependency injection helper for FastAPI routes"""
    return db_manager
