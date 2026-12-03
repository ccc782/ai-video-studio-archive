# ChatCut 本地数据库 Schema


## local-assets.db

```sql
CREATE TABLE local_assets (
       asset_id TEXT PRIMARY KEY,
       path TEXT NOT NULL,
       project_id TEXT,
       managed INTEGER NOT NULL DEFAULT 0,
       availability TEXT NOT NULL DEFAULT 'ready',
       source_revision INTEGER NOT NULL DEFAULT 1,
       source_version TEXT,
       updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
       created_at INTEGER NOT NULL DEFAULT (unixepoch())
     )
```


## scheduled-tasks.db

```sql
CREATE TABLE scheduled_tasks (scope TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(scope, id))
```

```sql
CREATE TABLE scheduled_runs (scope TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(scope, id))
```

```sql
CREATE TABLE schedule_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)
```


## skill-workflows.db

```sql
CREATE TABLE skill_workflows (
        scope TEXT NOT NULL, request_id TEXT NOT NULL, request TEXT NOT NULL,
        run TEXT, created_at INTEGER NOT NULL, handed_off INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(scope, request_id)
      )
```
