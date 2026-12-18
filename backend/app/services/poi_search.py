import math
import re
import sqlite3
from pathlib import Path

# Keep FTS5 safe by extracting alphanumeric + Khmer script tokens only (no operators/quotes/dots)
_TOKEN_RE = re.compile(r"[\w\u1780-\u17FF]+", re.UNICODE)


def _fts_query(raw: str) -> str:
    tokens = _TOKEN_RE.findall(raw.strip())
    if not tokens:
        return ""
    return " AND ".join(f'"{t}"*' for t in tokens[:6])


class PoiSearch:
    """Fast read-only SQLite FTS5 search engine over 7,500+ Phnom Penh POIs."""

    def __init__(self, sqlite_path: Path):
        uri = f"file:{sqlite_path}?mode=ro"
        self.conn = sqlite3.connect(uri, uri=True, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        row = self.conn.execute("SELECT COUNT(*) FROM pois").fetchone()
        self.total_count: int = int(row[0]) if row else 0

    def close(self) -> None:
        try:
            self.conn.close()
        except Exception:
            pass

    @staticmethod
    def _to_dict(r: sqlite3.Row) -> dict:
        return {
            "id": int(r["id"]),
            "name": r["name"],
            "name_km": r["name_km"],
            "category": r["category"],
            "subcategory": r["subcategory"],
            "sub": r["address"] or r["subcategory"] or r["category"].title(),
            "address": r["address"],
            "lat": float(r["lat"]),
            "lng": float(r["lng"]),
            "elevation_m": float(r["elev_m"]),
            "priority": float(r["priority"]),
        }

    def search(self, q: str, category: str | None = None, limit: int = 30) -> list[dict]:
        lim = max(1, min(int(limit), 100))
        cat = (category or "").strip().lower()
        raw = (q or "").strip()

        if not raw:
            if cat:
                rows = self.conn.execute(
                    "SELECT * FROM pois WHERE category = ? ORDER BY priority DESC, id ASC LIMIT ?",
                    (cat, lim),
                ).fetchall()
            else:
                rows = self.conn.execute(
                    "SELECT * FROM pois ORDER BY priority DESC, id ASC LIMIT ?",
                    (lim,),
                ).fetchall()
            return [self._to_dict(r) for r in rows]

        fts = _fts_query(raw)
        rows: list[sqlite3.Row] = []
        if fts:
            try:
                if cat:
                    rows = self.conn.execute(
                        """
                        SELECT p.* FROM pois_fts
                        JOIN pois p ON p.id = pois_fts.rowid
                        WHERE pois_fts MATCH ? AND p.category = ?
                        ORDER BY p.priority DESC, bm25(pois_fts)
                        LIMIT ?
                        """,
                        (fts, cat, lim),
                    ).fetchall()
                else:
                    rows = self.conn.execute(
                        """
                        SELECT p.* FROM pois_fts
                        JOIN pois p ON p.id = pois_fts.rowid
                        WHERE pois_fts MATCH ?
                        ORDER BY p.priority DESC, bm25(pois_fts)
                        LIMIT ?
                        """,
                        (fts, lim),
                    ).fetchall()
            except sqlite3.OperationalError:
                rows = []

        if len(rows) < lim:
            like = f"%{raw}%"
            seen_ids = {int(r["id"]) for r in rows}
            extra_sql = (
                "SELECT * FROM pois WHERE (name LIKE ? OR name_km LIKE ? OR address LIKE ? OR subcategory LIKE ?)"
                + (" AND category = ?" if cat else "")
                + " ORDER BY priority DESC LIMIT ?"
            )
            params: list = [like, like, like, like]
            if cat:
                params.append(cat)
            params.append(lim)
            for r in self.conn.execute(extra_sql, tuple(params)).fetchall():
                if int(r["id"]) not in seen_ids:
                    rows.append(r)
                    seen_ids.add(int(r["id"]))
                    if len(rows) >= lim:
                        break

        return [self._to_dict(r) for r in rows[:lim]]

    def nearby(self, lat: float, lng: float, category: str | None = None, limit: int = 25) -> list[dict]:
        lim = max(1, min(int(limit), 100))
        cat = (category or "").strip().lower()
        # Filter within ~0.03 deg (~3.3km) box before exact sort
        d = 0.035
        sql = "SELECT * FROM pois WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?"
        params: list = [lat - d, lat + d, lng - d, lng + d]
        if cat:
            sql += " AND category = ?"
            params.append(cat)
        rows = self.conn.execute(sql, tuple(params)).fetchall()
        cos_lat = math.cos(math.radians(lat))
        scored = []
        for r in rows:
            dy = (float(r["lat"]) - lat) * 111132.0
            dx = (float(r["lng"]) - lng) * 111320.0 * cos_lat
            dist_m = math.hypot(dx, dy)
            item = self._to_dict(r)
            item["distance_m"] = round(dist_m)
            scored.append((dist_m / (1.0 + 0.1 * float(r["priority"])), item))
        scored.sort(key=lambda pair: pair[0])
        return [item for _, item in scored[:lim]]
