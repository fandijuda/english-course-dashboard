import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, getDocs, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import {
  BarChart3, BookOpenCheck, CalendarDays, DatabaseBackup, Download, FileSpreadsheet,
  GraduationCap, LayoutDashboard, LogOut, Pencil, Plus, Printer, Save, Search,
  Trash2, Upload, UserCheck, Users, WalletCards, X,
} from 'lucide-react';
import { auth, db, isFirebaseConfigured } from './lib/firebase';
import type {
  Attendance, AttendanceStatus, ClassType, CourseGroup, DashboardData, EducationLevel,
  Payment, PaymentMethod, PaymentStatus, Schedule, Student, StudentStatus,
} from './types';

type Tab = 'dashboard' | 'students' | 'classes' | 'schedules' | 'attendance' | 'payments' | 'reports' | 'backup';
type CollectionName = 'students' | 'groups' | 'schedules' | 'attendance' | 'payments';

const emptyData: DashboardData = { students: [], groups: [], schedules: [], attendance: [], payments: [] };
const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { id: 'students', label: 'Siswa', icon: <GraduationCap size={18} /> },
  { id: 'classes', label: 'Kelas', icon: <Users size={18} /> },
  { id: 'schedules', label: 'Jadwal', icon: <CalendarDays size={18} /> },
  { id: 'attendance', label: 'Absensi', icon: <UserCheck size={18} /> },
  { id: 'payments', label: 'Pembayaran', icon: <WalletCards size={18} /> },
  { id: 'reports', label: 'Laporan', icon: <BarChart3 size={18} /> },
  { id: 'backup', label: 'Backup', icon: <DatabaseBackup size={18} /> },
];

function localIsoDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function formatMoney(value: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value || 0);
}
function formatDate(value?: string) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
}
function paymentStatus(amountDue: number, amountPaid: number): PaymentStatus {
  if (amountDue > 0 && amountPaid >= amountDue) return 'Lunas';
  if (amountPaid > 0) return 'Sebagian';
  return 'Belum Lunas';
}
function statusBadge(status: string) {
  const color = status === 'Aktif' || status === 'Lunas' || status === 'Hadir'
    ? 'bg-[#2E7D5B]/10 text-[#2E7D5B]'
    : status === 'Sebagian' || status === 'Izin'
      ? 'bg-amber-50 text-amber-700'
      : status === 'Sakit'
        ? 'bg-sky-50 text-sky-700'
        : 'bg-rose-50 text-rose-700';
  return <span className={`badge ${color}`}>{status}</span>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}
function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
      <BookOpenCheck className="mx-auto mb-3 text-[#2E7D5B]" size={30} />
      <p className="font-bold text-slate-800">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>
    </div>
  );
}
function SectionHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>
      {action}
    </div>
  );
}

const studentInitial = {
  fullName: '', studentPhone: '', birthDate: '', educationLevel: 'SD' as EducationLevel,
  schoolName: '', homeAddress: '', parentName: '', parentWhatsapp: '',
  classType: 'Group' as ClassType, teachingLocation: '', joinedDate: localIsoDate(), status: 'Aktif' as StudentStatus,
};
const groupInitial = { name: '', description: '' };
const scheduleInitial = {
  title: '', classType: 'Group' as ClassType, groupId: '', studentId: '',
  dayOfWeek: new Date().getDay(), startTime: '16:00', endTime: '17:00', location: '', notes: '',
};
const attendanceInitial = {
  studentId: '', scheduleId: '', attendanceDate: localIsoDate(), status: 'Hadir' as AttendanceStatus, notes: '',
};
const paymentInitial = {
  studentId: '', transactionDate: localIsoDate(), dueDate: '', amountDue: '', amountPaid: '',
  packageName: '', periodLabel: '', paymentMethod: 'Tunai' as PaymentMethod, notes: '',
};

async function fetchCollection<T>(name: CollectionName): Promise<T[]> {
  const snapshot = await getDocs(collection(db!, name));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as T[];
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<Tab>('dashboard');

  const loadData = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setError('');
    try {
      const [students, groups, schedules, attendance, payments] = await Promise.all([
        fetchCollection<Student>('students'),
        fetchCollection<CourseGroup>('groups'),
        fetchCollection<Schedule>('schedules'),
        fetchCollection<Attendance>('attendance'),
        fetchCollection<Payment>('payments'),
      ]);
      setData({
        students: students.map((s) => ({ ...studentInitial, ...s })).sort((a, b) => a.fullName.localeCompare(b.fullName)),
        groups: groups.map((g) => ({ ...g, description: g.description ?? '', studentIds: Array.isArray(g.studentIds) ? g.studentIds : [] })).sort((a, b) => a.name.localeCompare(b.name)),
        schedules: schedules.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)),
        attendance: attendance.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate)),
        payments: payments.map((p) => ({ ...p, amountDue: Number(p.amountDue || 0), amountPaid: Number(p.amountPaid || 0) })).sort((a, b) => b.transactionDate.localeCompare(a.transactionDate)),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      setError(`Data belum bisa dimuat: ${message}. Pastikan Firestore sudah dibuat, rules sudah di-deploy, dan email login sama dengan email admin di firestore.rules.`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth) { setAuthLoading(false); return; }
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
  }, []);

  useEffect(() => {
    if (user) void loadData();
    else setData(emptyData);
  }, [user, loadData]);

  if (!isFirebaseConfigured || !auth || !db) return <SetupPage />;
  if (authLoading) return <CenteredMessage text="Memeriksa sesi login…" />;
  if (!user) return <LoginPage />;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="no-print hidden bg-[#1E4D38] text-white lg:flex lg:flex-col">
        <div className="border-b border-white/10 p-6">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#FFD75E] text-[#1E4D38]"><GraduationCap /></div>
            <div><p className="font-extrabold leading-tight">INDRI CLASS<span className="text-[#FFD75E]">.</span></p><p className="text-xs text-slate-400">English Learning • Baubau</p></div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-4">
          {tabs.map((item) => (
            <button key={item.id} onClick={() => setTab(item.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${tab === item.id ? 'bg-[#2E7D5B] text-white' : 'text-slate-300 hover:bg-white/10'}`}>
              {item.icon}{item.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-xs text-slate-400">{user.email}</p>
          <button className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-white" onClick={() => void signOut(auth!)}>
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2 font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[#2E7D5B] text-white"><GraduationCap size={19} /></span>INDRI CLASS<span className="text-[#2E7D5B]">.</span></div>
            <button className="icon-btn" aria-label="Logout" onClick={() => void signOut(auth!)}><LogOut size={18} /></button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3">
            {tabs.map((item) => (
              <button key={item.id} onClick={() => setTab(item.id)} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold ${tab === item.id ? 'bg-[#2E7D5B] text-white' : 'bg-slate-100 text-slate-600'}`}>
                {item.icon}{item.label}
              </button>
            ))}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
          {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">{error}</div>}
          {notice && <div className="no-print mb-5 flex items-center justify-between rounded-xl border border-[#B7C9A3] bg-[#B7C9A3]/25 p-4 text-sm font-medium text-[#1E4D38]"><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={() => setNotice('')}><X size={17} /></button></div>}
          {loading ? <CenteredMessage text="Memuat data dari Firestore…" /> : (
            <>
              {tab === 'dashboard' && <Dashboard data={data} go={setTab} />}
              {tab === 'students' && <Students data={data} reload={loadData} notify={setNotice} setError={setError} />}
              {tab === 'classes' && <Classes data={data} reload={loadData} notify={setNotice} setError={setError} />}
              {tab === 'schedules' && <Schedules data={data} reload={loadData} notify={setNotice} setError={setError} />}
              {tab === 'attendance' && <AttendancePage data={data} reload={loadData} notify={setNotice} setError={setError} />}
              {tab === 'payments' && <Payments data={data} reload={loadData} notify={setNotice} setError={setError} />}
              {tab === 'reports' && <Reports data={data} />}
              {tab === 'backup' && <Backup data={data} reload={loadData} notify={setNotice} setError={setError} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function CenteredMessage({ text }: { text: string }) {
  return <div className="grid min-h-[50vh] place-items-center p-6 text-slate-500">{text}</div>;
}

function SetupPage() {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <section className="card w-full max-w-2xl p-6 sm:p-8">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-[#2E7D5B] text-white"><GraduationCap /></div>
        <h1 className="text-2xl font-extrabold">Setup Firebase belum lengkap</h1>
        <p className="mt-2 text-slate-600">Dashboard belum terhubung ke Firebase. Isi file <code>.env</code> dari Firebase Console &gt; Project settings &gt; Your apps &gt; Web app, lalu build/deploy ulang:</p>
        <pre className="mt-5 overflow-x-auto rounded-xl bg-[#1E4D38] p-4 text-sm text-slate-100">VITE_FIREBASE_API_KEY=...{'\n'}VITE_FIREBASE_AUTH_DOMAIN=...{'\n'}VITE_FIREBASE_PROJECT_ID=...{'\n'}VITE_FIREBASE_STORAGE_BUCKET=...{'\n'}VITE_FIREBASE_MESSAGING_SENDER_ID=...{'\n'}VITE_FIREBASE_APP_ID=...</pre>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-slate-600">
          <li>Aktifkan Authentication Email/Password dan buat user admin.</li>
          <li>Buat Firestore Database mode production.</li>
          <li>Ganti email admin di <code>firestore.rules</code>, lalu deploy rules.</li>
          <li>Deploy Hosting dan buka URL <code>web.app</code> atau <code>firebaseapp.com</code>.</li>
        </ol>
        <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Firebase web config bukan password, tetapi file <code>.env</code> tetap jangan di-commit.</p>
      </section>
    </main>
  );
}

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) return;
    setBusy(true); setMessage('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setMessage('Login gagal. Periksa email dan password admin.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(circle_at_top_left,#FFD75E59,transparent_38%),#FBF8EF] p-4">
      <form onSubmit={submit} className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-[#2E7D5B] text-white"><GraduationCap /></div>
        <p className="font-extrabold text-[#2E7D5B]">INDRI CLASS<span className="text-[#2E7D5B]">.</span></p>
        <p className="text-xs font-semibold text-slate-400">English Learning — Learning Made Personal</p>
        <h1 className="mt-3 text-2xl font-extrabold">Login Administrator</h1>
        <p className="mt-1 text-sm text-slate-500">Dashboard khusus pemilik INDRI CLASS, Baubau — dibimbing langsung oleh Ms. Indri.</p>
        <div className="mt-6 space-y-4">
          <Field label="Email"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        </div>
        {message && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{message}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>{busy ? 'Memproses…' : 'Masuk Dashboard'}</button>
        <p className="mt-4 text-center text-xs text-slate-400">Tidak ada pendaftaran publik. Akun admin dibuat manual di Firebase Console.</p>
      </form>
    </main>
  );
}

function Dashboard({ data, go }: { data: DashboardData; go: (tab: Tab) => void }) {
  const today = localIsoDate();
  const month = today.slice(0, 7);
  const activeStudents = data.students.filter((s) => s.status === 'Aktif');
  const todaySchedules = data.schedules.filter((s) => s.dayOfWeek === new Date().getDay()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const income = data.payments.filter((p) => p.transactionDate.startsWith(month)).reduce((sum, p) => sum + Number(p.amountPaid), 0);
  const arrears = data.payments.filter((p) => p.status !== 'Lunas' && Number(p.amountDue) > Number(p.amountPaid));
  const arrearsTotal = arrears.reduce((sum, p) => sum + Number(p.amountDue) - Number(p.amountPaid), 0);
  const dueSoon = arrears.filter((p) => {
    if (!p.dueDate) return false;
    const diff = (new Date(`${p.dueDate}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000;
    return diff <= 7;
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const monthAttendance = data.attendance.filter((a) => a.attendanceDate.startsWith(month));
  const present = monthAttendance.filter((a) => a.status === 'Hadir').length;
  const studentName = (id: string) => data.students.find((s) => s.id === id)?.fullName ?? 'Siswa terhapus';
  const scheduleOwner = (s: Schedule) => s.classType === 'Group'
    ? data.groups.find((g) => g.id === s.groupId)?.name ?? 'Grup'
    : studentName(s.studentId);

  const cards = [
    { label: 'Siswa aktif', value: String(activeStudents.length), hint: `${data.students.length} total siswa`, tab: 'students' as Tab },
    { label: 'Jadwal hari ini', value: String(todaySchedules.length), hint: days[new Date().getDay()], tab: 'schedules' as Tab },
    { label: 'Pemasukan bulan ini', value: formatMoney(income), hint: 'Dari pembayaran tercatat', tab: 'payments' as Tab },
    { label: 'Tunggakan', value: formatMoney(arrearsTotal), hint: `${arrears.length} pembayaran belum lunas`, tab: 'payments' as Tab },
    { label: 'Kehadiran bulan ini', value: monthAttendance.length ? `${Math.round((present / monthAttendance.length) * 100)}%` : '-', hint: `${present} hadir dari ${monthAttendance.length} catatan`, tab: 'attendance' as Tab },
  ];

  return (
    <>
      <SectionHeader title="Dashboard" subtitle="Ringkasan operasional kursus hari ini." />
      <div className="mb-5 grid gap-3 rounded-xl border border-[#B7C9A3] bg-[#B7C9A3]/25 p-4 sm:grid-cols-3">
        {[
          { title: 'Growth', text: 'Tumbuh selangkah demi selangkah.' },
          { title: 'Confidence', text: 'Berani bicara tanpa takut salah.' },
          { title: 'Personal Learning', text: 'Belajar yang personal, sesuai anak.' },
        ].map((item) => (
          <div key={item.title}><p className="font-extrabold text-[#1E4D38]">{item.title}</p><p className="text-sm text-slate-600">{item.text}</p></div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <button key={card.label} onClick={() => go(card.tab)} className="card p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md">
            <p className="text-sm font-semibold text-slate-500">{card.label}</p>
            <p className="mt-2 break-words text-2xl font-extrabold text-slate-900">{card.value}</p>
            <p className="mt-1 text-xs text-slate-400">{card.hint}</p>
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Pengingat mengajar hari ini</h3>
          {todaySchedules.length === 0 ? <EmptyState title="Tidak ada jadwal hari ini" text="Tambahkan jadwal grup atau privat dari menu Jadwal." /> : (
            <div className="space-y-3">{todaySchedules.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                <div><p className="font-bold">{s.title}</p><p className="text-sm text-slate-500">{s.classType} • {scheduleOwner(s)}{s.location ? ` • ${s.location}` : ''}</p></div>
                <span className="shrink-0 rounded-lg bg-[#FFD75E]/25 px-3 py-2 text-sm font-bold text-[#2E7D5B]">{s.startTime}–{s.endTime}</span>
              </div>
            ))}</div>
          )}
        </section>
        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Jatuh tempo & tunggakan</h3>
          {dueSoon.length === 0 ? <EmptyState title="Tidak ada pengingat mendesak" text="Pembayaran yang jatuh tempo dalam 7 hari atau sudah lewat akan tampil di sini." /> : (
            <div className="space-y-3">{dueSoon.slice(0, 8).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-4">
                <div><p className="font-bold">{studentName(p.studentId)}</p><p className="text-sm text-slate-600">Jatuh tempo {formatDate(p.dueDate)} • {p.packageName || p.periodLabel || 'Pembayaran kursus'}</p></div>
                <span className="shrink-0 font-extrabold text-rose-700">{formatMoney(Number(p.amountDue) - Number(p.amountPaid))}</span>
              </div>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}

interface PageProps {
  data: DashboardData;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  setError: (message: string) => void;
}

async function mutate(action: () => Promise<void>, props: PageProps, success: string) {
  props.setError('');
  try {
    await action();
    props.notify(success);
    await props.reload();
    return true;
  } catch (err) {
    props.setError(err instanceof Error ? err.message : 'Operasi gagal.');
    return false;
  }
}

async function saveDocument(name: CollectionName, id: string | null, payload: Record<string, unknown>) {
  const now = new Date().toISOString();
  if (id) await updateDoc(doc(db!, name, id), { ...payload, updatedAt: now });
  else await addDoc(collection(db!, name), { ...payload, createdAt: now, updatedAt: now });
}

function Students(props: PageProps) {
  const [form, setForm] = useState(studentInitial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Semua');
  const [classType, setClassType] = useState('Semua');
  const [level, setLevel] = useState('Semua');
  const [selected, setSelected] = useState<Student | null>(null);

  const filtered = props.data.students.filter((s) =>
    (status === 'Semua' || s.status === status) &&
    (classType === 'Semua' || s.classType === classType) &&
    (level === 'Semua' || s.educationLevel === level) &&
    `${s.fullName} ${s.schoolName} ${s.parentName}`.toLowerCase().includes(search.toLowerCase()),
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await mutate(() => saveDocument('students', editingId, { ...form, fullName: form.fullName.trim() }), props, editingId ? 'Data siswa diperbarui.' : 'Siswa berhasil ditambahkan.');
    if (ok) { setForm(studentInitial); setEditingId(null); setShowForm(false); }
  }

  function edit(student: Student) {
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = student;
    setEditingId(student.id);
    setForm({ ...studentInitial, ...rest });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteStudent(student: Student) {
    if (!confirm(`Hapus permanen ${student.fullName}? Jadwal, absensi, dan pembayaran terkait ikut dihapus.`)) return;
    await mutate(async () => {
      const batch = writeBatch(db!);
      props.data.attendance.filter((a) => a.studentId === student.id).forEach((a) => batch.delete(doc(db!, 'attendance', a.id)));
      props.data.payments.filter((p) => p.studentId === student.id).forEach((p) => batch.delete(doc(db!, 'payments', p.id)));
      props.data.schedules.filter((s) => s.studentId === student.id).forEach((s) => batch.delete(doc(db!, 'schedules', s.id)));
      props.data.groups.filter((g) => g.studentIds.includes(student.id)).forEach((g) => batch.update(doc(db!, 'groups', g.id), { studentIds: g.studentIds.filter((id) => id !== student.id), updatedAt: new Date().toISOString() }));
      batch.delete(doc(db!, 'students', student.id));
      await batch.commit();
    }, props, 'Siswa dan data terkait dihapus.');
  }

  return (
    <>
      <SectionHeader title="Siswa" subtitle="Kelola siswa SD-SMA untuk Group Class dan Private Class." action={<button className="btn-primary" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(studentInitial); }}><Plus size={18} /> Tambah Siswa</button>} />
      {showForm && (
        <form onSubmit={submit} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
          <Field label="Nama lengkap *"><input className="input" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Telepon siswa"><input className="input" value={form.studentPhone} onChange={(e) => setForm({ ...form, studentPhone: e.target.value })} /></Field>
          <Field label="Tanggal lahir"><input className="input" type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} /></Field>
          <Field label="Jenjang"><select className="input" value={form.educationLevel} onChange={(e) => setForm({ ...form, educationLevel: e.target.value as EducationLevel })}><option>SD</option><option>SMP</option><option>SMA</option></select></Field>
          <Field label="Nama sekolah"><input className="input" value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} /></Field>
          <Field label="Jenis kelas"><select className="input" value={form.classType} onChange={(e) => setForm({ ...form, classType: e.target.value as ClassType })}><option value="Group">Group Class</option><option value="Private">Private Class</option></select></Field>
          <Field label="Nama orang tua/wali"><input className="input" value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} /></Field>
          <Field label="WhatsApp orang tua"><input className="input" placeholder="08…" value={form.parentWhatsapp} onChange={(e) => setForm({ ...form, parentWhatsapp: e.target.value })} /></Field>
          <Field label="Tanggal bergabung"><input className="input" type="date" required value={form.joinedDate} onChange={(e) => setForm({ ...form, joinedDate: e.target.value })} /></Field>
          <Field label="Status"><select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}><option>Aktif</option><option>Nonaktif</option></select></Field>
          <Field label="Alamat rumah"><textarea className="input" rows={2} value={form.homeAddress} onChange={(e) => setForm({ ...form, homeAddress: e.target.value })} /></Field>
          {form.classType === 'Private' && <Field label="Alamat lokasi mengajar privat"><textarea className="input" rows={2} value={form.teachingLocation} onChange={(e) => setForm({ ...form, teachingLocation: e.target.value })} /></Field>}
          <div className="flex items-end gap-2"><button className="btn-primary"><Save size={17} /> {editingId ? 'Simpan Perubahan' : 'Simpan Siswa'}</button><button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Batal</button></div>
        </form>
      )}

      <section className="card p-5">
        <div className="mb-4 grid gap-3 md:grid-cols-[1fr_160px_160px_140px]">
          <div className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10" placeholder="Cari nama, sekolah, orang tua…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option>Semua</option><option>Aktif</option><option>Nonaktif</option></select>
          <select className="input" value={classType} onChange={(e) => setClassType(e.target.value)}><option>Semua</option><option>Group</option><option>Private</option></select>
          <select className="input" value={level} onChange={(e) => setLevel(e.target.value)}><option>Semua</option><option>SD</option><option>SMP</option><option>SMA</option></select>
        </div>
        {filtered.length === 0 ? <EmptyState title="Belum ada siswa yang cocok" text="Tambahkan siswa pertama atau ubah filter pencarian." /> : (
          <div className="table-wrap"><table><thead><tr><th>Siswa</th><th>Jenjang / Sekolah</th><th>Kelas</th><th>Orang tua</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>{filtered.map((s) => (
              <tr key={s.id}>
                <td><button className="font-bold text-[#2E7D5B] hover:underline" onClick={() => setSelected(s)}>{s.fullName}</button><p className="text-xs text-slate-400">Bergabung {formatDate(s.joinedDate)}</p></td>
                <td>{s.educationLevel}<p className="text-xs text-slate-400">{s.schoolName || '-'}</p></td>
                <td>{s.classType}</td>
                <td>{s.parentName || '-'}<p className="text-xs text-slate-400">{s.parentWhatsapp}</p></td>
                <td>{statusBadge(s.status)}</td>
                <td><div className="flex gap-2">
                  <button className="icon-btn" title="Edit" onClick={() => edit(s)}><Pencil size={16} /></button>
                  <button className="btn-secondary !px-3 !py-2 text-xs" onClick={() => void mutate(() => updateDoc(doc(db!, 'students', s.id), { status: s.status === 'Aktif' ? 'Nonaktif' : 'Aktif', updatedAt: new Date().toISOString() }), props, s.status === 'Aktif' ? 'Siswa diarsipkan sebagai Nonaktif.' : 'Siswa diaktifkan kembali.')}>{s.status === 'Aktif' ? 'Arsipkan' : 'Aktifkan'}</button>
                  <button className="icon-btn !text-rose-600" title="Hapus" onClick={() => void deleteStudent(s)}><Trash2 size={16} /></button>
                </div></td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#1E4D38]/50 p-4" onClick={() => setSelected(null)}>
          <section className="card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between"><div><h3 className="text-xl font-extrabold">{selected.fullName}</h3><p className="text-sm text-slate-500">{selected.educationLevel} • {selected.classType} Class</p></div><button className="icon-btn" onClick={() => setSelected(null)}><X size={17} /></button></div>
            <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-3 text-sm">
              <dt className="font-semibold text-slate-500">Telepon siswa</dt><dd>{selected.studentPhone || '-'}</dd>
              <dt className="font-semibold text-slate-500">Tanggal lahir</dt><dd>{formatDate(selected.birthDate)}</dd>
              <dt className="font-semibold text-slate-500">Sekolah</dt><dd>{selected.schoolName || '-'}</dd>
              <dt className="font-semibold text-slate-500">Alamat rumah</dt><dd>{selected.homeAddress || '-'}</dd>
              <dt className="font-semibold text-slate-500">Orang tua/wali</dt><dd>{selected.parentName || '-'}</dd>
              <dt className="font-semibold text-slate-500">WA orang tua</dt><dd>{selected.parentWhatsapp || '-'}</dd>
              {selected.classType === 'Private' && <><dt className="font-semibold text-slate-500">Lokasi mengajar</dt><dd>{selected.teachingLocation || '-'}</dd></>}
              <dt className="font-semibold text-slate-500">Bergabung</dt><dd>{formatDate(selected.joinedDate)}</dd>
              <dt className="font-semibold text-slate-500">Status</dt><dd>{statusBadge(selected.status)}</dd>
            </dl>
          </section>
        </div>
      )}
    </>
  );
}

function Classes(props: PageProps) {
  const [form, setForm] = useState(groupInitial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [memberGroupId, setMemberGroupId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const groupStudents = props.data.students.filter((s) => s.classType === 'Group' && s.status === 'Aktif');
  const privateStudents = props.data.students.filter((s) => s.classType === 'Private');

  async function submit(event: FormEvent) {
    event.preventDefault();
    const existing = props.data.groups.find((g) => g.id === editingId);
    const ok = await mutate(
      () => saveDocument('groups', editingId, { name: form.name.trim(), description: form.description, studentIds: existing?.studentIds ?? [] }),
      props, editingId ? 'Grup diperbarui.' : 'Grup berhasil dibuat.',
    );
    if (ok) { setForm(groupInitial); setEditingId(null); }
  }

  async function deleteGroup(group: CourseGroup) {
    if (!confirm(`Hapus grup ${group.name}? Jadwal grup ini ikut dihapus.`)) return;
    await mutate(async () => {
      const batch = writeBatch(db!);
      props.data.schedules.filter((s) => s.groupId === group.id).forEach((s) => batch.delete(doc(db!, 'schedules', s.id)));
      batch.delete(doc(db!, 'groups', group.id));
      await batch.commit();
    }, props, 'Grup dihapus.');
  }

  return (
    <>
      <SectionHeader title="Kelas" subtitle="Atur Group Class dan lihat siswa Private Class." />
      <p className="mb-5 rounded-xl border border-[#B7C9A3] bg-[#B7C9A3]/25 p-4 text-sm text-slate-700"><span className="font-extrabold text-[#1E4D38]">Home Class:</span> guru datang ke rumah siswa — dikelola sebagai Private Class, isi lokasi mengajar dengan alamat rumah siswa.</p>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Group Class</h3>
          <form onSubmit={submit} className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Nama grup *"><input className="input" required placeholder="Sore / Malam" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Keterangan"><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="flex items-end"><button className="btn-primary"><Plus size={17} /> {editingId ? 'Simpan' : 'Buat Grup'}</button></div>
          </form>
          {props.data.groups.length === 0 ? <EmptyState title="Belum ada grup" text="Buat grup seperti Sore atau Malam, lalu tambahkan siswa Group Class." /> : (
            <div className="space-y-3">{props.data.groups.map((g) => (
              <div key={g.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-extrabold">{g.name}</p><p className="text-sm text-slate-500">{g.description || 'Tanpa keterangan'} • {g.studentIds.length} siswa</p></div>
                  <div className="flex gap-2">
                    <button className="icon-btn" title="Edit grup" onClick={() => { setEditingId(g.id); setForm({ name: g.name, description: g.description }); }}><Pencil size={16} /></button>
                    <button className="icon-btn !text-rose-600" title="Hapus grup" onClick={() => void deleteGroup(g)}><Trash2 size={16} /></button>
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-600">{g.studentIds.map((id) => props.data.students.find((s) => s.id === id)?.fullName).filter(Boolean).join(', ') || 'Belum ada anggota.'}</p>
                <button className="btn-secondary mt-3 !py-2 text-sm" onClick={() => { setMemberGroupId(g.id); setMemberIds(g.studentIds); }}>Atur Anggota</button>
              </div>
            ))}</div>
          )}
          {memberGroupId && (
            <div className="mt-5 rounded-xl bg-[#FFD75E]/25 p-4">
              <p className="mb-3 font-bold">Anggota {props.data.groups.find((g) => g.id === memberGroupId)?.name}</p>
              {groupStudents.length === 0 ? <p className="text-sm text-slate-500">Belum ada siswa aktif berjenis Group Class.</p> : (
                <div className="grid gap-2 sm:grid-cols-2">{groupStudents.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 rounded-lg bg-white p-3 text-sm font-medium">
                    <input type="checkbox" checked={memberIds.includes(s.id)} onChange={(e) => setMemberIds(e.target.checked ? [...memberIds, s.id] : memberIds.filter((id) => id !== s.id))} />
                    {s.fullName} <span className="text-xs text-slate-400">({s.educationLevel})</span>
                  </label>
                ))}</div>
              )}
              <button className="btn-primary mt-4" onClick={() => void mutate(() => updateDoc(doc(db!, 'groups', memberGroupId), { studentIds: memberIds, updatedAt: new Date().toISOString() }), props, 'Anggota grup disimpan.')}><Save size={17} /> Simpan Anggota</button>
            </div>
          )}
        </section>

        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Private Class</h3>
          {privateStudents.length === 0 ? <EmptyState title="Belum ada siswa privat" text="Tambahkan siswa dengan jenis Private Class dari menu Siswa." /> : (
            <div className="space-y-3">{privateStudents.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-extrabold">{s.fullName}</p><p className="text-sm text-slate-500">{s.educationLevel} • {s.schoolName || 'Sekolah belum diisi'}</p></div>{statusBadge(s.status)}</div>
                <p className="mt-2 text-sm text-slate-600"><span className="font-semibold">Lokasi mengajar:</span> {s.teachingLocation || s.homeAddress || 'Belum diisi'}</p>
              </div>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}

function Schedules(props: PageProps) {
  const [form, setForm] = useState(scheduleInitial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const ownerName = (s: Schedule) => s.classType === 'Group'
    ? props.data.groups.find((g) => g.id === s.groupId)?.name ?? 'Grup terhapus'
    : props.data.students.find((st) => st.id === s.studentId)?.fullName ?? 'Siswa terhapus';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form.endTime <= form.startTime) { props.setError('Jam selesai harus setelah jam mulai.'); return; }
    if (form.classType === 'Group' && !form.groupId) { props.setError('Pilih grup untuk jadwal Group Class.'); return; }
    if (form.classType === 'Private' && !form.studentId) { props.setError('Pilih siswa untuk jadwal Private Class.'); return; }
    const payload = {
      ...form, title: form.title.trim(), dayOfWeek: Number(form.dayOfWeek),
      groupId: form.classType === 'Group' ? form.groupId : '',
      studentId: form.classType === 'Private' ? form.studentId : '',
    };
    const ok = await mutate(() => saveDocument('schedules', editingId, payload), props, editingId ? 'Jadwal diperbarui.' : 'Jadwal ditambahkan.');
    if (ok) { setForm(scheduleInitial); setEditingId(null); }
  }

  function edit(s: Schedule) {
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = s;
    setEditingId(s.id);
    setForm({ ...scheduleInitial, ...rest });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <SectionHeader title="Jadwal" subtitle="Jadwal mingguan Group Class dan Private Class." />
      <form onSubmit={submit} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <Field label="Judul pertemuan *"><input className="input" required placeholder="English Group Sore" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Jenis kelas"><select className="input" value={form.classType} onChange={(e) => setForm({ ...form, classType: e.target.value as ClassType })}><option value="Group">Group Class</option><option value="Private">Private Class</option></select></Field>
        {form.classType === 'Group' ? (
          <Field label="Grup *"><select className="input" required value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })}><option value="">Pilih grup</option>{props.data.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        ) : (
          <Field label="Siswa privat *"><select className="input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}><option value="">Pilih siswa</option>{props.data.students.filter((s) => s.classType === 'Private' && s.status === 'Aktif').map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select></Field>
        )}
        <Field label="Hari"><select className="input" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}>{days.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field>
        <Field label="Jam mulai"><input className="input" type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
        <Field label="Jam selesai"><input className="input" type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></Field>
        <Field label="Lokasi"><input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
        <Field label="Catatan"><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <div className="flex items-end gap-2"><button className="btn-primary"><Save size={17} /> {editingId ? 'Simpan Jadwal' : 'Tambah Jadwal'}</button>{editingId && <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(scheduleInitial); }}>Batal</button>}</div>
      </form>

      {props.data.schedules.length === 0 ? <EmptyState title="Belum ada jadwal" text="Buat jadwal mingguan untuk grup atau siswa privat." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const items = props.data.schedules.filter((s) => s.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <section key={day} className={`card p-4 ${day === new Date().getDay() ? 'ring-2 ring-[#B7C9A3]' : ''}`}>
                <h3 className="mb-3 font-extrabold">{days[day]}{day === new Date().getDay() ? ' • Hari ini' : ''}</h3>
                {items.length === 0 ? <p className="text-sm text-slate-400">Tidak ada jadwal.</p> : <div className="space-y-3">{items.map((s) => (
                  <div key={s.id} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex items-start justify-between gap-2"><div><p className="font-bold">{s.title}</p><p className="text-xs text-slate-500">{s.classType} • {ownerName(s)}</p></div><span className="text-sm font-bold text-[#2E7D5B]">{s.startTime}–{s.endTime}</span></div>
                    {(s.location || s.notes) && <p className="mt-2 text-xs text-slate-500">{[s.location, s.notes].filter(Boolean).join(' • ')}</p>}
                    <div className="mt-3 flex gap-2"><button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => edit(s)}><Pencil size={14} /> Edit</button><button className="btn-danger !px-3 !py-1.5 text-xs" onClick={() => { if (confirm(`Hapus jadwal ${s.title}?`)) void mutate(() => deleteDoc(doc(db!, 'schedules', s.id)), props, 'Jadwal dihapus.'); }}><Trash2 size={14} /> Hapus</button></div>
                  </div>
                ))}</div>}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function AttendancePage(props: PageProps) {
  const [form, setForm] = useState(attendanceInitial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [month, setMonth] = useState(localIsoDate().slice(0, 7));
  const [studentFilter, setStudentFilter] = useState('Semua');
  const filtered = props.data.attendance.filter((a) => a.attendanceDate.startsWith(month) && (studentFilter === 'Semua' || a.studentId === studentFilter));
  const counts = (['Hadir', 'Izin', 'Sakit', 'Tanpa keterangan'] as AttendanceStatus[]).map((status) => ({ status, count: filtered.filter((a) => a.status === status).length }));
  const studentName = (id: string) => props.data.students.find((s) => s.id === id)?.fullName ?? 'Siswa terhapus';
  const scheduleTitle = (id: string) => id ? props.data.schedules.find((s) => s.id === id)?.title ?? 'Jadwal terhapus' : '-';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await mutate(() => saveDocument('attendance', editingId, form), props, editingId ? 'Absensi diperbarui.' : 'Absensi dicatat.');
    if (ok) { setForm(attendanceInitial); setEditingId(null); }
  }

  return (
    <>
      <SectionHeader title="Absensi" subtitle="Catat kehadiran Group Class dan Private Class." />
      <form onSubmit={submit} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-5">
        <Field label="Siswa *"><select className="input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}><option value="">Pilih siswa</option>{props.data.students.filter((s) => s.status === 'Aktif').map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.classType})</option>)}</select></Field>
        <Field label="Jadwal/pertemuan"><select className="input" value={form.scheduleId} onChange={(e) => setForm({ ...form, scheduleId: e.target.value })}><option value="">Tanpa jadwal terkait</option>{props.data.schedules.map((s) => <option key={s.id} value={s.id}>{days[s.dayOfWeek]} {s.startTime} — {s.title}</option>)}</select></Field>
        <Field label="Tanggal"><input className="input" type="date" required value={form.attendanceDate} onChange={(e) => setForm({ ...form, attendanceDate: e.target.value })} /></Field>
        <Field label="Status"><select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}><option>Hadir</option><option>Izin</option><option>Sakit</option><option>Tanpa keterangan</option></select></Field>
        <Field label="Catatan"><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <div className="flex items-end gap-2"><button className="btn-primary"><Save size={17} /> {editingId ? 'Simpan Absensi' : 'Catat Absensi'}</button>{editingId && <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(attendanceInitial); }}>Batal</button>}</div>
      </form>

      <section className="card p-5">
        <div className="mb-4 grid gap-3 md:grid-cols-[220px_1fr]">
          <Field label="Periode bulan"><input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
          <Field label="Filter siswa"><select className="input" value={studentFilter} onChange={(e) => setStudentFilter(e.target.value)}><option value="Semua">Semua siswa</option>{props.data.students.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select></Field>
        </div>
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{counts.map((c) => <div key={c.status} className="rounded-xl bg-slate-50 p-4"><p className="text-sm text-slate-500">{c.status}</p><p className="text-2xl font-extrabold">{c.count}</p></div>)}</div>
        {filtered.length === 0 ? <EmptyState title="Belum ada absensi pada periode ini" text="Catatan absensi yang tersimpan akan tampil sebagai riwayat di sini." /> : (
          <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Siswa</th><th>Pertemuan</th><th>Status</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>{filtered.map((a) => <tr key={a.id}><td>{formatDate(a.attendanceDate)}</td><td className="font-semibold">{studentName(a.studentId)}</td><td>{scheduleTitle(a.scheduleId)}</td><td>{statusBadge(a.status)}</td><td>{a.notes || '-'}</td>
              <td><div className="flex gap-2"><button className="icon-btn" title="Edit" onClick={() => { setEditingId(a.id); setForm({ studentId: a.studentId, scheduleId: a.scheduleId, attendanceDate: a.attendanceDate, status: a.status, notes: a.notes }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil size={16} /></button>
              <button className="icon-btn !text-rose-600" title="Hapus" onClick={() => { if (confirm('Hapus catatan absensi ini?')) void mutate(() => deleteDoc(doc(db!, 'attendance', a.id)), props, 'Absensi dihapus.'); }}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>
        )}
      </section>
    </>
  );
}

function Payments(props: PageProps) {
  const [form, setForm] = useState(paymentInitial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('Semua');
  const filtered = props.data.payments.filter((p) => statusFilter === 'Semua' || p.status === statusFilter);
  const arrears = props.data.payments.filter((p) => p.status !== 'Lunas');
  const studentName = (id: string) => props.data.students.find((s) => s.id === id)?.fullName ?? 'Siswa terhapus';
  const due = Number(form.amountDue || 0);
  const paid = Number(form.amountPaid || 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (due < 0 || paid < 0) { props.setError('Nominal tidak boleh negatif.'); return; }
    const payload = {
      studentId: form.studentId, transactionDate: form.transactionDate, dueDate: form.dueDate,
      amountDue: due, amountPaid: paid, packageName: form.packageName, periodLabel: form.periodLabel,
      paymentMethod: form.paymentMethod, status: paymentStatus(due, paid), notes: form.notes,
    };
    const ok = await mutate(() => saveDocument('payments', editingId, payload), props, editingId ? 'Pembayaran diperbarui.' : 'Pembayaran dicatat.');
    if (ok) { setForm(paymentInitial); setEditingId(null); }
  }

  function edit(p: Payment) {
    setEditingId(p.id);
    setForm({
      studentId: p.studentId, transactionDate: p.transactionDate, dueDate: p.dueDate,
      amountDue: String(p.amountDue), amountPaid: String(p.amountPaid), packageName: p.packageName,
      periodLabel: p.periodLabel, paymentMethod: p.paymentMethod, notes: p.notes,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <SectionHeader title="Pembayaran" subtitle="Paket, pembayaran sebagian, pelunasan, jatuh tempo, dan tunggakan." />
      <form onSubmit={submit} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <Field label="Siswa *"><select className="input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}><option value="">Pilih siswa</option>{props.data.students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.classType})</option>)}</select></Field>
        <Field label="Tanggal transaksi"><input className="input" type="date" required value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} /></Field>
        <Field label="Tanggal jatuh tempo"><input className="input" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
        <Field label="Metode"><select className="input" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })}><option>Tunai</option><option>Transfer</option></select></Field>
        <Field label="Paket belajar"><input className="input" placeholder="8 sesi / bulanan / kombinasi" value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} /></Field>
        <Field label="Periode"><input className="input" placeholder="Desember 2026" value={form.periodLabel} onChange={(e) => setForm({ ...form, periodLabel: e.target.value })} /></Field>
        <Field label="Total tagihan (Rp)"><input className="input" type="number" min="0" step="1000" required value={form.amountDue} onChange={(e) => setForm({ ...form, amountDue: e.target.value })} /></Field>
        <Field label="Sudah dibayar (Rp)"><input className="input" type="number" min="0" step="1000" required value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} /></Field>
        <Field label="Catatan"><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <div className="flex items-end gap-3"><div><span className="label">Status otomatis</span>{statusBadge(paymentStatus(due, paid))}</div><button className="btn-primary"><Save size={17} /> {editingId ? 'Simpan Pembayaran' : 'Catat Pembayaran'}</button>{editingId && <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(paymentInitial); }}>Batal</button>}</div>
      </form>

      {arrears.length > 0 && (
        <section className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-5">
          <h3 className="font-extrabold text-rose-900">Tunggakan belum lunas: {formatMoney(arrears.reduce((sum, p) => sum + Number(p.amountDue) - Number(p.amountPaid), 0))}</h3>
          <p className="mt-1 text-sm text-rose-700">{arrears.length} pembayaran berstatus Sebagian/Belum Lunas. Edit pembayaran untuk mencatat pelunasan.</p>
        </section>
      )}

      <section className="card p-5">
        <div className="mb-4 max-w-xs"><Field label="Filter status"><select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option>Semua</option><option>Lunas</option><option>Sebagian</option><option>Belum Lunas</option></select></Field></div>
        {filtered.length === 0 ? <EmptyState title="Belum ada pembayaran" text="Catat tagihan atau pembayaran pertama dari form di atas." /> : (
          <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Siswa</th><th>Paket / Periode</th><th>Tagihan</th><th>Dibayar</th><th>Sisa</th><th>Jatuh tempo</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>{filtered.map((p) => <tr key={p.id}><td>{formatDate(p.transactionDate)}<p className="text-xs text-slate-400">{p.paymentMethod}</p></td><td className="font-semibold">{studentName(p.studentId)}</td><td>{p.packageName || '-'}<p className="text-xs text-slate-400">{p.periodLabel}</p></td><td>{formatMoney(Number(p.amountDue))}</td><td>{formatMoney(Number(p.amountPaid))}</td><td className="font-bold">{formatMoney(Math.max(0, Number(p.amountDue) - Number(p.amountPaid)))}</td><td>{formatDate(p.dueDate)}</td><td>{statusBadge(p.status)}</td>
              <td><div className="flex gap-2"><button className="icon-btn" title="Edit / pelunasan" onClick={() => edit(p)}><Pencil size={16} /></button><button className="icon-btn !text-rose-600" title="Hapus" onClick={() => { if (confirm('Hapus transaksi pembayaran ini?')) void mutate(() => deleteDoc(doc(db!, 'payments', p.id)), props, 'Pembayaran dihapus.'); }}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>
        )}
      </section>
    </>
  );
}

function Reports({ data }: { data: DashboardData }) {
  const months = useMemo(() => {
    const result: { key: string; label: string; income: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      result.push({
        key,
        label: new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(d),
        income: data.payments.filter((p) => p.transactionDate.startsWith(key)).reduce((sum, p) => sum + Number(p.amountPaid), 0),
      });
    }
    return result;
  }, [data.payments]);
  const maxIncome = Math.max(1, ...months.map((m) => m.income));
  const studentName = (id: string) => data.students.find((s) => s.id === id)?.fullName ?? 'Siswa terhapus';

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(months.map((m) => ({ Bulan: m.label, Pemasukan: m.income }))), 'Pemasukan Bulanan');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.payments.map((p) => ({
      Siswa: studentName(p.studentId), Tanggal: p.transactionDate, JatuhTempo: p.dueDate, Paket: p.packageName,
      Periode: p.periodLabel, Tagihan: Number(p.amountDue), Dibayar: Number(p.amountPaid),
      Sisa: Math.max(0, Number(p.amountDue) - Number(p.amountPaid)), Metode: p.paymentMethod, Status: p.status, Catatan: p.notes,
    }))), 'Pembayaran');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.attendance.map((a) => ({
      Siswa: studentName(a.studentId), Tanggal: a.attendanceDate, Status: a.status, Catatan: a.notes,
    }))), 'Absensi');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.students.map((s) => ({
      Nama: s.fullName, Jenjang: s.educationLevel, Sekolah: s.schoolName, Kelas: s.classType,
      OrangTua: s.parentName, WhatsAppOrangTua: s.parentWhatsapp, Bergabung: s.joinedDate, Status: s.status,
      JumlahPertemuan: data.attendance.filter((a) => a.studentId === s.id).length,
    }))), 'Siswa');
    XLSX.writeFile(wb, `laporan-kursus-${localIsoDate()}.xlsx`);
  }

  return (
    <>
      <SectionHeader title="Laporan" subtitle="Pemasukan, pembayaran, absensi, siswa, dan jumlah pertemuan." action={
        <div className="no-print flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => void exportExcel()}><FileSpreadsheet size={17} /> Ekspor Excel</button>
          <button className="btn-secondary" onClick={() => window.print()}><Printer size={17} /> PDF / Cetak</button>
        </div>
      } />
      <div className="print-area space-y-6">
        <section className="card p-5">
          <h3 className="mb-5 text-lg font-extrabold">Pemasukan 6 bulan terakhir</h3>
          <div className="grid grid-cols-6 items-end gap-2 sm:gap-4">
            {months.map((m) => (
              <div key={m.key} className="text-center">
                <p className="mb-2 truncate text-[11px] font-bold text-slate-600 sm:text-xs">{formatMoney(m.income)}</p>
                <div className="mx-auto flex h-36 w-full max-w-16 items-end rounded-t-xl bg-slate-100"><div className="w-full rounded-t-xl bg-[#2E7D5B]" style={{ height: `${Math.max(3, (m.income / maxIncome) * 100)}%` }} /></div>
                <p className="mt-2 text-[11px] text-slate-500 sm:text-xs">{m.label}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Rekap per siswa</h3>
          {data.students.length === 0 ? <EmptyState title="Belum ada data siswa" text="Laporan per siswa akan muncul setelah data siswa ditambahkan." /> : (
            <div className="table-wrap"><table><thead><tr><th>Siswa</th><th>Status</th><th>Kelas</th><th>Pertemuan</th><th>Hadir</th><th>Total dibayar</th><th>Tunggakan</th></tr></thead>
              <tbody>{data.students.map((s) => {
                const attendance = data.attendance.filter((a) => a.studentId === s.id);
                const payments = data.payments.filter((p) => p.studentId === s.id);
                return <tr key={s.id}><td className="font-semibold">{s.fullName}</td><td>{statusBadge(s.status)}</td><td>{s.classType}</td><td>{attendance.length}</td><td>{attendance.filter((a) => a.status === 'Hadir').length}</td><td>{formatMoney(payments.reduce((sum, p) => sum + Number(p.amountPaid), 0))}</td><td>{formatMoney(payments.reduce((sum, p) => sum + Math.max(0, Number(p.amountDue) - Number(p.amountPaid)), 0))}</td></tr>;
              })}</tbody></table></div>
          )}
        </section>
        <section className="card p-5">
          <h3 className="mb-4 text-lg font-extrabold">Riwayat pembayaran terbaru</h3>
          {data.payments.length === 0 ? <EmptyState title="Belum ada pembayaran" text="Riwayat pembayaran siswa akan tampil di sini." /> : (
            <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Siswa</th><th>Paket</th><th>Dibayar</th><th>Status</th></tr></thead>
              <tbody>{data.payments.slice(0, 20).map((p) => <tr key={p.id}><td>{formatDate(p.transactionDate)}</td><td className="font-semibold">{studentName(p.studentId)}</td><td>{p.packageName || p.periodLabel || '-'}</td><td>{formatMoney(Number(p.amountPaid))}</td><td>{statusBadge(p.status)}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </>
  );
}

function Backup(props: PageProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  function exportBackup() {
    const payload = {
      app: 'english-course-management-dashboard-firebase',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        students: props.data.students,
        groups: props.data.groups,
        schedules: props.data.schedules,
        attendance: props.data.attendance,
        payments: props.data.payments,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-kursus-${localIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    props.notify('File backup JSON berhasil diunduh.');
  }

  async function commitInChunks(operations: ((batch: ReturnType<typeof writeBatch>) => void)[]) {
    for (let i = 0; i < operations.length; i += 450) {
      const batch = writeBatch(db!);
      operations.slice(i, i + 450).forEach((operation) => operation(batch));
      await batch.commit();
    }
  }

  async function importBackup(file: File) {
    if (!confirm('Restore akan mengganti seluruh data dashboard saat ini dengan isi file backup. Lanjutkan?')) return;
    setBusy(true); props.setError('');
    try {
      const parsed = JSON.parse(await file.text()) as { data?: Record<string, Record<string, unknown>[]> };
      const backup = parsed.data;
      if (!backup) throw new Error('Format backup tidak dikenali.');
      const collections: CollectionName[] = ['students', 'groups', 'schedules', 'attendance', 'payments'];
      for (const name of collections) if (!Array.isArray(backup[name])) throw new Error(`Bagian ${name} tidak ditemukan di file backup.`);

      const existing = await Promise.all(collections.map(async (name) => ({ name, docs: (await getDocs(collection(db!, name))).docs })));
      await commitInChunks(existing.flatMap(({ name, docs }) => docs.map((item) => (batch: ReturnType<typeof writeBatch>) => batch.delete(doc(db!, name, item.id)))));
      await commitInChunks(collections.flatMap((name) => backup[name].map((row) => (batch: ReturnType<typeof writeBatch>) => {
        const { id, ...rest } = row;
        if (typeof id === 'string' && id) batch.set(doc(db!, name, id), rest);
        else batch.set(doc(collection(db!, name)), rest);
      })));
      props.notify('Data berhasil dipulihkan dari backup.');
      await props.reload();
    } catch (err) {
      props.setError(err instanceof Error ? `Restore gagal: ${err.message}` : 'Restore gagal.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <>
      <SectionHeader title="Backup & Pemulihan" subtitle="Unduh backup JSON berkala dan pulihkan data bila diperlukan." />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-6">
          <Download className="mb-4 text-[#2E7D5B]" size={30} />
          <h3 className="text-lg font-extrabold">Unduh Backup</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">Menyimpan siswa, grup, jadwal, absensi, dan pembayaran ke satu file JSON. Simpan file ini di tempat aman.</p>
          <button className="btn-primary mt-5" onClick={exportBackup}><Download size={17} /> Download Backup JSON</button>
        </section>
        <section className="card p-6">
          <Upload className="mb-4 text-rose-600" size={30} />
          <h3 className="text-lg font-extrabold">Restore dari Backup</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">Restore mengganti seluruh data saat ini. Buat backup terbaru dulu sebelum melanjutkan.</p>
          <input ref={fileRef} className="hidden" type="file" accept="application/json,.json" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importBackup(file); }} />
          <button className="btn-danger mt-5 !px-4 !py-2.5" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={17} /> {busy ? 'Memulihkan…' : 'Pilih File Backup'}</button>
        </section>
      </div>
      <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Paket gratis Firebase tidak menggantikan kebiasaan backup manual. Unduh backup secara berkala, misalnya setiap akhir bulan.</p>
    </>
  );
}
