import re
from typing import List, Optional, Dict, Any
from .base import BaseRepository
from ..core.database import db_manager

_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _validate_ident(name: str, label: str = "identifier") -> str:
    if not isinstance(name, str) or not _IDENT_RE.match(name):
        raise ValueError(f"Invalid SQL {label}: {name!r}")
    return name


class DuckDBRepository(BaseRepository):
    """
    DuckDB concrete implementation of BaseRepository.
    Translates standard CRUD operations into parameterized SQL statements,
    validates all SQL identifiers, and strips unknown columns.
    """

    def __init__(self, table_name: str, id_field: str = "id"):
        self.table_name = _validate_ident(table_name, "table name")
        self.id_field = _validate_ident(id_field, "id field")
        self._columns_cache: Optional[set] = None

    def invalidate_columns_cache(self):
        self._columns_cache = None

    def _get_table_columns(self) -> set:
        if self._columns_cache is None:
            try:
                cols_info = db_manager.execute_query(f"PRAGMA table_info('{self.table_name}')")
                if cols_info:
                    self._columns_cache = {c["name"] for c in cols_info}
            except Exception:
                pass
        return self._columns_cache or set()

    def _safe_col(self, col: str, valid_cols: set) -> str:
        _validate_ident(col, "column name")
        if valid_cols and col not in valid_cols:
            raise ValueError(f"Unknown column {col!r} for table {self.table_name}")
        return col

    def get_all(
        self,
        filters: Optional[Dict[str, Any]] = None,
        limit: int = 100,
        offset: int = 0,
        order_by: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 10000))
        safe_offset = max(0, int(offset))
        valid_cols = self._get_table_columns()

        sql = f"SELECT * FROM {self.table_name}"
        params: List[Any] = []
        if filters:
            conditions = []
            for col, val in filters.items():
                if val is not None:
                    safe_col = self._safe_col(col, valid_cols)
                    conditions.append(f"{safe_col} = ?")
                    params.append(val)
            if conditions:
                sql += " WHERE " + " AND ".join(conditions)

        if order_by:
            parts = order_by.strip().split()
            ord_col = self._safe_col(parts[0], valid_cols)
            ord_dir = "DESC" if len(parts) > 1 and parts[1].upper() == "DESC" else "ASC"
            sql += f" ORDER BY {ord_col} {ord_dir}"

        sql += f" LIMIT {safe_limit} OFFSET {safe_offset}"
        return db_manager.execute_query(sql, params if params else None)

    def get_by_id(self, id: str) -> Optional[Dict[str, Any]]:
        sql = f"SELECT * FROM {self.table_name} WHERE {self.id_field} = ?"
        return db_manager.execute_one(sql, [id])

    def create(self, entity_data: Dict[str, Any]) -> Dict[str, Any]:
        valid_cols = self._get_table_columns()
        if not valid_cols:
            raise RuntimeError(f"Cannot resolve schema columns for table {self.table_name}")

        filtered_data = {
            _validate_ident(k, "column name"): v
            for k, v in entity_data.items()
            if k in valid_cols
        }
        if not filtered_data:
            raise ValueError(f"No valid columns provided for table {self.table_name}")

        columns = list(filtered_data.keys())
        placeholders = ["?"] * len(columns)
        values = [filtered_data[col] for col in columns]

        sql = f"INSERT INTO {self.table_name} ({', '.join(columns)}) VALUES ({', '.join(placeholders)})"
        db_manager.execute_write(sql, values)
        pk_val = filtered_data.get(self.id_field)
        return self.get_by_id(pk_val) if pk_val is not None else entity_data

    def update(self, id: str, entity_data: Dict[str, Any], allow_null: bool = False) -> Optional[Dict[str, Any]]:
        valid_cols = self._get_table_columns()
        data_to_update = {}
        for k, v in entity_data.items():
            if k == self.id_field:
                continue
            if not allow_null and v is None:
                continue
            if valid_cols and k not in valid_cols:
                continue
            data_to_update[_validate_ident(k, "column name")] = v

        if not data_to_update:
            return self.get_by_id(id)

        set_clause = ", ".join([f"{k} = ?" for k in data_to_update.keys()])
        values = list(data_to_update.values()) + [id]

        sql = f"UPDATE {self.table_name} SET {set_clause} WHERE {self.id_field} = ?"
        db_manager.execute_write(sql, values)
        return self.get_by_id(id)

    def delete(self, id: str) -> bool:
        sql = f"DELETE FROM {self.table_name} WHERE {self.id_field} = ?"
        rowcount = db_manager.execute_write(sql, [id])
        return rowcount > 0

    def count(self, filters: Optional[Dict[str, Any]] = None) -> int:
        valid_cols = self._get_table_columns()
        sql = f"SELECT COUNT(*) as cnt FROM {self.table_name}"
        params: List[Any] = []
        if filters:
            conditions = []
            for col, val in filters.items():
                if val is not None:
                    safe_col = self._safe_col(col, valid_cols)
                    conditions.append(f"{safe_col} = ?")
                    params.append(val)
            if conditions:
                sql += " WHERE " + " AND ".join(conditions)
        res = db_manager.execute_one(sql, params if params else None)
        return res["cnt"] if res else 0
