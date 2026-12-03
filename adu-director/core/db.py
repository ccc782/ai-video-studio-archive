"""本地 SQLite 存储层。零依赖，纯 stdlib。"""
import sqlite3, json, os, time, uuid

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "director.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS projects(
  id TEXT PRIMARY KEY, name TEXT, style TEXT, aspect TEXT, fps INTEGER,
  created REAL, updated REAL, meta TEXT
);
CREATE TABLE IF NOT EXISTS shots(
  id TEXT PRIMARY KEY, project_id TEXT, idx INTEGER,
  scene TEXT, size TEXT, camera TEXT, move TEXT, lens TEXT,
  duration REAL, action TEXT, dialogue TEXT, speaker TEXT,
  sfx TEXT, transition TEXT, prompt TEXT, negative TEXT,
  image_path TEXT, video_path TEXT, audio_path TEXT, status TEXT, notes TEXT
);
CREATE TABLE IF NOT EXISTS assets(
  id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, name TEXT, path TEXT, created REAL
);
CREATE TABLE IF NOT EXISTS renders(
  id TEXT PRIMARY KEY, project_id TEXT, path TEXT, cmd TEXT, status TEXT,
  log TEXT, created REAL
);
CREATE INDEX IF NOT EXISTS i_shots ON shots(project_id, idx);
CREATE INDEX IF NOT EXISTS i_assets ON assets(project_id, kind);
CREATE TABLE IF NOT EXISTS revisions(
  rev INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT, base_revision INTEGER, why TEXT, ops TEXT,
  before TEXT, after TEXT, created REAL
);
CREATE INDEX IF NOT EXISTS i_rev ON revisions(project_id);
"""


def conn():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    c = sqlite3.connect(DB_PATH, timeout=15)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    # 老库补 rev / cues 列
    cols = {r["name"] for r in c.execute("PRAGMA table_info(projects)")}
    if "rev" not in cols:
        c.execute("ALTER TABLE projects ADD COLUMN rev INTEGER DEFAULT 0")
    if "cues" not in cols:
        c.execute("ALTER TABLE projects ADD COLUMN cues TEXT DEFAULT '[]'")
    c.commit()
    return c


def new_id(p="x"):
    return f"{p}_{uuid.uuid4().hex[:12]}"


def row2dict(r):
    return {k: r[k] for k in r.keys()}


def _dumps(v):
    return json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else (v or "")


# ---------- projects ----------
def create_project(name, style="电影感写实", aspect="16:9", fps=24):
    pid = new_id("prj")
    now = time.time()
    with conn() as c:
        c.execute("INSERT INTO projects(id,name,style,aspect,fps,created,updated,meta) VALUES(?,?,?,?,?,?,?,?)",
                  (pid, name, style, aspect, fps, now, now, "{}"))
    return pid


def list_projects():
    with conn() as c:
        rows = c.execute("SELECT * FROM projects ORDER BY updated DESC").fetchall()
    return [row2dict(r) for r in rows]


def get_project(pid):
    with conn() as c:
        r = c.execute("SELECT * FROM projects WHERE id=?", (pid,)).fetchone()
    return row2dict(r) if r else None


def update_project(pid, **kw):
    allow = {k: kw[k] for k in ("name", "style", "aspect", "fps", "meta") if k in kw}
    if not allow:
        return
    sets = ",".join(f"{k}=?" for k in allow)
    with conn() as c:
        c.execute(f"UPDATE projects SET {sets}, updated=? WHERE id=?",
                  (*allow.values(), time.time(), pid))


def delete_project(pid):
    with conn() as c:
        for t in ("shots", "assets", "renders", "projects"):
            c.execute(f"DELETE FROM {t} WHERE {'id' if t=='projects' else 'project_id'}=?", (pid,))


# ---------- shots ----------
SHOT_FIELDS = ["idx", "scene", "size", "camera", "move", "lens", "duration",
               "action", "dialogue", "speaker", "sfx", "transition",
               "prompt", "negative", "image_path", "video_path", "audio_path",
               "status", "notes"]


def replace_shots(pid, shots):
    with conn() as c:
        c.execute("DELETE FROM shots WHERE project_id=?", (pid,))
        for i, s in enumerate(shots):
            sid = s.get("id") or new_id("sh")
            vals = [s.get(f) for f in SHOT_FIELDS]
            vals[0] = i + 1
            c.execute(
                f"INSERT INTO shots(id,project_id,{','.join(SHOT_FIELDS)}) VALUES(?,?,{','.join('?'*len(SHOT_FIELDS))})",
                (sid, pid, *vals))
    touch(pid)


def get_shots(pid):
    with conn() as c:
        rows = c.execute("SELECT * FROM shots WHERE project_id=? ORDER BY idx", (pid,)).fetchall()
    return [row2dict(r) for r in rows]


def update_shot(sid, **kw):
    allow = {k: _dumps(v) for k, v in kw.items() if k in SHOT_FIELDS}
    if not allow:
        return
    sets = ",".join(f"{k}=?" for k in allow)
    with conn() as c:
        c.execute(f"UPDATE shots SET {sets} WHERE id=?", (*allow.values(), sid))
        pid = c.execute("SELECT project_id FROM shots WHERE id=?", (sid,)).fetchone()
    if pid:
        touch(pid["project_id"])


def reorder_shots(pid, ordered_ids):
    with conn() as c:
        for i, sid in enumerate(ordered_ids):
            c.execute("UPDATE shots SET idx=? WHERE id=? AND project_id=?", (i + 1, sid, pid))
    touch(pid)


def add_shot(pid, after_idx=None):
    sid = new_id("sh")
    with conn() as c:
        n = c.execute("SELECT COUNT(*) n FROM shots WHERE project_id=?", (pid,)).fetchone()["n"]
        idx = n + 1 if after_idx is None else after_idx + 1
        c.execute("UPDATE shots SET idx=idx+1 WHERE project_id=? AND idx>=?", (pid, idx))
        c.execute("INSERT INTO shots(id,project_id,idx,duration,size,camera,move,transition,status) "
                  "VALUES(?,?,?,?,?,?,?,?,?)",
                  (sid, pid, idx, 3.0, "中景", "平视", "固定", "硬切", "empty"))
    touch(pid)
    return sid


def delete_shot(sid):
    with conn() as c:
        r = c.execute("SELECT project_id,idx FROM shots WHERE id=?", (sid,)).fetchone()
        if not r:
            return
        c.execute("DELETE FROM shots WHERE id=?", (sid,))
        c.execute("UPDATE shots SET idx=idx-1 WHERE project_id=? AND idx>?", (r["project_id"], r["idx"]))
    touch(r["project_id"])


def touch(pid):
    with conn() as c:
        c.execute("UPDATE projects SET updated=? WHERE id=?", (time.time(), pid))


# ---------- revision / 事务 ----------
def get_rev(pid):
    with conn() as c:
        r = c.execute("SELECT rev FROM projects WHERE id=?", (pid,)).fetchone()
    return int(r["rev"] or 0) if r else 0


def commit_revision(pid, base_revision, why, ops, before, after):
    """一次写入记一条修订。乐观并发：base 对不上就拒绝。"""
    with conn() as c:
        cur = c.execute("SELECT rev FROM projects WHERE id=?", (pid,)).fetchone()
        cur_rev = int(cur["rev"] or 0) if cur else 0
        if base_revision is not None and int(base_revision) != cur_rev:
            raise ValueError(f"版本冲突：期望 rev {base_revision}，当前 {cur_rev}（别人改过了）")
        new_rev = cur_rev + 1
        c.execute("UPDATE projects SET rev=?, updated=? WHERE id=?", (new_rev, time.time(), pid))
        c.execute("INSERT INTO revisions(project_id,base_revision,why,ops,before,after,created) "
                  "VALUES(?,?,?,?,?,?,?)",
                  (pid, cur_rev, why or "", json.dumps(ops, ensure_ascii=False),
                   json.dumps(before, ensure_ascii=False),
                   json.dumps(after, ensure_ascii=False), time.time()))
    return new_rev


def list_revisions(pid, limit=30):
    with conn() as c:
        rows = c.execute("SELECT rev,project_id,base_revision,why,ops,created FROM revisions "
                         "WHERE project_id=? ORDER BY rev DESC LIMIT ?", (pid, limit)).fetchall()
    out = []
    for r in rows:
        d = row2dict(r)
        try:
            d["ops"] = json.loads(d["ops"] or "[]")
        except Exception:
            d["ops"] = []
        out.append(d)
    return out


def revert_last(pid):
    """撤回最近一次修订，返回 (新 rev, 原因)。"""
    with conn() as c:
        r = c.execute("SELECT * FROM revisions WHERE project_id=? ORDER BY rev DESC LIMIT 1",
                      (pid,)).fetchone()
        if not r:
            raise ValueError("没有可撤的修订")
        before = json.loads(r["before"] or "[]")
        if not before and json.loads(r["after"] or "[]") not in ([], None):
            raise ValueError("这条修订没有可恢复的快照")
        c.execute("DELETE FROM revisions WHERE rev=?", (r["rev"],))
        cur = c.execute("SELECT rev FROM projects WHERE id=?", (pid,)).fetchone()
        new_rev = int(cur["rev"] or 0) + 1
        c.execute("UPDATE projects SET rev=?, updated=? WHERE id=?", (new_rev, time.time(), pid))
    return new_rev, before, r["why"] or ""


# ---------- cues ----------
def get_cues(pid):
    with conn() as c:
        r = c.execute("SELECT cues FROM projects WHERE id=?", (pid,)).fetchone()
    if not r or not r["cues"]:
        return []
    try:
        v = json.loads(r["cues"])
        return v if isinstance(v, list) else []
    except Exception:
        return []


def set_cues(pid, cues):
    with conn() as c:
        c.execute("UPDATE projects SET cues=?, updated=? WHERE id=?",
                  (json.dumps(cues or [], ensure_ascii=False), time.time(), pid))


# ---------- assets ----------
def add_asset(pid, kind, name, path):
    aid = new_id("as")
    with conn() as c:
        c.execute("INSERT INTO assets(id,project_id,kind,name,path,created) VALUES(?,?,?,?,?,?)",
                  (aid, pid, kind, name, path, time.time()))
    return aid


def list_assets(pid, kind=None):
    with conn() as c:
        if kind:
            rows = c.execute("SELECT * FROM assets WHERE project_id=? AND kind=? ORDER BY created DESC",
                             (pid, kind)).fetchall()
        else:
            rows = c.execute("SELECT * FROM assets WHERE project_id=? ORDER BY created DESC", (pid,)).fetchall()
    return [row2dict(r) for r in rows]


def delete_asset(aid):
    with conn() as c:
        c.execute("DELETE FROM assets WHERE id=?", (aid,))


# ---------- renders ----------
def add_render(pid, path, cmd):
    rid = new_id("rd")
    with conn() as c:
        c.execute("INSERT INTO renders(id,project_id,path,cmd,status,log,created) VALUES(?,?,?,?,?,?,?)",
                  (rid, pid, path, cmd, "pending", "", time.time()))
    return rid


def set_render(rid, status=None, log=None):
    with conn() as c:
        if status:
            c.execute("UPDATE renders SET status=? WHERE id=?", (status, rid))
        if log is not None:
            c.execute("UPDATE renders SET log=? WHERE id=?", (log[-20000:], rid))


def list_renders(pid):
    with conn() as c:
        rows = c.execute("SELECT * FROM renders WHERE project_id=? ORDER BY created DESC LIMIT 20", (pid,)).fetchall()
    return [row2dict(r) for r in rows]