-- Frozen de98489 schema, credentials removed for tests only.
CREATE TABLE IF NOT EXISTS tasks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT NOT NULL,
    subject_id  TEXT DEFAULT '',
    subject_name TEXT DEFAULT '',
    chapter_id  TEXT DEFAULT '',
    category    TEXT DEFAULT 'lecture',
    priority    TEXT DEFAULT 'medium',
    status      TEXT DEFAULT 'pending',
    date        DATE NOT NULL,
    start_time  TEXT DEFAULT '',
    end_time    TEXT DEFAULT '',
    notes       TEXT DEFAULT '',
    is_backlog  BOOLEAN DEFAULT FALSE,
    original_date DATE,
    time_spent  INT DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chapters (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id  TEXT NOT NULL,
    name        TEXT NOT NULL,
    status      TEXT DEFAULT 'not_started',
    sort_order  INT DEFAULT 0,
    notes       TEXT DEFAULT '',
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text        TEXT NOT NULL,
    done        BOOLEAN DEFAULT FALSE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);


ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Require app secret" ON tasks;
DROP POLICY IF EXISTS "Require app secret" ON chapters;
DROP POLICY IF EXISTS "Require app secret" ON notes;

CREATE POLICY "Require app secret" ON tasks
    FOR ALL USING (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    ) WITH CHECK (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    );

CREATE POLICY "Require app secret" ON chapters
    FOR ALL USING (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    ) WITH CHECK (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    );

CREATE POLICY "Require app secret" ON notes
    FOR ALL USING (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    ) WITH CHECK (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    );

CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
CREATE INDEX IF NOT EXISTS idx_tasks_subject ON tasks(subject_id);
CREATE INDEX IF NOT EXISTS idx_chapters_subject ON chapters(subject_id);
CREATE INDEX IF NOT EXISTS idx_notes_done ON notes(done);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_tasks') THEN
        CREATE TRIGGER set_updated_at_tasks
            BEFORE UPDATE ON tasks
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_chapters') THEN
        CREATE TRIGGER set_updated_at_chapters
            BEFORE UPDATE ON chapters
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_notes') THEN
        CREATE TRIGGER set_updated_at_notes
            BEFORE UPDATE ON notes
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;


CREATE TABLE IF NOT EXISTS books (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id  TEXT NOT NULL,
    title       TEXT NOT NULL,
    author      TEXT DEFAULT '',
    publisher   TEXT DEFAULT '',
    sort_order  INT DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE books ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Require app secret" ON books;
CREATE POLICY "Require app secret" ON books
    FOR ALL USING (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    ) WITH CHECK (
        current_setting('request.headers', true)::json->>'x-app-secret' = 'fixture-only'
    );

CREATE INDEX IF NOT EXISTS idx_books_subject ON books(subject_id);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_books') THEN
        CREATE TRIGGER set_updated_at_books
            BEFORE UPDATE ON books
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS book_id TEXT DEFAULT '';
