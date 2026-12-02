// Seed the database with a minimal starting set:
//   - reference data: departments, courses, subjects (so dropdowns aren't empty)
//   - ONE admin account (configurable via env)
//   - ONE teacher account
//   - ONE student account
// Everything else (attendance, exams, fees, notices, timetable, materials,
// assignments, notifications) is left empty for the admin to build out.
//
// Run with: node src/db/seed.js
const bcrypt = require('bcryptjs');
const { getDb } = require('./connection');
const { migrate } = require('./schema');

const AVATAR_COLORS = ['#6366f1', '#10b981', '#ec4899'];

function hash(pw) { return bcrypt.hashSync(pw, 10); }
function today() { return new Date().toISOString().slice(0, 10); }

function seed() {
  migrate();
  const db = getDb();

  const seedAll = db.transaction(() => {
    // ===== DEPARTMENTS (reference data, so admin dropdowns aren't empty) =====
    const deptStmt = db.prepare(`INSERT OR IGNORE INTO departments(code, name, hod_name, description) VALUES (?,?,?,?)`);
    const depts = [
      ['CSE', 'Computer Science & Engineering', null, 'Software, systems, AI and data science'],
      ['ECE', 'Electronics & Communication', null, 'VLSI, signals, embedded systems'],
      ['ME',  'Mechanical Engineering', null, 'Thermodynamics, design, manufacturing'],
      ['BBA', 'Business Administration', null, 'Management, finance, marketing'],
      ['BSC', 'Basic Sciences', null, 'Mathematics, physics, chemistry'],
    ];
    depts.forEach(d => deptStmt.run(...d));

    // ===== COURSES =====
    const courseStmt = db.prepare(`INSERT OR IGNORE INTO courses(code, name, department_id, duration_years, total_semesters, description) VALUES (?,?,?,?,?,?)`);
    const courses = [
      ['BTech-CSE', 'B.Tech — Computer Science & Engineering', 1, 4, 8, 'Four-year undergraduate engineering program in CSE'],
      ['BTech-ECE', 'B.Tech — Electronics & Communication', 2, 4, 8, 'Four-year undergraduate engineering program in ECE'],
      ['BTech-ME',  'B.Tech — Mechanical Engineering', 3, 4, 8, 'Four-year undergraduate engineering program in ME'],
      ['BCA', 'Bachelor of Computer Applications', 1, 3, 6, 'Three-year program in computer applications'],
      ['BBA', 'Bachelor of Business Administration', 4, 3, 6, 'Three-year management program'],
      ['MCA', 'Master of Computer Applications', 1, 2, 4, 'Two-year postgraduate program'],
    ];
    courses.forEach(c => courseStmt.run(...c));

    // ===== SUBJECTS =====
    const subjStmt = db.prepare(`INSERT OR IGNORE INTO subjects(code, name, department_id, credits, semester) VALUES (?,?,?,?,?)`);
    const subjects = [
      ['CS101', 'Programming in C', 1, 4, 1],
      ['CS102', 'Data Structures', 1, 4, 2],
      ['CS201', 'Object Oriented Programming', 1, 4, 3],
      ['CS202', 'Database Management Systems', 1, 4, 3],
      ['CS203', 'Operating Systems', 1, 3, 4],
      ['CS301', 'Computer Networks', 1, 3, 5],
      ['CS302', 'Software Engineering', 1, 3, 5],
      ['CS304', 'Artificial Intelligence', 1, 4, 6],
      ['CS305', 'Machine Learning', 1, 4, 7],
      ['EC101', 'Circuit Theory', 2, 4, 1],
      ['EC102', 'Digital Electronics', 2, 4, 2],
      ['EC201', 'Signals & Systems', 2, 4, 3],
      ['ME101', 'Engineering Mechanics', 3, 4, 1],
      ['ME102', 'Thermodynamics', 3, 4, 2],
      ['BA101', 'Principles of Management', 4, 3, 1],
      ['BA102', 'Financial Accounting', 4, 3, 2],
      ['MA101', 'Engineering Mathematics I', 5, 4, 1],
      ['PH101', 'Engineering Physics', 5, 3, 1],
    ];
    subjects.forEach(s => subjStmt.run(...s));

    // ===== ADMIN (1) =====
    const adminU = process.env.ADMIN_USERNAME || 'admin';
    const adminP = process.env.ADMIN_PASSWORD || 'admin123';
    const adminE = process.env.ADMIN_EMAIL || 'admin@college.edu';
    db.prepare(`INSERT OR IGNORE INTO users(username, email, password_hash, role, full_name, phone, avatar_color) VALUES (?,?,?,?,?,?,?)`)
      .run(adminU, adminE, hash(adminP), 'admin', 'System Administrator', null, AVATAR_COLORS[0]);

    // ===== TEACHER (1) =====
    const teacherUserStmt = db.prepare(`INSERT INTO users(username, email, password_hash, role, full_name, phone, avatar_color) VALUES (?,?,?,?,?,?,?)`);
    const teacherExt = db.prepare(`INSERT INTO teachers(user_id, employee_id, department_id, designation, qualification, specialization, join_date, salary, experience_years) VALUES (?,?,?,?,?,?,?,?,?)`);
    const tUser = teacherUserStmt.run('prof.sharma', 'prof.sharma@college.edu', hash('teacher123'), 'teacher', 'Prof. Arvind Sharma', null, AVATAR_COLORS[1]);
    teacherExt.run(tUser.lastInsertRowid, 'EMP1001', 1, 'Professor', 'Ph.D. Computer Science', 'Distributed Systems', today(), 0, 0);

    // ===== STUDENT (1) =====
    const studentUserStmt = db.prepare(`INSERT INTO users(username, email, password_hash, role, full_name, phone, avatar_color) VALUES (?,?,?,?,?,?,?)`);
    const studentStmt = db.prepare(`INSERT INTO students(user_id, roll_number, course_id, department_id, current_semester, current_section, admission_date, batch_year, status) VALUES (?,?,?,?,?,?,?,?,?)`);
    const sUser = studentUserStmt.run('aarav.sharma1', 'aarav.sharma1@student.college.edu', hash('student123'), 'student', 'Aarav Sharma', null, AVATAR_COLORS[2]);
    studentStmt.run(sUser.lastInsertRowid, 'CSE23A001', 1, 1, 1, 'A', today(), new Date().getFullYear(), 'active');

    // ===== ONE class, so the teacher/student have something to be linked to =====
    const cseCourseId = db.prepare('SELECT id FROM courses WHERE code=?').get('BTech-CSE').id;
    const teacherId = db.prepare('SELECT id FROM teachers WHERE employee_id=?').get('EMP1001').id;
    const classRes = db.prepare(`INSERT INTO classes(name, course_id, semester, section, class_teacher_id, room, academic_year, capacity) VALUES (?,?,?,?,?,?,?,?)`)
      .run('BTech-CSE Sem 1 — Section A', cseCourseId, 1, 'A', teacherId, 'A-101', '2026-2027', 60);

    // link the teacher to one subject in that class
    const cs101Id = db.prepare('SELECT id FROM subjects WHERE code=?').get('CS101').id;
    db.prepare(`INSERT INTO class_subjects(class_id, subject_id, teacher_id) VALUES (?,?,?)`)
      .run(classRes.lastInsertRowid, cs101Id, teacherId);

    // enroll the one student in that class
    const studentId = db.prepare('SELECT id FROM students WHERE roll_number=?').get('CSE23A001').id;
    db.prepare(`INSERT INTO class_students(class_id, student_id) VALUES (?,?)`)
      .run(classRes.lastInsertRowid, studentId);

    console.log('✓ Seed complete (minimal starter set).');
    console.log(`  - ${depts.length} departments, ${courses.length} courses, ${subjects.length} subjects`);
    console.log('  - 1 class (BTech-CSE Sem 1 — Section A)');
    console.log('  - 1 admin, 1 teacher, 1 student');
    console.log('');
    console.log('── Starter Accounts ──────────────────────');
    console.log('  Admin    → username: admin          password: admin123');
    console.log('  Teacher  → username: prof.sharma     password: teacher123');
    console.log('  Student  → username: aarav.sharma1   password: student123');
    console.log('──────────────────────────────────────────');
  });

  seedAll();
}

module.exports = { seed };
