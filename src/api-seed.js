const faculties = [
  { id: 'CNTT', name: 'Công nghệ thông tin' },
  { id: 'HTTT', name: 'Hệ thống thông tin' },
  { id: 'DTVT', name: 'Điện tử – Viễn thông' },
  { id: 'TTDPT', name: 'Truyền thông đa phương tiện' },
];

const classes = [
  ['CNTT-01', 'CNTT K22A', 'CNTT', 'K22'],
  ['CNTT-02', 'CNTT K22B', 'CNTT', 'K22'],
  ['CNTT-05', 'CNTT K22E', 'CNTT', 'K22'],
  ['CNTT-06', 'CNTT K23A', 'CNTT', 'K23'],
  ['HTTT-01', 'HTTT K22A', 'HTTT', 'K22'],
  ['HTTT-02', 'HTTT K23A', 'HTTT', 'K23'],
  ['DTVT-01', 'ĐTVT K22A', 'DTVT', 'K22'],
  ['DTVT-02', 'ĐTVT K23A', 'DTVT', 'K23'],
  ['TTDPT-01', 'TTĐPT K22A', 'TTDPT', 'K22'],
  ['TTDPT-02', 'TTĐPT K23A', 'TTDPT', 'K23'],
].map(([id, name, facultyId, cohort]) => ({ id, name, facultyId, cohort }));

const students = [
  ['Nguyễn Văn An', 'Nam', 'CNTT-01', 'Thái Nguyên'],
  ['Trần Thị Mai', 'Nữ', 'CNTT-02', 'Bắc Ninh'],
  ['Lê Hoàng Nam', 'Nam', 'HTTT-01', 'Hà Nội'],
  ['Hoàng Ngọc Sơn', 'Nam', 'CNTT-05', 'Thái Nguyên'],
  ['Phạm Minh Châu', 'Nữ', 'CNTT-01', 'Lạng Sơn'],
  ['Vũ Đức Huy', 'Nam', 'CNTT-01', 'Phú Thọ'],
  ['Đỗ Khánh Linh', 'Nữ', 'CNTT-02', 'Hà Nội'],
  ['Bùi Tuấn Kiệt', 'Nam', 'CNTT-02', 'Cao Bằng'],
  ['Đặng Bảo Ngọc', 'Nữ', 'CNTT-05', 'Thái Nguyên'],
  ['Nguyễn Hải Đăng', 'Nam', 'CNTT-06', 'Tuyên Quang'],
  ['Trịnh Minh Anh', 'Nữ', 'HTTT-01', 'Bắc Ninh'],
  ['Phan Quang Khải', 'Nam', 'HTTT-01', 'Quảng Ninh'],
  ['Lý Phương Thảo', 'Nữ', 'HTTT-02', 'Lạng Sơn'],
  ['Vương Nhật Quang', 'Nam', 'HTTT-02', 'Lào Cai'],
  ['Dương Thu Hà', 'Nữ', 'DTVT-01', 'Thái Nguyên'],
  ['Ngô Thành Đạt', 'Nam', 'DTVT-01', 'Hà Nội'],
  ['Hà Ngọc Diệp', 'Nữ', 'DTVT-02', 'Phú Thọ'],
  ['Nguyễn Quốc Bảo', 'Nam', 'DTVT-02', 'Thái Nguyên'],
  ['Trần Thanh Tâm', 'Nữ', 'TTDPT-01', 'Cao Bằng'],
  ['Lê Gia Huy', 'Nam', 'TTDPT-01', 'Lạng Sơn'],
  ['Phạm Yến Nhi', 'Nữ', 'TTDPT-02', 'Hải Phòng'],
  ['Đỗ Văn Dũng', 'Nam', 'TTDPT-02', 'Bắc Ninh'],
  ['Nguyễn Thảo Vy', 'Nữ', 'CNTT-01', 'Thái Nguyên'],
  ['Hoàng Anh Duy', 'Nam', 'CNTT-02', 'Tuyên Quang'],
  ['Vũ Hương Giang', 'Nữ', 'CNTT-05', 'Quảng Ninh'],
  ['Chu Đức Anh', 'Nam', 'CNTT-06', 'Hà Nội'],
  ['Bùi Hải Yến', 'Nữ', 'CNTT-06', 'Phú Thọ'],
  ['Nguyễn Hữu Long', 'Nam', 'HTTT-02', 'Thái Nguyên'],
  ['Đinh Ngọc Hân', 'Nữ', 'DTVT-01', 'Tuyên Quang'],
  ['Trương Hoàng Phúc', 'Nam', 'DTVT-02', 'Hà Nội'],
  ['Võ Minh Thư', 'Nữ', 'TTDPT-01', 'Lào Cai'],
  ['Cao Tuấn Minh', 'Nam', 'TTDPT-02', 'Thái Nguyên'],
  ['Phan Hải Linh', 'Nữ', 'CNTT-01', 'Bắc Ninh'],
  ['Lê Bảo Khánh', 'Nam', 'CNTT-02', 'Cao Bằng'],
  ['Nguyễn Thu Trang', 'Nữ', 'HTTT-01', 'Hà Nội'],
  ['Trần Tuấn Vũ', 'Nam', 'CNTT-06', 'Phú Thọ'],
].map(([name, gender, classId, address], index) => {
  const number = String(index + 1).padStart(3, '0');
  const dob = new Date(Date.UTC(index % 4 === 0 ? 2003 : 2004 + (index % 2), index % 12, 2 + ((index * 3) % 25)));
  const createdAt = new Date(Date.UTC(2026, 10, 3 + (index % 23), 2 + (index % 7), index));
  const status = [5, 13, 30].includes(index) ? 'paused' :
    [8, 15, 27, 35].includes(index) ? 'graduated' : 'active';
  return {
    id: `SV${number}`,
    name,
    dob: dob.toISOString().slice(0, 10),
    gender,
    email: `sv${number}@example.edu.vn`,
    address,
    classId,
    status,
    createdAt: createdAt.toISOString(),
  };
});

const subjects = [
  ['CLOUD', 'Điện toán đám mây', 3],
  ['CSDL', 'Cơ sở dữ liệu', 3],
  ['WEB', 'Lập trình Web', 3],
  ['MMT', 'Mạng máy tính', 3],
  ['CTDL', 'Cấu trúc dữ liệu và giải thuật', 4],
  ['ATTT', 'An toàn thông tin', 3],
  ['PTTK', 'Phân tích và thiết kế hệ thống', 3],
  ['TKDH', 'Thiết kế đồ họa', 3],
].map(([id, name, credits]) => ({ id, name, credits }));

const semesters = ['HK1 · 2025–2026', 'HK2 · 2025–2026'];
const grades = [
  ['SV001', 'CSDL', 0, 8.5], ['SV001', 'CTDL', 0, 8.0], ['SV001', 'CLOUD', 1, 9.3], ['SV001', 'WEB', 1, 8.7],
  ['SV002', 'CSDL', 0, 9.0], ['SV002', 'CLOUD', 1, 8.6], ['SV002', 'WEB', 1, 9.4],
  ['SV003', 'CSDL', 0, 8.4], ['SV003', 'PTTK', 1, 9.1], ['SV003', 'WEB', 1, 8.8],
  ['SV004', 'CTDL', 0, 8.1], ['SV004', 'CLOUD', 1, 9.2],
  ['SV005', 'CSDL', 0, 8.3], ['SV005', 'CLOUD', 1, 8.7], ['SV005', 'MMT', 1, 7.5],
  ['SV006', 'CSDL', 0, 6.2], ['SV006', 'CTDL', 0, 5.4],
  ['SV007', 'CSDL', 0, 9.4], ['SV007', 'WEB', 1, 9.0], ['SV007', 'CLOUD', 1, 8.8],
  ['SV008', 'CSDL', 0, 7.8], ['SV008', 'MMT', 1, 7.4],
  ['SV009', 'MMT', 1, 7.8], ['SV010', 'CSDL', 0, 8.2], ['SV011', 'PTTK', 1, 8.1],
  ['SV012', 'PTTK', 1, 7.7], ['SV014', 'CSDL', 0, 8.6], ['SV015', 'MMT', 1, 8.4],
  ['SV016', 'MMT', 1, 9.0], ['SV017', 'MMT', 1, 7.5], ['SV018', 'MMT', 1, 8.2],
  ['SV019', 'TKDH', 1, 9.5], ['SV020', 'TKDH', 1, 8.8], ['SV021', 'TKDH', 1, 8.4],
  ['SV023', 'CLOUD', 1, 8.8], ['SV024', 'WEB', 1, 7.8], ['SV028', 'PTTK', 1, 8.6],
  ['SV033', 'ATTT', 1, 9.1], ['SV034', 'ATTT', 1, 8.4], ['SV035', 'PTTK', 1, 8.2],
].map(([studentId, subjectId, semesterIndex, score], index) => ({
  id: `KQ${String(index + 1).padStart(3, '0')}`,
  studentId, subjectId, semester: semesters[semesterIndex], score,
}));

const activity = [
  { id: 'NK001', username: 'admin', action: 'Thêm mới', entity: 'students', detail: 'Thêm hồ sơ Nguyễn Văn An (SV001)', createdAt: '2026-11-27T03:25:00.000Z' },
  { id: 'NK002', username: 'canbo', action: 'Cập nhật', entity: 'classes', detail: 'Cập nhật thông tin lớp CNTT K22A', createdAt: '2026-11-28T06:35:00.000Z' },
  { id: 'NK003', username: 'giangvien', action: 'Cập nhật', entity: 'grades', detail: 'Cập nhật điểm Điện toán đám mây cho SV001', createdAt: '2026-11-29T03:15:00.000Z' },
  { id: 'NK004', username: 'sinhvien', action: 'Đăng nhập', entity: 'session', detail: 'Đăng nhập vào hệ thống', createdAt: '2026-11-29T06:22:00.000Z' },
  { id: 'NK005', username: 'canbo', action: 'Cập nhật', entity: 'students', detail: 'Cập nhật hồ sơ Trần Thị Mai (SV002)', createdAt: '2026-11-30T07:45:00.000Z' },
];

export const demoData = { students, faculties, classes, subjects, grades, activity };
