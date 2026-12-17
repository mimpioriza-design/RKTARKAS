export type SnpCategory =
  | 'Isi'
  | 'Proses'
  | 'PTK'
  | 'Sarpras'
  | 'Pengelolaan'
  | 'Pembiayaan'
  | 'Penilaian';

export interface ArkasCatalogItem {
  kode: string;
  snp: SnpCategory;
  komponen: string;
  uraian: string;
}

export type ButuhBiayaValue = 'Ya' | 'Tidak';

export interface PbdBreakdownPaket {
  judul: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  implementasi: string;
  butuhBiaya: ButuhBiayaValue;
}

export interface PbdBreakdownIndicator {
  kodeIndikator: 'A.1' | 'A.2' | 'A.3' | 'D.1' | 'D.4' | 'D8' | 'D.8';
  firestoreKey: 'A1' | 'A2' | 'A3' | 'D1' | 'D4' | 'D8';
  indikator: string;
  defaultSkor: number;
  paket: PbdBreakdownPaket[];
}

export interface RaporScoreItem {
  kode: string;
  indikator: string;
  skor: number;
}

export interface RaporScoresMap {
  A1: number;
  A2: number;
  A3: number;
  D1: number;
  D4: number;
  D8: number;
}

export interface SchoolIdentity {
  namaSekolah: string;
  npsn: string;
  tahun: string;
  kabKota: string;
  sumberDana: string;
  tanggal: string;
  kepsek: string;
  nipKepsek: string;
  bendahara: string;
  paguBos: number;
  logoUrl: string;
}

export interface RktItem {
  id: string;
  identifikasi: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  implementasi: string;
  butuhBiaya: ButuhBiayaValue;
}

export interface ArkasItem {
  id: string;
  kegiatanBenahi: string;
  kodeArkas: string;
  kegiatanArkas: string;
  uraian: string;
  bulan: string;
  jumlah: number;
  satuan: string;
  hargaSatuan: number;
}

export type UploadedRaporCapaian = 'Baik' | 'Sedang' | 'Kurang' | 'Tidak Tersedia';

export interface UploadedRaporEntry {
  kode: string;
  indikator: string;
  capaian: UploadedRaporCapaian;
  capaianDetail: string;
  skor: number | null;
  skorLabel: string;
  perubahan: string;
  skorTahunLalu: string;
  peringkatKabKota: string;
  peringkatNasional: string;
  sumberData: string;
}

export interface UploadedRaporReport {
  fileName: string;
  tahunRapor: string;
  uploadedAtMs: number;
  entries: UploadedRaporEntry[];
}

export interface SchoolData {
  id: string;
  username: string;
  password: string;
  identity: SchoolIdentity;
  raporScores: RaporScoreItem[];
  uploadedRapor?: UploadedRaporReport | null;
  rktList: RktItem[];
  arkasList: ArkasItem[];
}

export interface PortalState {
  schools: SchoolData[];
}

export type UserRole = 'admin' | 'school' | null;

export interface SessionState {
  role: UserRole;
  schoolId: string | null;
  inspectingFromAdmin: boolean;
}

export type WorkspaceTab = 'panduan' | 'rapor' | 'rkt' | 'arkas' | 'preview';

export interface SchoolSummary {
  id: string;
  nama: string;
  npsn: string;
  username: string;
  logoUrl: string;
  paguBos: number;
  sisaPagu: number;
  serapanPersen: number;
  rktCount: number;
  itemCount: number;
  budget: number;
  percentage: number;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface RegistrationRequest {
  uid: string;
  email: string;
  namaSekolah: string;
  npsn: string;
  namaOperator: string;
  requestedUsername: string;
  status: RegistrationStatus;
  approvedSchoolId: string;
  approvedUsername: string;
  adminNote: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}
