-- Each collection has its own account-scoped ID namespace.
create table day_planner.subjects (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    name text not null check (name = btrim(name) and length(name) between 1 and 100),
    color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
    icon text not null check (icon in ('atom','flask-conical','calculator','dna','book-open',
        'globe','landmark','languages','music','palette','code','brain','microscope',
        'graduation-cap','pencil','compass','briefcase','heart','star','folder')),
    sort_order integer not null default 0 check (sort_order >= 0),
    archived_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id,id)
);
create unique index subject_names on day_planner.subjects(user_id, lower(name));
create index subject_order on day_planner.subjects(user_id, sort_order, id);

create table day_planner.books (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    subject_id uuid not null,
    title text not null,
    author text default '',
    publisher text default '',
    sort_order integer default 0,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    unique (user_id,subject_id,id),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id)
);

create table day_planner.chapters (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    subject_id uuid not null,
    name text not null,
    status text default 'not_started',
    sort_order integer default 0,
    notes text default '',
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    unique (user_id,subject_id,id),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id)
);

create table day_planner.notes (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    text text not null,
    done boolean default false,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id)
);

create table day_planner.tasks (
    user_id uuid not null references day_planner.users(id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    title text not null,
    subject_id uuid,
    chapter_id uuid,
    book_id uuid,
    category text default 'lecture',
    priority text default 'medium',
    status text default 'pending',
    date date not null,
    start_time text default '',
    end_time text default '',
    notes text default '',
    is_backlog boolean default false,
    original_date date,
    time_spent integer default 0,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    primary key (user_id,id),
    check (subject_id is not null or
        (category is not distinct from 'others' and book_id is null and chapter_id is null)),
    foreign key (user_id,subject_id) references day_planner.subjects(user_id,id),
    foreign key (user_id,subject_id,book_id) references day_planner.books(user_id,subject_id,id)
        on delete set null (book_id),
    foreign key (user_id,subject_id,chapter_id) references day_planner.chapters(user_id,subject_id,id)
        on delete set null (chapter_id)
);
create index tasks_by_date on day_planner.tasks(user_id,date,id);
create index tasks_by_book on day_planner.tasks(user_id,subject_id,book_id);
create index tasks_by_chapter on day_planner.tasks(user_id,subject_id,chapter_id);
