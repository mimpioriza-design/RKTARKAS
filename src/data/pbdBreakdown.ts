import type {
  PbdBreakdownIndicator,
  PortalState,
  RaporScoreItem,
} from '../types/pbd';

// 6 Indikator Prioritas Dikdasmen + 12 Paket Breakdown Otomatis
export const PBD_BREAKDOWN_DB: PbdBreakdownIndicator[] = [
  {
    kodeIndikator: 'A.1',
    firestoreKey: 'A1',
    indikator: 'A.1 Kemampuan Literasi',
    defaultSkor: 58.0,
    paket: [
      {
        judul: 'Penguatan Literasi Guru & Pengadaan Buku Bacaan Bermutu',
        akarMasalah: 'Kompetensi membaca teks informasi dan sastra peserta didik masih rendah',
        kegiatanBenahi:
          'Peningkatan kompetensi guru dan pengadaan buku bacaan bermutu untuk penguatan literasi',
        implementasi:
          'Melaksanakan diskusi komunitas belajar guru (KKG/Kombel) terkait strategi pembelajaran literasi terintegrasi mata pelajaran, serta melakukan pengadaan buku pengayaan/bacaan bermutu untuk perpustakaan dan pojok baca kelas.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Optimalisasi Pojok Baca & Pembiasaan Membaca 15 Menit',
        akarMasalah: 'Minat baca dan pemanfaatan koleksi buku perpustakaan oleh peserta didik belum optimal',
        kegiatanBenahi: 'Optimalisasi pojok baca kelas dan program pembiasaan literasi sebelum pembelajaran',
        implementasi:
          'Menata ulang pojok baca di setiap kelas secara berkala bersama peserta didik dan melaksanakan kegiatan membaca senyap 15 menit sebelum jam pelajaran pertama.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
  {
    kodeIndikator: 'A.2',
    firestoreKey: 'A2',
    indikator: 'A.2 Kemampuan Numerasi',
    defaultSkor: 55.0,
    paket: [
      {
        judul: 'Workshop Numerasi & Pengadaan Alat Peraga Matematika',
        akarMasalah:
          'Kompetensi peserta didik pada domain Aljabar, Geometri, dan Data masih belum optimal',
        kegiatanBenahi: 'Pengembangan kegiatan numerasi dan penyediaan media pembelajaran interaktif',
        implementasi:
          'Menyelenggarakan pelatihan internal guru dalam merancang pembelajaran numerasi kontekstual serta pengadaan alat peraga matematika dan kit numerasi praktis di ruang kelas.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Integrasi Numerasi Lintas Mata Pelajaran di Kombel',
        akarMasalah: 'Pembelajaran numerasi masih terbatas pada hafalan rumus dan kurang kontekstual',
        kegiatanBenahi:
          'Berbagi praktik baik pembelajaran numerasi lintas mata pelajaran melalui Komunitas Belajar',
        implementasi:
          'Guru berkolaborasi menyusun modul ajar dan soal pemecahan masalah kehidupan sehari-hari dalam pertemuan rutin Komunitas Belajar sekolah.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
  {
    kodeIndikator: 'A.3',
    firestoreKey: 'A3',
    indikator: 'A.3 Karakter',
    defaultSkor: 68.0,
    paket: [
      {
        judul: 'Penguatan Projek Penguatan Profil Pelajar Pancasila (P5)',
        akarMasalah:
          'Dimensi bernalar kritis, kemandirian, dan gotong royong peserta didik perlu ditingkatkan',
        kegiatanBenahi:
          'Pengembangan pembelajaran berbasis projek penguatan Profil Pelajar Pancasila (P5)',
        implementasi:
          'Melaksanakan kegiatan projek kokurikuler bertema kearifan lokal dan kewirausahaan dengan melibatkan peserta didik aktif bereksplorasi dan memamerkan karya.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Pembiasaan Budaya Positif & Keteladanan Sekolah',
        akarMasalah: 'Konsistensi penerapan keyakinan kelas dan budaya disiplin positif belum merata',
        kegiatanBenahi: 'Penerapan kesepakatan kelas dan pembiasaan karakter positif setiap hari',
        implementasi:
          'Wali kelas bersama siswa menyusun keyakinan kelas di awal semester serta melakukan refleksi sikap gotong royong dan kemandirian setiap pekan.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
  {
    kodeIndikator: 'D.1',
    firestoreKey: 'D1',
    indikator: 'D.1 Kualitas Pembelajaran',
    defaultSkor: 60.0,
    paket: [
      {
        judul: 'Dukungan Sarana Multimedia & Pembelajaran Interaktif',
        akarMasalah:
          'Metode pembelajaran masih didominasi ceramah dan keterbatasan perangkat multimedia kelas',
        kegiatanBenahi: 'Pengayaan TIK dan dukungan sarana multimedia pembelajaran aktif',
        implementasi:
          'Pengadaan perangkat multimedia pembelajaran (proyektor/laptop) serta pelatihan pemanfaatan media pembelajaran digital interaktif bagi guru.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Supervisi Akademik & Pembelajaran Berdiferensiasi',
        akarMasalah:
          'Perencanaan pembelajaran belum sepenuhnya mengakomodasi kebutuhan belajar siswa yang beragam',
        kegiatanBenahi: 'Pelaksanaan supervisi pembelajaran dan penerapan asesmen awal diagnostik',
        implementasi:
          'Kepala sekolah melakukan observasi kelas dengan umpan balik konstruktif dan guru menerapkan asesmen awal pembelajaran untuk memetakan kesiapan belajar siswa.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
  {
    kodeIndikator: 'D.4',
    firestoreKey: 'D4',
    indikator: 'D.4 Iklim Keamanan Satuan Pendidikan',
    defaultSkor: 64.5,
    paket: [
      {
        judul: 'Sosialisasi Pencegahan Perundungan & Sekolah Ramah Anak',
        akarMasalah:
          'Pemahaman warga sekolah terkait pencegahan perundungan, kekerasan, dan disiplin positif perlu diperkuat',
        kegiatanBenahi: 'Penerapan program pencegahan perundungan dan sosialisasi sekolah aman nyaman',
        implementasi:
          'Mengadakan sosialisasi pencegahan kekerasan/perundungan bersama narasumber/psikolog atau orang tua murid serta pengadaan media kampanye anti-perundungan.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Optimalisasi Kinerja TPPK & Kampanye Anti-Perundungan',
        akarMasalah:
          'Mekanisme pelaporan dan penanganan dini potensi perundungan belum tersosialisasi maksimal',
        kegiatanBenahi:
          'Penguatan peran Tim Pencegahan dan Penanganan Kekerasan (TPPK) di satuan pendidikan',
        implementasi:
          'Menyusun alur pengaduan ramah anak, menyosialisasikan tugas TPPK saat upacara/MPLS, dan mengintegrasikan materi anti-perundungan di kelas.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
  {
    kodeIndikator: 'D.8',
    firestoreKey: 'D8',
    indikator: 'D.8 Iklim Kebinekaan',
    defaultSkor: 71.0,
    paket: [
      {
        judul: 'Kegiatan Toleransi Budaya & Pendidikan Inklusif',
        akarMasalah:
          'Pengalaman interaksi lintas budaya dan dukungan layanan pendidikan inklusif perlu diperluas',
        kegiatanBenahi:
          'Peningkatan kompetensi guru dan kegiatan penguatan sikap inklusif serta toleransi budaya',
        implementasi:
          'Menyelenggarakan festival keragaman budaya nusantara/hari besar agama serta meningkatkan pemahaman guru tentang layanan peserta didik berkebutuhan khusus.',
        butuhBiaya: 'Ya',
      },
      {
        judul: 'Integrasi Nilai Toleransi & Kesetaraan di Kelas',
        akarMasalah: 'Pembiasaan sikap menghargai perbedaan pendapat dan latar belakang siswa perlu dijaga',
        kegiatanBenahi: 'Penerapan praktik pembelajaran kolaboratif yang menghargai keberagaman',
        implementasi:
          'Membentuk kelompok belajar heterogen di setiap mata pelajaran dan menanamkan nilai saling menghormati dalam kegiatan diskusi kelas.',
        butuhBiaya: 'Tidak',
      },
    ],
  },
];

export const ADMIN_CREDENTIALS = {
  username: 'operatoradmin',
  password: 'operatoradminku2026',
};

export function createDefaultRaporScores(): RaporScoreItem[] {
  return PBD_BREAKDOWN_DB.map((item) => ({
    kode: item.kodeIndikator,
    indikator: item.indikator,
    skor: item.defaultSkor,
  }));
}

export function createDefaultState(): PortalState {
  return {
    schools: [
      {
        id: 'sch-1',
        username: 'sdn2nusantara',
        password: 'sdn2nusantara2026',
        identity: {
          namaSekolah: 'SDN 2 NUSANTARA',
          npsn: '20219876',
          tahun: '2026',
          kabKota: 'Kota Bogor',
          sumberDana: 'BOSP Reguler',
          tanggal: '15 Januari 2026',
          kepsek: 'Drs. H. Ahmad Fauzi, M.Pd.',
          nipKepsek: '196805121993031008',
          bendahara: 'Siti Rahmawati, S.Pd.',
          paguBos: 15000000,
          logoUrl: '',
        },
        raporScores: [
          { kode: 'A.1', indikator: 'A.1 Kemampuan Literasi', skor: 58.0 },
          { kode: 'A.2', indikator: 'A.2 Kemampuan Numerasi', skor: 52.5 },
          { kode: 'A.3', indikator: 'A.3 Karakter', skor: 72.0 },
          { kode: 'D.1', indikator: 'D.1 Kualitas Pembelajaran', skor: 64.0 },
          { kode: 'D.4', indikator: 'D.4 Iklim Keamanan Satuan Pendidikan', skor: 61.5 },
          { kode: 'D.8', indikator: 'D.8 Iklim Kebinekaan', skor: 76.0 },
        ],
        rktList: [
          {
            id: 'rkt-101',
            identifikasi: 'A.1 Kemampuan Literasi',
            akarMasalah: 'Kompetensi membaca teks informasi dan sastra peserta didik masih rendah',
            kegiatanBenahi:
              'Peningkatan kompetensi guru dan pengadaan buku bacaan bermutu untuk penguatan literasi',
            implementasi:
              'Melaksanakan diskusi komunitas belajar guru (KKG/Kombel) terkait strategi pembelajaran literasi terintegrasi mata pelajaran, serta melakukan pengadaan buku pengayaan/bacaan bermutu untuk perpustakaan dan pojok baca kelas.',
            butuhBiaya: 'Ya',
          },
          {
            id: 'rkt-102',
            identifikasi: 'A.2 Kemampuan Numerasi',
            akarMasalah:
              'Kompetensi peserta didik pada domain Aljabar, Geometri, dan Data masih belum optimal',
            kegiatanBenahi:
              'Pengembangan kegiatan numerasi dan penyediaan media pembelajaran interaktif',
            implementasi:
              'Menyelenggarakan pelatihan internal guru dalam merancang pembelajaran numerasi kontekstual serta pengadaan alat peraga matematika dan kit numerasi praktis di ruang kelas.',
            butuhBiaya: 'Ya',
          },
          {
            id: 'rkt-103',
            identifikasi: 'D.4 Iklim Keamanan Satuan Pendidikan',
            akarMasalah:
              'Mekanisme pelaporan dan penanganan dini potensi perundungan belum tersosialisasi maksimal',
            kegiatanBenahi:
              'Penguatan peran Tim Pencegahan dan Penanganan Kekerasan (TPPK) di satuan pendidikan',
            implementasi:
              'Menyusun alur pengaduan ramah anak, menyosialisasikan tugas TPPK saat upacara/MPLS, dan mengintegrasikan materi anti-perundungan di kelas.',
            butuhBiaya: 'Tidak',
          },
        ],
        arkasList: [
          {
            id: 'arkas-201',
            kegiatanBenahi:
              'Peningkatan kompetensi guru dan pengadaan buku bacaan bermutu untuk penguatan literasi',
            kodeArkas: '05.02.05',
            kegiatanArkas: 'Pengadaan buku pengayaan dan referensi',
            uraian: 'Buku Pengayaan Literasi & Cerita Anak Bermutu untuk Pojok Baca',
            bulan: 'Maret',
            jumlah: 60,
            satuan: 'Eksemplar',
            hargaSatuan: 45000,
          },
          {
            id: 'arkas-202',
            kegiatanBenahi:
              'Peningkatan kompetensi guru dan pengadaan buku bacaan bermutu untuk penguatan literasi',
            kodeArkas: '04.06.01',
            kegiatanArkas: 'Pelaksanaan kegiatan komunitas belajar di satuan pendidikan',
            uraian: 'Konsumsi & Bahan Praktik Workshop Komunitas Belajar Literasi Guru',
            bulan: 'Februari',
            jumlah: 2,
            satuan: 'Kegiatan',
            hargaSatuan: 750000,
          },
          {
            id: 'arkas-203',
            kegiatanBenahi:
              'Pengembangan kegiatan numerasi dan penyediaan media pembelajaran interaktif',
            kodeArkas: '05.05.01',
            kegiatanArkas: 'Penyediaan atau pembuatan media pembelajaran',
            uraian: 'Paket Alat Peraga Matematika & Kit Numerasi Kelas',
            bulan: 'April',
            jumlah: 6,
            satuan: 'Paket',
            hargaSatuan: 425000,
          },
        ],
      },
      {
        id: 'sch-2',
        username: 'sdn1harapan',
        password: 'sdn1harapan2026',
        identity: {
          namaSekolah: 'SDN 1 HARAPAN BANGSA',
          npsn: '20219912',
          tahun: '2026',
          kabKota: 'Kota Bogor',
          sumberDana: 'BOSP Reguler',
          tanggal: '18 Januari 2026',
          kepsek: 'Dra. Endang Sulistyowati',
          nipKepsek: '197008211995122002',
          bendahara: 'Budi Santoso, S.E.',
          paguBos: 12000000,
          logoUrl: '',
        },
        raporScores: createDefaultRaporScores(),
        rktList: [
          {
            id: 'rkt-301',
            identifikasi: 'D.1 Kualitas Pembelajaran',
            akarMasalah:
              'Metode pembelajaran masih didominasi ceramah dan keterbatasan perangkat multimedia kelas',
            kegiatanBenahi: 'Pengayaan TIK dan dukungan sarana multimedia pembelajaran aktif',
            implementasi:
              'Pengadaan perangkat multimedia pembelajaran (proyektor/laptop) serta pelatihan pemanfaatan media pembelajaran digital interaktif bagi guru.',
            butuhBiaya: 'Ya',
          },
        ],
        arkasList: [
          {
            id: 'arkas-401',
            kegiatanBenahi: 'Pengayaan TIK dan dukungan sarana multimedia pembelajaran aktif',
            kodeArkas: '05.09.05',
            kegiatanArkas: 'Pengadaan Proyektor, Layar Proyektor, dan Layar LCD/LED >= 32 inci',
            uraian: 'Proyektor Pembelajaran Kelas HD',
            bulan: 'Mei',
            jumlah: 1,
            satuan: 'Unit',
            hargaSatuan: 4850000,
          },
          {
            id: 'arkas-402',
            kegiatanBenahi: 'Pengayaan TIK dan dukungan sarana multimedia pembelajaran aktif',
            kodeArkas: '06.05.08',
            kegiatanArkas:
              'Pembelian Bahan Habis Pakai untuk mendukung pembelajaran dan administrasi sekolah (ATK, Tinta Printer, dsb)',
            uraian: 'Kertas HVS A4, Tinta Printer & ATK Pembelajaran',
            bulan: 'Januari',
            jumlah: 1,
            satuan: 'Paket',
            hargaSatuan: 1350000,
          },
        ],
      },
    ],
  };
}
