CREATE TABLE faculties (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL
);
--> statement-breakpoint

CREATE TABLE classes (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    facultyId TEXT NOT NULL REFERENCES faculties(id),
    cohort TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX classes_faculty ON classes(facultyId);
--> statement-breakpoint

CREATE TABLE students (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    dob TEXT NOT NULL,
    gender TEXT NOT NULL CHECK (gender IN ('Nam', 'Nữ', 'Khác')),
    email TEXT NOT NULL COLLATE NOCASE,
    address TEXT NOT NULL,
    classId TEXT NOT NULL REFERENCES classes(id),
    status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'graduated')),
    createdAt TEXT NOT NULL,
    deletedAt TEXT
);
--> statement-breakpoint
CREATE INDEX students_class ON students(classId, deletedAt);
--> statement-breakpoint

CREATE TABLE subjects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    credits INTEGER NOT NULL CHECK (credits BETWEEN 1 AND 30)
);
--> statement-breakpoint

CREATE TABLE grades (
    id TEXT PRIMARY KEY NOT NULL,
    studentId TEXT NOT NULL REFERENCES students(id),
    subjectId TEXT NOT NULL REFERENCES subjects(id),
    semester TEXT NOT NULL COLLATE NOCASE,
    score REAL NOT NULL CHECK (score BETWEEN 0 AND 10),
    UNIQUE (studentId, subjectId, semester)
);
--> statement-breakpoint

CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'staff', 'teacher', 'student')),
    status TEXT NOT NULL CHECK (status IN ('active', 'disabled')),
    studentId TEXT UNIQUE REFERENCES students(id),
    scope TEXT CHECK (scope IS NULL OR json_valid(scope)),
    createdAt TEXT NOT NULL,
    CHECK ((role = 'student' AND studentId IS NOT NULL) OR (role <> 'student' AND studentId IS NULL))
);
--> statement-breakpoint

CREATE TABLE audit (
    id TEXT PRIMARY KEY NOT NULL,
    accountId TEXT NOT NULL REFERENCES accounts(id),
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    detail TEXT NOT NULL,
    createdAt TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX audit_date ON audit(createdAt DESC);
--> statement-breakpoint

CREATE TABLE sessions (
    tokenHash TEXT PRIMARY KEY NOT NULL,
    accountId TEXT NOT NULL REFERENCES accounts(id),
    csrf TEXT NOT NULL,
    expiresAt INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_account ON sessions(accountId);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expiresAt);
--> statement-breakpoint

CREATE TABLE backups (
    id TEXT PRIMARY KEY NOT NULL,
    createdAt TEXT NOT NULL,
    size INTEGER NOT NULL,
    counts TEXT NOT NULL CHECK (json_valid(counts)),
    snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
    restoredAt TEXT
);
--> statement-breakpoint
CREATE INDEX backups_date ON backups(createdAt DESC);
--> statement-breakpoint

CREATE TABLE restore_tests (
    backupId TEXT PRIMARY KEY NOT NULL REFERENCES backups(id),
    restoredAt TEXT NOT NULL,
    snapshot TEXT NOT NULL CHECK (json_valid(snapshot))
);
--> statement-breakpoint

CREATE TABLE app_meta (
    key TEXT PRIMARY KEY NOT NULL
);
--> statement-breakpoint

CREATE TRIGGER grades_active_student_insert
BEFORE INSERT ON grades
WHEN (SELECT deletedAt FROM students WHERE id = NEW.studentId) IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'student_deleted');
END;
--> statement-breakpoint

CREATE TRIGGER grades_active_student_update
BEFORE UPDATE ON grades
WHEN (SELECT deletedAt FROM students WHERE id = NEW.studentId) IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'student_deleted');
END;
