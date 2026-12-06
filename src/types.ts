export type EducationLevel = 'SD' | 'SMP' | 'SMA';
export type ClassType = 'Group' | 'Private';
export type StudentStatus = 'Aktif' | 'Nonaktif';
export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Tanpa keterangan';
export type PaymentMethod = 'Tunai' | 'Transfer';
export type PaymentStatus = 'Lunas' | 'Belum Lunas' | 'Sebagian';

export interface Student {
  id: string;
  fullName: string;
  studentPhone: string;
  birthDate: string;
  educationLevel: EducationLevel;
  schoolName: string;
  homeAddress: string;
  parentName: string;
  parentWhatsapp: string;
  classType: ClassType;
  teachingLocation: string;
  joinedDate: string;
  status: StudentStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface CourseGroup {
  id: string;
  name: string;
  description: string;
  studentIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Schedule {
  id: string;
  title: string;
  classType: ClassType;
  groupId: string;
  studentId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  location: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Attendance {
  id: string;
  studentId: string;
  scheduleId: string;
  attendanceDate: string;
  status: AttendanceStatus;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Payment {
  id: string;
  studentId: string;
  transactionDate: string;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  packageName: string;
  periodLabel: string;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DashboardData {
  students: Student[];
  groups: CourseGroup[];
  schedules: Schedule[];
  attendance: Attendance[];
  payments: Payment[];
}
