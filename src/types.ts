export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface SidebarMenuItem {
  key: string;
  label: string;
  visible: boolean;
  order: number;
}

export interface SchoolSettings {
  school_name: string;
  tagline: string;
  logo_url: string;
  favicon_url: string;
  dashboard_bg_url: string;
  hero_image_url: string;
  library_image_url: string;
  science_image_url: string;
  primary_color: string;
  accent_color: string;
  sidebar_theme: 'navy' | 'slate' | 'midnight' | 'light';
  address: string;
  email: string;
  phone: string;
  website: string;
  sidebar_menu: SidebarMenuItem[];
  updated_at?: string;
}

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string;
  photo_url: string;
  teacher_id?: number | null;
  student_id?: number | null;
  student_class_id?: number | null;
  student_section_id?: number | null;
}

export interface PublicCounts {
  students: number;
  teachers: number;
  classes: number;
  departments: number;
  subjects: number;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  audience: string;
  class_id?: number | null;
  class_name?: string | null;
  author_name?: string | null;
  created_at: string;
}

export interface ReportCardData {
  student: {
    id: number;
    student_code: string;
    full_name: string;
    photo_url?: string;
    class_name?: string;
    section_name?: string;
    parent_name?: string;
    parent_phone?: string;
    dob?: string;
    gender?: string;
  };
  exam: {
    id: number;
    name: string;
    term: string;
    start_date: string;
    end_date?: string;
    status?: string;
  };
  subjects: Array<{
    subject_name: string;
    subject_code: string;
    marks_obtained: number;
    max_marks: number;
    percentage: number;
    grade: string;
    remark: string;
    remarks?: string;
  }>;
  summary: {
    totalObtained: number;
    totalMax: number;
    percentage: number;
    grade: string;
    remark: string;
  };
}

export interface ReceiptData {
  receipt_number: string;
  payment_date: string;
  amount_paid: number;
  method: string;
  notes?: string;
  fee_title: string;
  category?: string;
  student_name: string;
  student_code?: string;
  class_name?: string;
  recorded_by_name?: string;
}
