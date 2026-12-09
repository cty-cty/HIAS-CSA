'use client';

import {
  isAttendanceRecord,
  lectureAcademicYear,
  lectureGroups,
  validHistoryExtensions,
} from './lecture-records';
import { doctoralProfessionalLevel } from './credit-model';
import { CreditDetails } from './credit-details';

import {
  type ChangeEvent,
  useCallback,
  useReducer,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BookOpen,
  Plus,
  ArrowRight,
  Settings2,
  Undo2,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Info,
  MapPin,
  Moon,
  Palette,
  Presentation,
  Repeat2,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Target,
  Trash2,
  Users,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  COLLEGE_DIRECTORY,
  getProgramPlanCollege,
  groupProgramPlansByCollege,
  PROGRAM_PLANS,
  type ProgramPlan,
} from '@/app/program-plans';
import {
  isPlannedCourse,
  mergeCourseRows,
  reconcileCourseUpdate,
} from '@/app/course-data';
import { correctKnownRooms } from '@/app/course-corrections';
import { FeedbackDialog, type FeedbackContext } from '@/app/feedback';
import {
  calculateCreditSummary,
  historicalCourseLike,
  courseFamilyKey,
  coursesShareIdentity,
  designationLookupKey,
  getCourseRequirementType,
  getCourseRequirementTypeLabel,
  getCourseRoleEligibility,
  getCourseDesignation,
  getStoredCourseDesignation,
  isCoreDegreeType,
  isCourseApplicable,
  isProfessionalDegreeType,
  isEnglishCourse,
  isInnovationCourse,
  getCourseModule,
  type CourseDesignation,
  type CourseModule,
  type CourseRequirementType,
  type DegreeRole,
  type ExemptionStatus,
  type HistoricalModule,
  type HistoricalRecord,
} from '@/app/credit-model';
import { getGraduateProgramScopeLabel } from '@/app/graduate-program-mapping';
import {
  calculateProgramGaps,
  getProgramChecks,
  recognitionStatusLabel,
} from '@/app/program-rules';
import {
  generateRecommendationPlans,
  type RecommendationPlan,
} from '@/app/recommendation-engine';
import springCoursesData from './courses-spring.json';
import {
  createCatalogNavigation,
  catalogNavigationReducer,
  matchesPlanScope,
  type CatalogBrowse,
} from './catalog-navigation';

type Schedule = {
  day: string;
  dayIndex: number;
  start: number;
  end: number;
  weeks: number[];
  weeksText: string;
  periodText: string;
  room: string;
};

type Course = {
  id: string;
  code: string;
  name: string;
  englishName: string;
  college: string;
  category: string;
  level: string;
  subject: string;
  hours: string;
  credits: number;
  capacity: number | null;
  enrolled: number | null;
  teachingMode: string;
  examMode: string;
  teacher: string;
  /** 与源课表一致的开课校区 / 首席教授 / 助教（部分课程可能为空）。 */
  campus?: string;
  chiefProfessor?: string;
  assistant?: string;
  schedules: Schedule[];
  officialCode?: string | null;
  canonicalCourseId?: string;
  scheduleStatus?: 'confirmed' | 'planned';
  dataStatus?: 'official_schedule' | 'planned_course';
  program?: string | null;
  applicablePrograms?: string[];
  applicableStudentTracks?: string[];
  semesterNote?: string;
  source?: string;
  module?: CourseModule;
  requirementType?: CourseRequirementType;
  degreeRole?: DegreeRole;
};

type CourseDataset = {
  id: string;
  label: string;
  shortLabel?: string;
  courses: Course[];
  updatedAt?: string;
  audience?: string;
};

/** 春季学期内置课程（依据《物光学院2026—2027课程按专业合并整理》中开课学期含“春”的课程）。 */
const springDefaultCourses: Course[] = springCoursesData as Course[];

const DEFAULT_TERM_ID = '2026-fall';
const DEFAULT_TERM_LABEL = '2026—2027学年(秋)第一学期';
const TERM_TEMPLATES = [
  {
    id: DEFAULT_TERM_ID,
    label: DEFAULT_TERM_LABEL,
    shortLabel: '26—27 秋季',
  },
  {
    id: '2027-spring',
    label: '2026—2027学年(春)第二学期',
    shortLabel: '26—27 春季',
  },
  {
    id: '2027-summer',
    label: '2026—2027学年(夏)第三学期',
    shortLabel: '26—27 夏季',
  },
] as const;
const TERM_TEMPLATE_IDS = new Set<string>(
  TERM_TEMPLATES.map((term) => term.id),
);
const COURSE_DATASETS_STORAGE_KEY = 'hias-course-datasets-v1';
const ACTIVE_TERM_STORAGE_KEY = 'hias-active-term-v1';
const SELECTED_BY_TERM_STORAGE_KEY = 'hias-selected-by-term-v1';
const DESIGNATIONS_BY_TERM_STORAGE_KEY = 'hias-designations-by-term-v1';
const PROGRAM_PLANS_STORAGE_KEY = 'hias-program-plans-v1';
const HISTORICAL_RECORDS_STORAGE_KEY = 'hias-historical-records-v1';
const ENGLISH_EXEMPTION_STORAGE_KEY = 'hias-english-exemption-v1';
const ACTIVE_PROGRAM_STORAGE_KEY = 'hias-active-program-v1';
const INITIAL_SETTINGS_STORAGE_KEY = 'hias-initial-settings-completed-v1';
const LEGACY_SELECTED_STORAGE_KEY = 'ucas-hangzhou-selected';
const BACKUP_VERSION = 4;
const EMPTY_SELECTED_IDS: string[] = [];
const EMPTY_DESIGNATIONS: Record<string, CourseDesignation> = {};

function isPlaceholderCourseCode(code: string) {
  return /^SP2027-\d+$/i.test(code.trim()) || /^SP\d+$/i.test(code.trim());
}

function normalizeCourseForApp(course: Course): Course {
  return {
    ...course,
    scheduleStatus: isPlannedCourse(course) ? 'planned' : 'confirmed',
    dataStatus: isPlannedCourse(course)
      ? 'planned_course'
      : 'official_schedule',
    schedules: isPlannedCourse(course) ? [] : course.schedules,
    officialCode:
      course.officialCode ??
      (isPlaceholderCourseCode(course.code) ? null : course.code),
    module: getCourseModule(course),
  };
}

function isCourseApplicableToPlan(course: Course, plan: ProgramPlan) {
  return isCourseApplicable(course, plan);
}

function createTermTemplateDataset(
  termId: string,
  defaultCourses: Course[],
): CourseDataset | null {
  const template = TERM_TEMPLATES.find((term) => term.id === termId);
  if (!template) return null;
  return {
    id: template.id,
    label: template.label,
    shortLabel: template.shortLabel,
    courses:
      template.id === DEFAULT_TERM_ID
        ? defaultCourses
        : template.id === '2027-spring'
          ? springDefaultCourses
          : [],
    updatedAt: '',
    audience: '2026 级研一新生专用',
  };
}

type ConflictSlot = {
  day: string;
  start: number;
  end: number;
  weeks: number[];
};

type ConflictPair = {
  left: Course;
  right: Course;
  slots: ConflictSlot[];
};

type ExamBucketId = 'closed' | 'open' | 'report' | 'practical' | 'other';

type ExamBucket = {
  id: ExamBucketId;
  label: string;
  description: string;
  tone: string;
};

type NoticeSection = {
  title: string;
  items: Array<{ label: string; detail: string }>;
};

type WebMcpContext = {
  registerTool: (
    tool: {
      name: string;
      title: string;
      description: string;
      inputSchema: Record<string, unknown>;
      annotations: {
        readOnlyHint: boolean;
        untrustedContentHint: boolean;
      };
      execute: (input: unknown) => unknown;
    },
    options: { signal: AbortSignal },
  ) => void | Promise<void>;
};

type BackupPayload = {
  version: number;
  app: 'HIAS-CSA';
  savedAt: string;
  activeTermId: string;
  /** v2 备份没有此字段，导入时沿用当前培养方向。 */
  programPlanId?: string;
  customDatasets: CourseDataset[];
  selectedByTerm: Record<string, string[]>;
  designationsByTerm: Record<string, Record<string, CourseDesignation>>;
  programPlans: ProgramPlan[];
  historicalRecords: HistoricalRecord[];
  englishExemptionStatus: ExemptionStatus;
};

const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

// 默认作息：13 节，与小程序保持一致；每节 45 分钟
const PERIOD_STARTS = [
  '08:30',
  '09:20',
  '10:25',
  '11:15',
  '13:30',
  '14:20',
  '15:25',
  '16:15',
  '17:05',
  '18:30',
  '19:20',
  '20:15',
  '21:05',
];
const LESSON_MINUTES = 45;
const DEFAULT_TERM_START = '2026-08-31';

function minutesOfTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function weekOfDate(termStart: string, now: Date) {
  const start = new Date(`${termStart}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 1;
  const diffDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return Math.min(20, Math.max(1, Math.floor(diffDays / 7) + 1));
}

function currentPeriodState(now: Date) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (let index = 0; index < PERIOD_STARTS.length; index += 1) {
    const start = minutesOfTime(PERIOD_STARTS[index]);
    const end = start + LESSON_MINUTES;
    if (minutes >= start && minutes < end) {
      return {
        period: index + 1,
        progress: (minutes - start) / LESSON_MINUTES,
        phase: 'during' as const,
      };
    }
    if (minutes < start) {
      return { period: index + 1, progress: 0, phase: 'before' as const };
    }
  }
  return { period: 0, progress: 0, phase: 'after' as const };
}

function periodRangeText(start: number, end: number) {
  const from = PERIOD_STARTS[start - 1];
  const endMinutes = minutesOfTime(PERIOD_STARTS[end - 1]) + LESSON_MINUTES;
  const to = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(
    endMinutes % 60,
  ).padStart(2, '0')}`;
  return `${from}–${to}`;
}
const PAGE_SIZE = 24;
const EXAM_BUCKETS: ExamBucket[] = [
  {
    id: 'closed',
    label: '闭卷考试',
    description: '需要集中复习与笔试准备',
    tone: 'rose',
  },
  {
    id: 'open',
    label: '开卷考试',
    description: '重在资料整理与理解应用',
    tone: 'blue',
  },
  {
    id: 'report',
    label: '报告 / 论文',
    description: '需要持续阅读、写作或汇报',
    tone: 'amber',
  },
  {
    id: 'practical',
    label: '实践 / 技能',
    description: '以操作、设计或技能考核为主',
    tone: 'emerald',
  },
  {
    id: 'other',
    label: '其他考核',
    description: '以课程文件中的具体说明为准',
    tone: 'slate',
  },
];
const NOTICE_SECTIONS: NoticeSection[] = [
  {
    title: '关键时间节点',
    items: [
      {
        label: '网络选课开始',
        detail: '2026 年 9 月 4 日 12:30',
      },
      {
        label: '选课提交与审核截止',
        detail:
          '2026 年 9 月 18 日 12:30；提交后还需完成导师、培养单位和院系审核。',
      },
      {
        label: '增选课程',
        detail:
          '课程开课两周内提出申请，并关注各审核角色在提交后 10 天内完成审核。',
      },
      {
        label: '退选课程',
        detail: '课程学时完成一半前提出申请；超过时限原则上不再受理。',
      },
      {
        label: '学位课属性变更',
        detail: '课程考核前 10 天提出申请，考核后不能变更。',
      },
    ],
  },
  {
    title: '学分与课程认定',
    items: [
      {
        label: '学期选课量',
        detail:
          '秋季、春季学期原则上均不少于 10 学分；HIAS 讲堂和科学前沿讲座学分不计入该门槛，夏季学期按需选课。',
      },
      {
        label: '核心课与专业课',
        detail:
          '硕士和直博生至少选择 2 门核心课（编号第14位为 1 或 2）和 2 门专业课（编号第14位为 3）作为学位课，具体以个人培养方案为准。',
      },
      {
        label: '非学位课程',
        detail:
          '课程编号第14位为 4、5、6、7 的研讨、实验、实践和科学前沿讲座只能作为非学位课修读；HIAS讲堂同样不能设置为学位课，但归入公共选修。编号第14位为 B/X 的公共课程也不计入专业学位课。',
      },
      {
        label: '专业硕士公选课',
        detail:
          '专业型硕士公共选修体系至少 3 学分，其中普通公共选修至少 2 学分、创新创业模块 1 学分；创新创业学分已包含在公共选修体系内，不再额外叠加。',
      },
      {
        label: '体育类公选课',
        detail: '每学期限选 1 门；课程编号第 14 位为 X 的课程属于公共选修课。',
      },
    ],
  },
  {
    title: '选课与成绩提醒',
    items: [
      {
        label: '确认前检查',
        detail:
          '在导师和培养单位指导下确定学位/非学位属性，提交后及时提醒导师完成审核；未完成提交或审核的选课可能无法进入名单。',
      },
      {
        label: '课程评估',
        detail:
          '课程进行到约 2/3 时开始课程评估，授课教师学时完成一半后进行教师评估；未按时评估可能影响成绩查询。',
      },
      {
        label: '考试信息',
        detail:
          '考试日期和具体安排以选课系统及学校通知为准；本页的考试压力视图只按课程文件中的考核方式分类。',
      },
      {
        label: '问题咨询',
        detail:
          '其它选课问题可咨询杭高院教务处：0571-86088963；选课系统登录问题可咨询网络中心：010-88256622。',
      },
    ],
  },
];
const COURSE_COLORS = [
  ['#dff2ee', '#147d6f'],
  ['#e9e5fb', '#6251a4'],
  ['#ffe8dd', '#a85834'],
  ['#dceafb', '#326da8'],
  ['#f8edca', '#91701e'],
  ['#f3dfe9', '#9c4b72'],
];

function designationLabel(value: CourseDesignation) {
  if (value === 'degree') return '学位课';
  if (value === 'non-degree') return '非学位课';
  return '未确定';
}

function englishStatusLabel(value: ExemptionStatus) {
  return value === 'approved'
    ? '已获得英语免修免考资格'
    : '未获得英语免修免考资格';
}

function intersects<T>(left: T[], right: T[]) {
  const lookup = new Set(left);
  return right.some((item) => lookup.has(item));
}

function schedulesConflict(left: Schedule, right: Schedule) {
  return (
    left.dayIndex === right.dayIndex &&
    left.start <= right.end &&
    right.start <= left.end &&
    intersects(left.weeks, right.weeks)
  );
}

function coursesConflict(left: Course, right: Course) {
  if (isPlannedCourse(left) || isPlannedCourse(right)) return false;
  return left.schedules.some((a) =>
    right.schedules.some((b) => schedulesConflict(a, b)),
  );
}

function getExamBucket(examMode: string): ExamBucketId {
  if (/闭卷/.test(examMode)) return 'closed';
  if (/开卷/.test(examMode)) return 'open';
  if (/报告|论文|综述|汇报|大作业/.test(examMode)) return 'report';
  if (/实践|技能|实验|设计|作品|答辩/.test(examMode)) return 'practical';
  return 'other';
}

function courseConflictsInWeek(left: Course, right: Course, week: number) {
  if (isPlannedCourse(left) || isPlannedCourse(right)) return false;
  return left.schedules.some((a) =>
    right.schedules.some(
      (b) =>
        a.dayIndex === b.dayIndex &&
        a.start <= b.end &&
        b.start <= a.end &&
        a.weeks.includes(week) &&
        b.weeks.includes(week),
    ),
  );
}

function getConflictSlots(left: Course, right: Course) {
  const slots: ConflictSlot[] = [];
  if (isPlannedCourse(left) || isPlannedCourse(right)) return slots;
  left.schedules.forEach((a) => {
    right.schedules.forEach((b) => {
      if (!schedulesConflict(a, b)) return;
      const weeks = a.weeks.filter((item) => b.weeks.includes(item));
      slots.push({
        day: a.day,
        start: Math.max(a.start, b.start),
        end: Math.min(a.end, b.end),
        weeks,
      });
    });
  });
  return slots;
}

function formatWeekRanges(weeks: number[]) {
  if (!weeks.length) return '周次待定';
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let previous = sorted[0];
  for (let index = 1; index <= sorted.length; index += 1) {
    const current = sorted[index];
    if (current === previous + 1) {
      previous = current;
      continue;
    }
    ranges.push(start === previous ? String(start) : `${start}-${previous}`);
    start = current;
    previous = current;
  }
  return `第${ranges.join('、')}周`;
}

function formatConflictSlot(slot: ConflictSlot) {
  const periods =
    slot.start === slot.end
      ? `第${slot.start}节`
      : `第${slot.start}-${slot.end}节`;
  return `${slot.day} ${periods} · ${formatWeekRanges(slot.weeks)}`;
}

function formatCredits(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatRequirementProgress(
  actual: number,
  target: number | null | undefined,
) {
  return target === null || target === undefined
    ? `${formatCredits(actual)} 学分 / 待核验`
    : `${formatCredits(actual)} / ${formatCredits(target)} 学分`;
}

function formatEnrollment(course: Course) {
  if (course.scheduleStatus === 'planned') {
    return '名额与选课人数待春季正式课表公布';
  }
  const capacity =
    course.capacity !== null && course.capacity > 0 ? course.capacity : null;
  const enrolled =
    course.enrolled !== null && course.enrolled > 0 ? course.enrolled : null;
  if (capacity && enrolled !== null) {
    return `余量 ${Math.max(0, capacity - enrolled)} / ${capacity}（非实时）`;
  }
  if (capacity) return `限选人数 ${capacity} · 已选人数暂无`;
  if (enrolled !== null) return `已选人数 ${enrolled} · 限选人数未提供`;
  return '名额信息未提供';
}

function formatCourseCode(course: Course) {
  if (course.officialCode) return course.officialCode;
  return course.scheduleStatus === 'planned'
    ? '春季计划课程，正式课程编码待公布'
    : '课程编码待核验';
}

function courseColor(courseId: string) {
  let hash = 0;
  for (const character of courseId) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return COURSE_COLORS[Math.abs(hash) % COURSE_COLORS.length];
}

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function templateWeekText(schedule: Schedule) {
  return schedule.weeksText
    .trim()
    .replace(/^第/, '')
    .replace(/周$/, '')
    .replaceAll(',', '、');
}

function isCourse(value: unknown): value is Course {
  if (!value || typeof value !== 'object') return false;
  const course = value as Partial<Course>;
  return (
    typeof course.id === 'string' &&
    typeof course.code === 'string' &&
    typeof course.name === 'string' &&
    typeof course.credits === 'number' &&
    Number.isFinite(course.credits) &&
    course.credits >= 0 &&
    typeof course.englishName === 'string' &&
    typeof course.college === 'string' &&
    typeof course.category === 'string' &&
    typeof course.level === 'string' &&
    typeof course.subject === 'string' &&
    typeof course.hours === 'string' &&
    (course.capacity === null ||
      (typeof course.capacity === 'number' &&
        Number.isFinite(course.capacity) &&
        course.capacity >= 0)) &&
    (course.enrolled === null ||
      (typeof course.enrolled === 'number' &&
        Number.isFinite(course.enrolled) &&
        course.enrolled >= 0)) &&
    typeof course.teachingMode === 'string' &&
    typeof course.examMode === 'string' &&
    typeof course.teacher === 'string' &&
    (course.officialCode === undefined ||
      course.officialCode === null ||
      typeof course.officialCode === 'string') &&
    (course.canonicalCourseId === undefined ||
      typeof course.canonicalCourseId === 'string') &&
    (course.scheduleStatus === undefined ||
      course.scheduleStatus === 'confirmed' ||
      course.scheduleStatus === 'planned') &&
    (course.dataStatus === undefined ||
      course.dataStatus === 'official_schedule' ||
      course.dataStatus === 'planned_course') &&
    (course.applicablePrograms === undefined ||
      (Array.isArray(course.applicablePrograms) &&
        course.applicablePrograms.every((item) => typeof item === 'string'))) &&
    (course.applicableStudentTracks === undefined ||
      (Array.isArray(course.applicableStudentTracks) &&
        course.applicableStudentTracks.every(
          (item) => typeof item === 'string',
        ))) &&
    Array.isArray(course.schedules) &&
    course.schedules.every((schedule) => {
      if (!schedule || typeof schedule !== 'object') return false;
      const item = schedule as Partial<Schedule>;
      return (
        typeof item.day === 'string' &&
        typeof item.dayIndex === 'number' &&
        Number.isInteger(item.dayIndex) &&
        item.dayIndex >= -1 &&
        item.dayIndex <= 6 &&
        typeof item.start === 'number' &&
        Number.isFinite(item.start) &&
        typeof item.end === 'number' &&
        Number.isFinite(item.end) &&
        item.start >= 0 &&
        item.end >= 0 &&
        item.start <= item.end &&
        Array.isArray(item.weeks) &&
        item.weeks.every(
          (weekValue) =>
            Number.isInteger(weekValue) && weekValue >= 1 && weekValue <= 20,
        ) &&
        typeof item.weeksText === 'string' &&
        typeof item.periodText === 'string' &&
        typeof item.room === 'string'
      );
    })
  );
}

function validateCourseRows(rawCourses: unknown[]) {
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const errors: string[] = [];

  rawCourses.forEach((value, index) => {
    const row = index + 1;
    if (!isCourse(value)) {
      errors.push(`第 ${row} 门课程的字段不完整或格式不正确`);
      return;
    }
    if ([value.id, value.name, value.category].some((field) => !field.trim())) {
      errors.push(`第 ${row} 门课程包含空的关键字段`);
    }
    if (
      value.capacity !== null &&
      value.enrolled !== null &&
      value.capacity > 0 &&
      value.enrolled > value.capacity
    ) {
      errors.push(
        `第 ${row} 门课程的已选人数超过限选人数：${value.enrolled}/${value.capacity}`,
      );
    }
    if (seenIds.has(value.id))
      errors.push(`第 ${row} 门课程的 id 重复：${value.id}`);
    const sectionCode = (value.officialCode || value.code).trim();
    if (sectionCode && seenCodes.has(sectionCode)) {
      errors.push(`第 ${row} 门课程的课程编码重复：${value.code}`);
    }
    seenIds.add(value.id);
    if (sectionCode) seenCodes.add(sectionCode);
    value.schedules.forEach((schedule, scheduleIndex) => {
      if (schedule.dayIndex >= 0 && (schedule.start < 1 || schedule.end > 13)) {
        errors.push(
          `第 ${row} 门课程的第 ${scheduleIndex + 1} 条上课安排节次超出 1—13 节`,
        );
      }
    });
  });

  if (errors.length) {
    const preview = errors.slice(0, 6).join('；');
    throw new Error(
      `课程数据校验失败：${preview}${errors.length > 6 ? `（另有 ${errors.length - 6} 项问题）` : ''}`,
    );
  }
}

function isProgramPlan(value: unknown): value is ProgramPlan {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Partial<ProgramPlan>;
  const isNonNegativeNumber = (candidate: unknown) =>
    typeof candidate === 'number' &&
    Number.isFinite(candidate) &&
    candidate >= 0;
  const textFields = [
    plan.id,
    plan.label,
    plan.degree,
    plan.program,
    plan.code,
  ];
  const creditFields = [
    plan.totalCredits,
    plan.publicRequiredCredits,
    plan.publicRequiredDegreeCredits,
    plan.publicRequiredNonDegreeCredits,
    plan.degreeCourseCredits,
    plan.professionalNonDegreeCredits,
    plan.publicElectiveCredits,
    plan.innovationCredits,
    plan.coreMinimum,
    plan.professionalMinimum,
  ];
  return (
    textFields.every((value) => typeof value === 'string' && value.trim()) &&
    [
      plan.degreeCourseCredits,
      plan.coreMinimum,
      plan.professionalMinimum,
    ].every(isNonNegativeNumber) &&
    (plan.totalCredits === null || isNonNegativeNumber(plan.totalCredits)) &&
    (plan.publicElectiveCredits === null ||
      isNonNegativeNumber(plan.publicElectiveCredits)) &&
    creditFields.every(
      (value) =>
        value === undefined || value === null || isNonNegativeNumber(value),
    ) &&
    (plan.publicRequiredCredits === null ||
      isNonNegativeNumber(plan.publicRequiredCredits)) &&
    (plan.publicRequiredDegreeCredits === undefined ||
      plan.publicRequiredDegreeCredits === null ||
      isNonNegativeNumber(plan.publicRequiredDegreeCredits)) &&
    (plan.publicRequiredNonDegreeCredits === undefined ||
      plan.publicRequiredNonDegreeCredits === null ||
      isNonNegativeNumber(plan.publicRequiredNonDegreeCredits)) &&
    (plan.professionalNonDegreeCredits === null ||
      isNonNegativeNumber(plan.professionalNonDegreeCredits)) &&
    (plan.innovationCredits === null ||
      isNonNegativeNumber(plan.innovationCredits)) &&
    Array.isArray(plan.coreCourses) &&
    plan.coreCourses.length > 0 &&
    plan.coreCourses.every(
      (course) => typeof course === 'string' && course.trim(),
    ) &&
    Array.isArray(plan.professionalCourses) &&
    plan.professionalCourses.length > 0 &&
    plan.professionalCourses.every(
      (course) => typeof course === 'string' && course.trim(),
    ) &&
    (plan.source === undefined || typeof plan.source === 'string') &&
    (plan.updatedAt === undefined || typeof plan.updatedAt === 'string') &&
    (plan.note === undefined || typeof plan.note === 'string') &&
    (plan.college === undefined ||
      (typeof plan.college === 'string' && plan.college.trim().length > 0)) &&
    (plan.requiredPublicRequiredNonDegreeCourses === undefined ||
      (Array.isArray(plan.requiredPublicRequiredNonDegreeCourses) &&
        plan.requiredPublicRequiredNonDegreeCourses.every(
          (course) => typeof course === 'string' && course.trim(),
        ))) &&
    (plan.studentTrack === undefined ||
      ['masters', 'general_phd', 'direct_phd', 'combined_phd'].includes(
        plan.studentTrack,
      )) &&
    (plan.degreeStructureStatus === undefined ||
      ['confirmed', 'verification'].includes(plan.degreeStructureStatus)) &&
    (plan.specialRules === undefined ||
      (Array.isArray(plan.specialRules) &&
        plan.specialRules.every(
          (rule) =>
            rule &&
            typeof rule.id === 'string' &&
            typeof rule.label === 'string' &&
            (rule.degreeOnly === undefined ||
              typeof rule.degreeOnly === 'boolean') &&
            (rule.courseType === undefined ||
              ['core', 'professional'].includes(rule.courseType)) &&
            (rule.allowedLevels === undefined ||
              (Array.isArray(rule.allowedLevels) &&
                rule.allowedLevels.every(
                  (level) => typeof level === 'string' && level.trim(),
                ))) &&
            Array.isArray(rule.courseNames) &&
            rule.courseNames.every(
              (course) => typeof course === 'string' && course.trim(),
            ) &&
            (rule.type === 'requiredCourse' ||
              ((rule.type === 'atLeastOneOf' ||
                rule.type === 'minimumCourseCount') &&
                typeof rule.minimum === 'number' &&
                Number.isFinite(rule.minimum) &&
                rule.minimum >= 0)),
        )))
  );
}

function parseProgramPlans(text: string): ProgramPlan[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('培养方案文件不是有效的 JSON。');
  }
  const record =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  const rawPlans = Array.isArray(parsed) ? parsed : record?.plans;
  if (!Array.isArray(rawPlans) || !rawPlans.length) {
    throw new Error(
      '没有找到培养方案数组。请上传方案数组或包含 plans 字段的 JSON。',
    );
  }
  if (!rawPlans.every(isProgramPlan)) {
    throw new Error(
      '培养方案字段不完整，至少需要 id、label、degree、program、code、学分要求和课程名称列表。',
    );
  }
  const ids = rawPlans.map((plan) => plan.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error('培养方案 id 不能重复，请检查导入文件。');
  }
  return rawPlans;
}

function termIdFromLabel(label: string) {
  const normalized = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'imported-' + Date.now();
}

function parseCourseDataset(text: string, fileName: string): CourseDataset {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('数据文件不是有效的 JSON。请使用课程数据 courses.json。');
  }

  const isObject =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed);
  const record = isObject ? (parsed as Record<string, unknown>) : null;
  const rawCourses = Array.isArray(parsed) ? parsed : record?.courses;
  if (!Array.isArray(rawCourses) || !rawCourses.length) {
    throw new Error(
      '没有找到课程数组。支持直接上传 courses.json，或上传包含 courses 字段的 JSON 文件。',
    );
  }
  validateCourseRows(rawCourses);
  const normalizedCourses = (rawCourses as Course[]).map((course) => ({
    ...course,
    scheduleStatus: course.scheduleStatus ?? 'confirmed',
    dataStatus: course.dataStatus ?? 'official_schedule',
    officialCode:
      course.officialCode ??
      (isPlaceholderCourseCode(course.code) ? null : course.code),
  }));

  const baseName = fileName.replace(/\.[^/.]+$/, '').trim();
  const labelValue =
    (typeof record?.label === 'string' && record.label.trim()) ||
    (typeof record?.termLabel === 'string' && record.termLabel.trim()) ||
    (typeof record?.term === 'string' && record.term.trim()) ||
    baseName ||
    '导入课程数据';
  const idValue =
    (typeof record?.termId === 'string' && record.termId.trim()) || labelValue;

  return {
    id: termIdFromLabel(idValue),
    label: labelValue,
    courses: mergeCourseRows(normalizedCourses),
    updatedAt: new Date().toISOString(),
    audience:
      typeof record?.audience === 'string' && record.audience.trim()
        ? record.audience.trim()
        : undefined,
  };
}

function ScheduleLines({ schedules }: { schedules: Schedule[] }) {
  if (!schedules.length) {
    return (
      <p className="text-xs leading-5 text-slate-500">
        上课时间与地点待定，请以选课系统公布的最新安排为准。
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      {schedules.map((schedule, index) => {
        const dayLabel = schedule.day || '';
        // periodText 形如“周四(3-4)”，把开头的周几拆出来单独强调
        const periodSuffix = schedule.periodText.startsWith(dayLabel)
          ? schedule.periodText.slice(dayLabel.length)
          : schedule.periodText;
        return (
          <div
            className="schedule-line flex flex-wrap items-center gap-x-2 gap-y-1"
            key={`${schedule.periodText}-${index}`}
          >
            <span className="schedule-period inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-900">{dayLabel}</span>
              {periodSuffix && (
                <span className="text-slate-600">{periodSuffix}</span>
              )}
            </span>
            <span className="schedule-weeks text-slate-500">
              {schedule.weeksText}
            </span>
            <span className="schedule-room inline-flex items-center gap-1 text-slate-500">
              <MapPin className="size-3.5" /> {schedule.room}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function CourseExplorer({
  initialCourses: defaultCourses,
}: {
  initialCourses: Course[];
}) {
  const [customDatasets, setCustomDatasets] = useState<CourseDataset[]>([]);
  const [activeTermId, setActiveTermId] = useState(DEFAULT_TERM_ID);
  const [selectedByTerm, setSelectedByTerm] = useState<
    Record<string, string[]>
  >({});
  const [designationsByTerm, setDesignationsByTerm] = useState<
    Record<string, Record<string, CourseDesignation>>
  >({});
  const [catalogNavigation, dispatchCatalog] = useReducer(
    catalogNavigationReducer,
    DEFAULT_TERM_ID,
    createCatalogNavigation,
  );
  const {
    query,
    college,
    subject,
    category,
    day,
    onlySelected,
    onlyNoConflict,
    scope: planScope,
    visibleCount,
  } = catalogNavigation.current;
  const patchCatalog = (patch: Partial<CatalogBrowse>) =>
    dispatchCatalog({ type: 'patch', patch });
  const setQuery = (query: string) => patchCatalog({ query });
  const setCollege = (college: string) => patchCatalog({ college });
  const setSubject = (subject: string) => patchCatalog({ subject });
  const setCategory = (category: string) => patchCatalog({ category });
  const setDay = (day: string) => patchCatalog({ day });
  const setOnlyNoConflict = (onlyNoConflict: boolean) =>
    patchCatalog({ onlyNoConflict });
  const [catalogLayout, setCatalogLayout] = useState<'list' | 'cards'>('list');
  const [workspaceMode, setWorkspaceMode] = useState<'catalog' | 'timetable'>(
    'catalog',
  );
  const [mobilePlanOpen, setMobilePlanOpen] = useState(false);
  const [verticalNavigation, setVerticalNavigation] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1025px)');
    const sync = () => setVerticalNavigation(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // 主题：墨绿学院风（默认）/ 学院蓝；深浅色跟随系统，可手动覆盖
  const [themeTone, setThemeTone] = useState<'ink' | 'blue'>('ink');
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => {
    let tone: 'ink' | 'blue' = 'ink';
    let dark = false;
    try {
      const storedTone = window.localStorage.getItem('hias-theme-v1');
      if (storedTone === 'blue' || storedTone === 'ink') tone = storedTone;
      const storedDark = window.localStorage.getItem('hias-dark-v1');
      if (storedDark === 'dark') dark = true;
      else if (storedDark === 'light') dark = false;
      else dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const params = new URLSearchParams(window.location.search);
      if (params.get('theme') === 'blue') tone = 'blue';
      if (params.get('theme') === 'ink') tone = 'ink';
    } catch {
      // 隐私模式下读取失败时保持默认值
    }
    // 延后到下一个宏任务写入，避免在 effect 体内同步 setState 触发级联渲染。
    // 不用 requestAnimationFrame：页面在后台标签时 rAF 不触发，主题会不生效。
    const timer = window.setTimeout(() => {
      setThemeTone(tone);
      setDarkMode(dark);
      setThemeReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!themeReady) return;
    const root = document.documentElement;
    root.dataset.theme = themeTone;
    root.classList.toggle('dark', darkMode);
    try {
      // URL 带 theme 参数时只影响本次预览，不覆盖用户记忆
      if (!new URLSearchParams(window.location.search).get('theme')) {
        if (!new URLSearchParams(window.location.search).get('theme')) {
        if (!new URLSearchParams(window.location.search).get('theme')) {
        window.localStorage.setItem('hias-theme-v1', themeTone);
      }
      }
      }
      window.localStorage.setItem('hias-dark-v1', darkMode ? 'dark' : 'light');
    } catch {
      // 写入失败不影响本次会话
    }
  }, [themeTone, darkMode, themeReady]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState<
    'loading' | 'saved' | 'synced' | 'error'
  >('loading');
  const [dataMessage, setDataMessage] = useState('');
  const [dataError, setDataError] = useState('');
  const [view, setViewState] = useState<
    'courses' | 'guide' | 'notice' | 'exams' | 'data'
  >('courses');
  useEffect(() => {
    if (view !== 'courses' || workspaceMode !== 'catalog') return;
    const frame = window.requestAnimationFrame(() =>
      window.scrollTo({ top: catalogNavigation.restoreY, behavior: 'instant' }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [
    catalogNavigation.revision,
    catalogNavigation.restoreY,
    view,
    workspaceMode,
  ]);
  useEffect(() => {
    if (activeTermId !== catalogNavigation.termId)
      dispatchCatalog({
        type: 'term',
        termId: activeTermId,
        scrollY:
          view === 'courses' && workspaceMode === 'catalog' && !onlySelected
            ? window.scrollY
            : catalogNavigation.current.scrollY,
      });
  }, [
    activeTermId,
    catalogNavigation.termId,
    catalogNavigation.current.scrollY,
    view,
    workspaceMode,
    onlySelected,
  ]);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [customProgramPlans, setCustomProgramPlans] = useState<ProgramPlan[]>(
    [],
  );
  const [programPlanId, setProgramPlanId] = useState('optical-master');
  const [programPlanPickerOpen, setProgramPlanPickerOpen] = useState(false);
  const [programPlanPickerCollege, setProgramPlanPickerCollege] = useState<
    string | null
  >(null);
  const [programPlanMessage, setProgramPlanMessage] = useState('');
  const [programPlanError, setProgramPlanError] = useState('');
  const [week, setWeek] = useState(() =>
    weekOfDate(DEFAULT_TERM_START, new Date()),
  );
  const [termStartDate, setTermStartDate] = useState(DEFAULT_TERM_START);
  const [nowTick, setNowTick] = useState(() => new Date());
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem('hias-term-start-v1');
    } catch {
      stored = null;
    }
    if (!stored || !/^\d{4}-\d{2}-\d{2}$/.test(stored)) return;
    const timer = window.setTimeout(() => {
      setTermStartDate(stored as string);
      setWeek(weekOfDate(stored as string, new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const currentWeek = weekOfDate(termStartDate, nowTick);
  const todayIndex = (nowTick.getDay() + 6) % 7;
  const periodState = currentPeriodState(nowTick);
  const isCurrentWeek = week === currentWeek;
  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [historicalRecords, setHistoricalRecords] = useState<
    HistoricalRecord[]
  >([]);
  const [englishExemptionStatus, setEnglishExemptionStatus] =
    useState<ExemptionStatus>('normal');
  const [selectionMessage, setSelectionMessage] = useState('');
  // 选课操作提示（加入/移除/替换/清空等）3 秒后自动消失
  useEffect(() => {
    if (!selectionMessage) return;
    const timer = window.setTimeout(() => setSelectionMessage(''), 3000);
    return () => window.clearTimeout(timer);
  }, [selectionMessage]);
  // 移动端：切换视图后把当前激活的顶部 Tab 横向滚入可视区
  useEffect(() => {
    const active = document.querySelector<HTMLElement>(
      '.workspace-tab[data-active]',
    );
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [view]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackContext, setFeedbackContext] =
    useState<FeedbackContext | null>(null);
  const [exportReminderOpen, setExportReminderOpen] = useState(false);
  const [isInitialSetup, setIsInitialSetup] = useState(false);
  const [setupBannerDismissed, setSetupBannerDismissed] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [sportsLimitOpen, setSportsLimitOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [undoSelection, setUndoSelection] = useState<{
    termId: string;
    ids: string[];
    designations: Record<string, CourseDesignation>;
  } | null>(null);
  const [recommendationDialogOpen, setRecommendationDialogOpen] =
    useState(false);
  const [allowCrossMajorRecommendations, setAllowCrossMajorRecommendations] =
    useState(false);
  const [pendingRecommendation, setPendingRecommendation] =
    useState<RecommendationPlan | null>(null);
  const [dataManagementMessage, setDataManagementMessage] = useState('');
  const [dataManagementError, setDataManagementError] = useState('');
  const [lectureConfirmation, setLectureConfirmation] = useState<{
    key: string;
    revoke: boolean;
  } | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    payload: BackupPayload;
    summary: string[];
  } | null>(null);
  const [historyDraft, setHistoryDraft] = useState({
    term: '',
    courseName: '',
    courseCode: '',
    credits: '',
    category: '公共必修课',
    designation: 'unknown' as HistoricalRecord['designation'],
    module: 'unknown' as HistoricalModule,
    level: '',
  });
  const [hiasDraft, setHiasDraft] = useState({
    term: '',
    attendanceCount: '',
    kind: 'hias' as 'hias' | 'frontier',
  });
  const dataFileRef = useRef<HTMLInputElement>(null);
  const programPlanFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);
  const persistStorage = useCallback((entries: Array<[string, string]>) => {
    try {
      entries.forEach(([key, value]) =>
        window.localStorage.setItem(key, value),
      );
      // Publish storage completion after the current batch of writes, rather
      // than causing a synchronous render midway through persistence effects.
      queueMicrotask(() => setStorageStatus('saved'));
      return true;
    } catch {
      queueMicrotask(() => setStorageStatus('error'));
      return false;
    }
  }, []);
  const activeDataset =
    customDatasets.find((dataset) => dataset.id === activeTermId) ??
    createTermTemplateDataset(activeTermId, defaultCourses) ??
    createTermTemplateDataset(DEFAULT_TERM_ID, defaultCourses)!;
  const isDefaultTerm = activeDataset.id === DEFAULT_TERM_ID;
  const roomCorrection = correctKnownRooms(
    activeDataset.id,
    activeDataset.courses,
  );
  const activeTermDisplayLabel =
    activeDataset.shortLabel || activeDataset.label;
  const audienceLabel =
    activeDataset.audience ||
    (isDefaultTerm ? '2026 级研一新生专用' : '适用对象以课程数据说明为准');
  const heroDescription = isDefaultTerm
    ? '课程数据依据已整理的 2026 年秋季课表与培养方案材料，仅供参考，用于帮助大家模拟选课、查看冲突与规划学分；最终课程安排请以学校正式通知和选课系统为准。'
    : activeDataset.id === '2027-spring' &&
        activeDataset.courses.length &&
        activeDataset.courses.every(isPlannedCourse)
      ? '当前显示依据 2026—2027 培养方案整理的春季计划课程，不是 2027 春季正式课表；具体课程编码、班次、时间、教室、名额和最终开设情况以春季教务系统为准。'
      : activeDataset.courses.length
        ? `当前使用“${activeDataset.label}”课程数据，仅供参考，用于模拟选课、查看冲突与规划学分；适用年级、培养要求和最终课程安排请以对应学校通知及选课系统为准。`
        : `当前为“${activeDataset.label}”学期模板，尚未载入课程数据；可在“数据管理”中导入本学期课表。培养要求、选课规则和最终课程安排请以对应学校通知及选课系统为准。`;
  const initialCourses = useMemo(
    () => activeDataset.courses.map(normalizeCourseForApp),
    [activeDataset.courses],
  );
  const availableDatasets = useMemo(() => {
    const datasetMap = new Map<string, CourseDataset>();
    TERM_TEMPLATES.forEach((term) => {
      const dataset = createTermTemplateDataset(term.id, defaultCourses);
      if (dataset) datasetMap.set(term.id, dataset);
    });
    customDatasets.forEach((dataset) => datasetMap.set(dataset.id, dataset));
    return [...datasetMap.values()];
  }, [customDatasets, defaultCourses]);
  const futureSpringCourses = useMemo(
    () =>
      activeTermId === DEFAULT_TERM_ID
        ? availableDatasets
            .find((dataset) => dataset.id === '2027-spring')
            ?.courses.map(normalizeCourseForApp)
        : undefined,
    [activeTermId, availableDatasets],
  );
  const selectedIds = selectedByTerm[activeTermId] ?? EMPTY_SELECTED_IDS;
  const activeDesignations =
    designationsByTerm[activeTermId] ?? EMPTY_DESIGNATIONS;
  const allSelectedCourses = useMemo(() => {
    const selected: Course[] = [];
    availableDatasets.forEach((dataset) => {
      const ids = new Set(selectedByTerm[dataset.id] ?? []);
      dataset.courses.map(normalizeCourseForApp).forEach((course) => {
        if (!ids.has(course.id)) return;
        if (!selected.some((item) => coursesShareIdentity(item, course))) {
          selected.push(course);
        }
      });
    });
    return selected;
  }, [availableDatasets, selectedByTerm]);
  const allSelectedDesignations = useMemo(() => {
    const merged: Record<string, CourseDesignation> = {};
    const seen: Course[] = [];
    availableDatasets.forEach((dataset) => {
      dataset.courses
        .filter((course) => selectedByTerm[dataset.id]?.includes(course.id))
        .forEach((course) => {
          if (seen.some((other) => coursesShareIdentity(course, other))) return;
          seen.push(course);
          const value = getStoredCourseDesignation(
            course,
            designationsByTerm[dataset.id] ?? {},
          );
          const representative =
            allSelectedCourses.find((other) =>
              coursesShareIdentity(course, other),
            ) ?? course;
          if (value !== undefined)
            merged[designationLookupKey(representative)] = value;
        });
    });
    return merged;
  }, [
    availableDatasets,
    selectedByTerm,
    designationsByTerm,
    allSelectedCourses,
  ]);
  const selectedIdsRef = useRef(selectedIds);
  const availableProgramPlans = useMemo(() => {
    const planMap = new Map<string, ProgramPlan>();
    [...PROGRAM_PLANS, ...customProgramPlans].forEach((plan) =>
      planMap.set(plan.id, plan),
    );
    return [...planMap.values()];
  }, [customProgramPlans]);
  const programPlanGroups = useMemo(() => {
    const groupedPlans = new Map(
      groupProgramPlansByCollege(availableProgramPlans),
    );
    const directoryLabels = new Set(
      COLLEGE_DIRECTORY.map((entry) => entry.label),
    );
    const groups = COLLEGE_DIRECTORY.map(({ id, label }) => ({
      id,
      label,
      plans: groupedPlans.get(label) ?? [],
    }));
    [...groupedPlans.entries()]
      .filter(([label]) => !directoryLabels.has(label))
      .forEach(([label, plans]) => {
        groups.push({ id: 'custom-' + label, label, plans });
      });
    return groups;
  }, [availableProgramPlans]);
  const activePlan =
    availableProgramPlans.find((plan) => plan.id === programPlanId) ??
    availableProgramPlans[0] ??
    PROGRAM_PLANS[0];
  const activeProgramCollege = getProgramPlanCollege(activePlan);
  const expandedProgramGroup = programPlanGroups.find(
    (group) => group.label === programPlanPickerCollege,
  );

  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);

  useEffect(() => {
    // Restore one complete snapshot in a cancellable startup task. Persistence
    // stays gated by storageReady until every restored field has been applied.
    const restoration = window.setTimeout(() => {
      const storedDatasets = window.localStorage.getItem(
        COURSE_DATASETS_STORAGE_KEY,
      );
      const storedActiveTerm = window.localStorage.getItem(
        ACTIVE_TERM_STORAGE_KEY,
      );
      const storedSelections = window.localStorage.getItem(
        SELECTED_BY_TERM_STORAGE_KEY,
      );
      const storedDesignations = window.localStorage.getItem(
        DESIGNATIONS_BY_TERM_STORAGE_KEY,
      );
      const legacySelected = window.localStorage.getItem(
        LEGACY_SELECTED_STORAGE_KEY,
      );
      const storedProgramPlans = window.localStorage.getItem(
        PROGRAM_PLANS_STORAGE_KEY,
      );
      const storedHistoricalRecords = window.localStorage.getItem(
        HISTORICAL_RECORDS_STORAGE_KEY,
      );
      const storedEnglishExemption = window.localStorage.getItem(
        ENGLISH_EXEMPTION_STORAGE_KEY,
      );

      let parsedDatasets: CourseDataset[] = [];
      if (storedDatasets) {
        try {
          const parsed = JSON.parse(storedDatasets);
          if (
            Array.isArray(parsed) &&
            parsed.every(
              (dataset) =>
                dataset &&
                typeof dataset.id === 'string' &&
                typeof dataset.label === 'string' &&
                Array.isArray(dataset.courses) &&
                dataset.courses.every(isCourse) &&
                (dataset.audience === undefined ||
                  typeof dataset.audience === 'string'),
            )
          ) {
            parsedDatasets = parsed;
          }
        } catch {
          window.localStorage.removeItem(COURSE_DATASETS_STORAGE_KEY);
        }
      }

      let parsedSelections: Record<string, string[]> = {};
      if (storedSelections) {
        try {
          const parsed = JSON.parse(storedSelections);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            parsedSelections = Object.fromEntries(
              Object.entries(parsed).filter(
                ([, ids]) =>
                  Array.isArray(ids) &&
                  ids.every((id) => typeof id === 'string'),
              ),
            ) as Record<string, string[]>;
          }
        } catch {
          window.localStorage.removeItem(SELECTED_BY_TERM_STORAGE_KEY);
        }
      }

      let parsedDesignations: Record<
        string,
        Record<string, CourseDesignation>
      > = {};
      if (storedDesignations) {
        try {
          const parsed = JSON.parse(storedDesignations);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            parsedDesignations = Object.fromEntries(
              Object.entries(parsed)
                .filter(
                  ([, values]) =>
                    values &&
                    typeof values === 'object' &&
                    !Array.isArray(values),
                )
                .map(([termId, values]) => [
                  termId,
                  Object.fromEntries(
                    Object.entries(values as Record<string, unknown>).filter(
                      ([, value]) =>
                        value === 'degree' ||
                        value === 'non-degree' ||
                        value === 'unset',
                    ),
                  ),
                ]),
            ) as Record<string, Record<string, CourseDesignation>>;
          }
        } catch {
          window.localStorage.removeItem(DESIGNATIONS_BY_TERM_STORAGE_KEY);
        }
      }

      let parsedProgramPlans: ProgramPlan[] = [];
      if (storedProgramPlans) {
        try {
          const parsed = JSON.parse(storedProgramPlans);
          if (
            Array.isArray(parsed) &&
            parsed.every(isProgramPlan) &&
            new Set(parsed.map((plan) => plan.id)).size === parsed.length
          ) {
            parsedProgramPlans = parsed;
          }
        } catch {
          window.localStorage.removeItem(PROGRAM_PLANS_STORAGE_KEY);
        }
      }

      let parsedHistoricalRecords: HistoricalRecord[] = [];
      if (storedHistoricalRecords) {
        try {
          const parsed = JSON.parse(storedHistoricalRecords);
          if (
            Array.isArray(parsed) &&
            parsed.every(
              (record) =>
                record &&
                typeof record.id === 'string' &&
                typeof record.term === 'string' &&
                typeof record.courseName === 'string' &&
                typeof record.courseCode === 'string' &&
                typeof record.credits === 'number' &&
                Number.isFinite(record.credits) &&
                record.credits >= 0 &&
                typeof record.category === 'string' &&
                validHistoryExtensions(record) &&
                ['degree', 'non-degree', 'unknown'].includes(
                  record.designation,
                ) &&
                ['regular', 'innovation', 'hias', 'unknown'].includes(
                  record.module,
                ) &&
                (record.hours === undefined ||
                  (typeof record.hours === 'number' &&
                    Number.isFinite(record.hours) &&
                    record.hours >= 0)) &&
                (record.attendanceCount === undefined ||
                  (typeof record.attendanceCount === 'number' &&
                    Number.isFinite(record.attendanceCount) &&
                    record.attendanceCount >= 0)) &&
                (record.courseCount === null ||
                  typeof record.courseCount === 'number'),
            )
          ) {
            parsedHistoricalRecords = parsed;
          }
        } catch {
          window.localStorage.removeItem(HISTORICAL_RECORDS_STORAGE_KEY);
        }
      }
      const parsedExemption: ExemptionStatus =
        storedEnglishExemption === 'planned' ||
        storedEnglishExemption === 'approved'
          ? storedEnglishExemption
          : 'normal';
      if (!Object.keys(parsedSelections).length && legacySelected) {
        try {
          const legacyIds = JSON.parse(legacySelected);
          if (
            Array.isArray(legacyIds) &&
            legacyIds.every((id) => typeof id === 'string')
          ) {
            parsedSelections[DEFAULT_TERM_ID] = legacyIds;
          }
        } catch {
          window.localStorage.removeItem(LEGACY_SELECTED_STORAGE_KEY);
        }
      }

      const nextActiveTerm =
        storedActiveTerm &&
        (TERM_TEMPLATE_IDS.has(storedActiveTerm) ||
          parsedDatasets.some((dataset) => dataset.id === storedActiveTerm))
          ? storedActiveTerm
          : DEFAULT_TERM_ID;
      const storedProgram = window.localStorage.getItem(
        ACTIVE_PROGRAM_STORAGE_KEY,
      );
      if (
        [...PROGRAM_PLANS, ...parsedProgramPlans].some(
          (plan) => plan.id === storedProgram,
        )
      ) {
        setProgramPlanId(storedProgram!);
      }
      setCustomDatasets(parsedDatasets);
      setCustomProgramPlans(parsedProgramPlans);
      setActiveTermId(nextActiveTerm ?? DEFAULT_TERM_ID);
      setSelectedByTerm(parsedSelections);
      setDesignationsByTerm(parsedDesignations);
      setHistoricalRecords(parsedHistoricalRecords);
      setEnglishExemptionStatus(parsedExemption);
      setStorageReady(true);
      setStorageStatus('saved');
      const needsInitialSetup =
        window.localStorage.getItem(INITIAL_SETTINGS_STORAGE_KEY) !== '1';
      setIsInitialSetup(needsInitialSetup);
      // 不再强制弹窗：改为顶部可关闭引导条，用户可先浏览再确认
      setSettingsOpen(false);
    }, 0);
    return () => window.clearTimeout(restoration);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    persistStorage([
      [COURSE_DATASETS_STORAGE_KEY, JSON.stringify(customDatasets)],
      [ACTIVE_TERM_STORAGE_KEY, activeTermId],
    ]);
  }, [activeTermId, customDatasets, persistStorage, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    persistStorage([
      [SELECTED_BY_TERM_STORAGE_KEY, JSON.stringify(selectedByTerm)],
    ]);
  }, [persistStorage, selectedByTerm, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    persistStorage([
      [DESIGNATIONS_BY_TERM_STORAGE_KEY, JSON.stringify(designationsByTerm)],
    ]);
  }, [designationsByTerm, persistStorage, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    persistStorage([
      [PROGRAM_PLANS_STORAGE_KEY, JSON.stringify(customProgramPlans)],
    ]);
  }, [customProgramPlans, persistStorage, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    persistStorage([
      [HISTORICAL_RECORDS_STORAGE_KEY, JSON.stringify(historicalRecords)],
      [ENGLISH_EXEMPTION_STORAGE_KEY, englishExemptionStatus],
    ]);
  }, [englishExemptionStatus, historicalRecords, persistStorage, storageReady]);

  // 其他标签页写入后同步当前页面，避免旧页面把新选择覆盖掉。
  useEffect(() => {
    if (!storageReady) return;
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.storageArea !== window.localStorage) return;
      try {
        if (event.key === ACTIVE_TERM_STORAGE_KEY && event.newValue) {
          const valid =
            TERM_TEMPLATE_IDS.has(event.newValue) ||
            customDatasets.some((dataset) => dataset.id === event.newValue);
          if (valid) setActiveTermId(event.newValue);
        } else if (
          event.key === SELECTED_BY_TERM_STORAGE_KEY &&
          event.newValue
        ) {
          const parsed = JSON.parse(event.newValue);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            setSelectedByTerm(parsed);
          }
        } else if (
          event.key === DESIGNATIONS_BY_TERM_STORAGE_KEY &&
          event.newValue
        ) {
          const parsed = JSON.parse(event.newValue);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            setDesignationsByTerm(parsed);
          }
        } else if (event.key === PROGRAM_PLANS_STORAGE_KEY && event.newValue) {
          const parsed = JSON.parse(event.newValue);
          if (Array.isArray(parsed) && parsed.every(isProgramPlan)) {
            setCustomProgramPlans(parsed);
          }
        } else if (event.key === ACTIVE_PROGRAM_STORAGE_KEY && event.newValue) {
          if (
            availableProgramPlans.some((plan) => plan.id === event.newValue)
          ) {
            setProgramPlanId(event.newValue);
          }
        } else if (
          event.key === HISTORICAL_RECORDS_STORAGE_KEY &&
          event.newValue
        ) {
          const parsed = JSON.parse(event.newValue);
          if (Array.isArray(parsed)) setHistoricalRecords(parsed);
        } else if (
          event.key === ENGLISH_EXEMPTION_STORAGE_KEY &&
          event.newValue
        ) {
          if (
            event.newValue === 'normal' ||
            event.newValue === 'planned' ||
            event.newValue === 'approved'
          ) {
            setEnglishExemptionStatus(event.newValue);
          }
        } else if (
          event.key === COURSE_DATASETS_STORAGE_KEY &&
          event.newValue
        ) {
          const parsed = JSON.parse(event.newValue);
          if (
            Array.isArray(parsed) &&
            parsed.every(
              (dataset) =>
                dataset &&
                typeof dataset.id === 'string' &&
                typeof dataset.label === 'string' &&
                Array.isArray(dataset.courses) &&
                dataset.courses.every(isCourse),
            )
          ) {
            setCustomDatasets(parsed);
          }
        } else {
          return;
        }
        setStorageStatus('synced');
        setSelectionMessage('已从其他标签页同步最新数据。');
      } catch {
        setStorageStatus('error');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [availableProgramPlans, customDatasets, storageReady]);

  const setSelectedIdsForActive = useCallback(
    (next: string[] | ((current: string[]) => string[])) => {
      setSelectedByTerm((current) => {
        const currentIds = current[activeTermId] ?? [];
        const nextIds = typeof next === 'function' ? next(currentIds) : next;
        selectedIdsRef.current = nextIds;
        return { ...current, [activeTermId]: nextIds };
      });
    },
    [activeTermId],
  );

  function courseDesignation(course: Course): CourseDesignation {
    return getCourseDesignation(course, activeDesignations, activePlan);
  }

  function courseRequirementType(course: Course): CourseRequirementType {
    return getCourseRequirementType(
      course,
      courseDesignation(course),
      activePlan,
    );
  }

  function setCourseDesignation(
    course: Course,
    designation: CourseDesignation,
  ) {
    setUndoSelection(null);
    const nextDesignation =
      getCourseRoleEligibility(course, activePlan).status === 'ineligible'
        ? 'non-degree'
        : designation;
    setDesignationsByTerm((current) => {
      const termMap = { ...current[activeTermId] };
      // 学位属性按“课程”整体标记：写入 family key，并清理该课程各班次的旧编码键
      const familyKey = designationLookupKey(course);
      const family = courseFamilyKey(course);
      const legacyCodes = new Set(
        initialCourses
          .filter((item) => courseFamilyKey(item) === family)
          .map((item) => item.code),
      );
      legacyCodes.add(course.code);
      legacyCodes.forEach((code) => delete termMap[code]);
      if (nextDesignation !== 'unset') {
        termMap[familyKey] = nextDesignation;
      } else {
        delete termMap[familyKey];
      }
      return { ...current, [activeTermId]: termMap };
    });
  }

  async function handleCourseDataImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setDataError('');
    setDataMessage('');
    try {
      const parsedDataset = parseCourseDataset(await file.text(), file.name);
      const isGenericFile = /^courses?$/i.test(
        file.name.replace(/\.[^/.]+$/, '').trim(),
      );
      const parsedDatasetWithMergedCourses = {
        ...parsedDataset,
        courses: mergeCourseRows(parsedDataset.courses),
      };
      const dataset = isGenericFile
        ? {
            ...parsedDatasetWithMergedCourses,
            id: activeTermId,
            label: activeDataset.label,
            shortLabel: activeDataset.shortLabel,
          }
        : parsedDatasetWithMergedCourses;
      const previousDataset = availableDatasets.find(
        (item) => item.id === dataset.id,
      );
      const previousSelectedIds = selectedByTerm[dataset.id] ?? [];
      const update = reconcileCourseUpdate(
        previousDataset?.courses ?? [],
        dataset.courses,
        previousSelectedIds,
        designationsByTerm[dataset.id] ?? {},
      );
      if (
        update.sectionChoices.length &&
        !window.confirm(
          '以下原计划课程对应多个正式班次。若继续，将暂选以下班次，请导入后核对时间或使用换班：\n' +
            update.sectionChoices.join('\n') +
            '\n是否继续导入？',
        )
      )
        return;
      const updatedDataset = { ...dataset, courses: update.courses };
      const restoredIds = update.selectedIds;
      setDesignationsByTerm((current) => ({
        ...current,
        [dataset.id]: update.designations,
      }));
      setUndoSelection(null);
      setSelectionMessage('');
      setCustomDatasets((current) => [
        ...current.filter((item) => item.id !== dataset.id),
        updatedDataset,
      ]);
      setActiveTermId(dataset.id);
      setSelectedByTerm((current) => ({
        ...current,
        [dataset.id]: restoredIds,
      }));
      clearFilters();
      setDetailCourse(null);
      setDataMessage(
        '已加载“' +
          dataset.label +
          '”的 ' +
          updatedDataset.courses.length +
          ` 门课程；按课程编码、标准课程标识或标准化名称保留了 ${restoredIds.length} 门已选课程。` +
          (update.retainedUnmatched.length
            ? ` 未能唯一匹配的原选课已保留，请核对班次：${update.retainedUnmatched.join('、')}。`
            : ''),
      );
    } catch (error) {
      setDataError(
        error instanceof Error
          ? error.message
          : '课程数据读取失败，请检查文件格式。',
      );
    }
  }

  async function handleProgramPlanImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setProgramPlanError('');
    setProgramPlanMessage('');
    try {
      const plans = parseProgramPlans(await file.text());
      setUndoSelection(null);
      const importedIds = new Set(plans.map((plan) => plan.id));
      setCustomProgramPlans((current) => [
        ...current.filter((plan) => !importedIds.has(plan.id)),
        ...plans.map((plan) => ({
          ...plan,
          updatedAt: plan.updatedAt || new Date().toISOString(),
        })),
      ]);
      if (!availableProgramPlans.some((plan) => plan.id === programPlanId)) {
        setProgramPlanId(plans[0].id);
      }
      setProgramPlanMessage(
        `已导入 ${plans.length} 个培养方向，已保存在当前浏览器。`,
      );
    } catch (error) {
      setProgramPlanError(
        error instanceof Error
          ? error.message
          : '培养方案读取失败，请检查文件格式。',
      );
    }
  }

  useEffect(() => {
    const context = (document as Document & { modelContext?: WebMcpContext })
      .modelContext;
    if (!context?.registerTool) return;

    const lifecycle = new AbortController();
    const courseByCode = new Map(
      initialCourses.map((course) => [course.code, course]),
    );

    const registrations = [
      context.registerTool(
        {
          name: 'replace_selected_courses',
          title: '替换已选课程',
          description:
            '按课程编码批量替换当前已选课程，并立即更新页面中的学分统计和模拟课表。',
          inputSchema: {
            type: 'object',
            properties: {
              courseCodes: {
                type: 'array',
                items: { type: 'string' },
                uniqueItems: true,
              },
            },
            required: ['courseCodes'],
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: false,
            untrustedContentHint: false,
          },
          async execute(input) {
            const codes = (input as { courseCodes?: unknown })?.courseCodes;
            if (
              !Array.isArray(codes) ||
              !codes.every((code) => typeof code === 'string')
            ) {
              throw new Error('courseCodes 必须是课程编码字符串数组。');
            }
            const unknownCodes = codes.filter(
              (code) => !courseByCode.has(code),
            );
            if (unknownCodes.length) {
              throw new Error(`未找到课程编码：${unknownCodes.join('、')}`);
            }
            const ids = codes.map((code) => courseByCode.get(code)!.id);
            setUndoSelection(null);
            setSelectionMessage('');
            selectedIdsRef.current = ids;
            setSelectedIdsForActive(ids);
            await new Promise<void>((resolve) =>
              window.requestAnimationFrame(() => resolve()),
            );
            return { selectedCount: ids.length, courseCodes: codes };
          },
        },
        { signal: lifecycle.signal },
      ),
      context.registerTool(
        {
          name: 'read_selected_courses',
          title: '读取已选课程',
          description: '读取当前页面中已经加入模拟课表的课程编码。',
          inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            untrustedContentHint: false,
          },
          execute() {
            const courses = initialCourses.filter((course) =>
              selectedIdsRef.current.includes(course.id),
            );
            return {
              selectedCount: courses.length,
              courseCodes: courses.map((course) => course.code),
            };
          },
        },
        { signal: lifecycle.signal },
      ),
    ];

    Promise.all(registrations.map((item) => Promise.resolve(item))).catch(
      () => undefined,
    );
    return () => lifecycle.abort();
  }, [initialCourses, setSelectedIdsForActive]);

  useEffect(() => {
    if (storageReady) {
      persistStorage([[ACTIVE_PROGRAM_STORAGE_KEY, programPlanId]]);
    }
  }, [persistStorage, programPlanId, storageReady]);

  const colleges = useMemo(
    () =>
      [
        ...new Set([
          ...COLLEGE_DIRECTORY.map((entry) => entry.label),
          ...initialCourses.map((course) => course.college),
        ]),
      ].sort(),
    [initialCourses],
  );
  const categories = useMemo(
    () => [...new Set(initialCourses.map((course) => course.category))].sort(),
    [initialCourses],
  );
  const subjects = useMemo(
    () => [...new Set(initialCourses.map((course) => course.subject))].sort(),
    [initialCourses],
  );
  const subjectsForCollege = useMemo(
    () =>
      college === '全部院系'
        ? subjects
        : [
            ...new Set(
              initialCourses
                .filter((course) => course.college === college)
                .map((course) => course.subject),
            ),
          ].sort(),
    [college, initialCourses, subjects],
  );
  const subjectGroups = useMemo(() => {
    const programsByCollege = new Map<string, Set<string>>();
    availableProgramPlans.forEach((plan) => {
      const college = getProgramPlanCollege(plan);
      const programs = programsByCollege.get(college) ?? new Set<string>();
      programs.add(plan.program);
      programsByCollege.set(college, programs);
    });

    const groupedSubjects = new Set<string>();
    const directoryLabels = new Set(
      COLLEGE_DIRECTORY.map((entry) => entry.label),
    );
    const groups = COLLEGE_DIRECTORY.map(({ id, label }) => {
      const programs = programsByCollege.get(label) ?? new Set<string>();
      const items = [
        ...new Set([
          ...subjectsForCollege.filter((item) => programs.has(item)),
          ...(college === '全部院系' ? programs : []),
        ]),
      ].sort();
      items.forEach((item) => groupedSubjects.add(item));
      return { id, label, items };
    });

    [...programsByCollege.entries()]
      .filter(([label]) => !directoryLabels.has(label))
      .forEach(([label, programs]) => {
        const items = [
          ...new Set([
            ...subjectsForCollege.filter((item) => programs.has(item)),
            ...(college === '全部院系' ? programs : []),
          ]),
        ].sort();
        items.forEach((item) => groupedSubjects.add(item));
        groups.push({ id: 'custom-' + label, label, items });
      });

    const otherSubjects = subjectsForCollege.filter(
      (item) => !groupedSubjects.has(item),
    );
    if (otherSubjects.length > 0) {
      groups.push({
        id: 'other-subjects',
        label: '其他学科/专业',
        items: otherSubjects,
      });
    }
    return groups;
  }, [availableProgramPlans, college, subjectsForCollege]);
  const selectedCourses = useMemo(
    () => initialCourses.filter((course) => selectedIds.includes(course.id)),
    [initialCourses, selectedIds],
  );
  const creditSummary = useMemo(
    () =>
      calculateCreditSummary({
        selectedCourses,
        designations: activeDesignations,
        historicalRecords,
        exemptionStatus: englishExemptionStatus,
        plan: activePlan,
      }),
    [
      activeDesignations,
      englishExemptionStatus,
      historicalRecords,
      selectedCourses,
      activePlan,
    ],
  );
  const englishQualificationCredits = creditSummary.approvedExemptionCredits;
  const englishQualificationDetail =
    englishExemptionStatus === 'approved'
      ? englishQualificationCredits > 0
        ? `已计入公共必修学位课 +${formatCredits(englishQualificationCredits)} 学分；计入秋季最低10学分，春季不重复增加。不替代博士学位英语。`
        : '已获得资格；历史英语课程已计入，免修免考学分不重复累计。'
      : '未计入英语免修免考学分，公共必修学位课不增加免修免考的 3 学分。';
  const lectureProgress = useMemo(
    () => lectureGroups(historicalRecords),
    [historicalRecords],
  );
  const confirmingLecture = lectureProgress.find(
    (group) => group.key === lectureConfirmation?.key,
  );
  const historyToVerify = historicalRecords.filter(
    (record) =>
      (isAttendanceRecord(record) &&
        (!lectureAcademicYear(record.term) ||
          record.lectureStatus === undefined)) ||
      doctoralProfessionalLevel(historicalCourseLike(record), activePlan) ===
        'verification',
  );
  const hiasPreview = useMemo(() => {
    const attendanceCount = Number(hiasDraft.attendanceCount);
    if (!Number.isInteger(attendanceCount) || attendanceCount <= 0) {
      return null;
    }
    const hours = attendanceCount * 2;
    return { attendanceCount, hours, credits: Math.floor(hours / 20) };
  }, [hiasDraft.attendanceCount]);
  const countedSelectedCourses = useMemo(() => {
    const historicalCourses =
      creditSummary.historicalRecords.map(historicalCourseLike);
    return selectedCourses.filter(
      (course) =>
        isCourseApplicable(course, activePlan) &&
        !(englishExemptionStatus === 'approved' && isEnglishCourse(course)) &&
        !historicalCourses.some((record) =>
          coursesShareIdentity(course, record),
        ),
    );
  }, [
    englishExemptionStatus,
    activePlan,
    creditSummary.historicalRecords,
    selectedCourses,
  ]);
  const countedProgramCourses = useMemo(() => {
    const counted: Course[] = [];
    allSelectedCourses.forEach((course) => {
      if (
        (englishExemptionStatus === 'approved' && isEnglishCourse(course)) ||
        counted.some((item) => coursesShareIdentity(item, course))
      ) {
        return;
      }
      counted.push(course);
    });
    return counted;
  }, [allSelectedCourses, englishExemptionStatus]);
  const selectedTermSummaries = useMemo(
    () =>
      availableDatasets
        .map((dataset) => {
          const selectedIdsForTerm = new Set(selectedByTerm[dataset.id] ?? []);
          return {
            dataset,
            courses: dataset.courses
              .map(normalizeCourseForApp)
              .filter((course) => selectedIdsForTerm.has(course.id)),
          };
        })
        .filter((item) => item.courses.length > 0),
    [availableDatasets, selectedByTerm],
  );
  const programCreditSummary = useMemo(
    () =>
      calculateCreditSummary({
        selectedCourses: countedProgramCourses,
        designations: allSelectedDesignations,
        historicalRecords,
        exemptionStatus: englishExemptionStatus,
        plan: activePlan,
      }),
    [
      activePlan,
      allSelectedDesignations,
      countedProgramCourses,
      englishExemptionStatus,
      historicalRecords,
    ],
  );
  const selectedCredits = creditSummary.selectionCredits;
  const selectedCreditBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    countedSelectedCourses.forEach((course) => {
      totals.set(
        course.category,
        (totals.get(course.category) ?? 0) + course.credits,
      );
    });
    if (englishQualificationCredits > 0) {
      totals.set(
        '公共必修课',
        (totals.get('公共必修课') ?? 0) + englishQualificationCredits,
      );
    }
    return [...totals.entries()].sort((left, right) => right[1] - left[1]);
  }, [countedSelectedCourses, englishQualificationCredits]);
  const selectedRequirementBreakdown = (() => {
    const totals = new Map<CourseRequirementType, number>();
    countedSelectedCourses.forEach((course) => {
      const requirementType = courseRequirementType(course);
      totals.set(
        requirementType,
        (totals.get(requirementType) ?? 0) + course.credits,
      );
    });
    if (englishQualificationCredits > 0) {
      totals.set(
        'publicRequiredDegree',
        (totals.get('publicRequiredDegree') ?? 0) + englishQualificationCredits,
      );
    }
    return [...totals.entries()].sort((left, right) => right[1] - left[1]);
  })();
  const planCoreCourses = useMemo(
    () =>
      initialCourses.filter((course) =>
        activePlan.coreCourses.includes(course.name),
      ),
    [activePlan, initialCourses],
  );
  const planProfessionalCourses = useMemo(
    () =>
      initialCourses.filter((course) =>
        activePlan.professionalCourses.includes(course.name),
      ),
    [activePlan, initialCourses],
  );
  const examGroups = useMemo(
    () =>
      EXAM_BUCKETS.map((bucket) => ({
        ...bucket,
        courses: selectedCourses.filter(
          (course) => getExamBucket(course.examMode) === bucket.id,
        ),
      })),
    [selectedCourses],
  );
  const closedExamCount =
    examGroups.find((group) => group.id === 'closed')?.courses.length ?? 0;
  const examPressureMessage = !selectedCourses.length
    ? '选择课程后，这里会分析考核方式结构。'
    : closedExamCount >= 3
      ? `已选课程中有 ${closedExamCount} 门闭卷考试，建议预留集中复习时间。`
      : closedExamCount > 0
        ? `已选课程中有 ${closedExamCount} 门闭卷考试，其余考核可分散准备。`
        : '当前已选课程没有标注为闭卷考试，但仍需关注报告、实践和其他考核。';
  const programCourseGroups: Array<{
    title: string;
    courses: Course[];
    kind: 'core' | 'professional' | 'other';
  }> = [
    { title: '本学期方案核心课', courses: planCoreCourses, kind: 'core' },
    {
      title: '本学期方案专业课',
      courses: planProfessionalCourses.filter(
        (course) => !planCoreCourses.some((core) => core.id === course.id),
      ),
      kind: 'professional',
    },
    {
      title: '其他已选课程',
      courses: selectedCourses.filter(
        (course) =>
          !planCoreCourses.some((core) => core.id === course.id) &&
          !planProfessionalCourses.some(
            (professional) => professional.id === course.id,
          ),
      ),
      kind: 'other',
    },
  ];

  const conflictingIds = useMemo(() => {
    const result = new Set<string>();
    selectedCourses.forEach((course, index) => {
      selectedCourses.slice(index + 1).forEach((other) => {
        if (coursesConflict(course, other)) {
          result.add(course.id);
          result.add(other.id);
        }
      });
    });
    return result;
  }, [selectedCourses]);

  const conflictPairs = useMemo<ConflictPair[]>(() => {
    const pairs: ConflictPair[] = [];
    selectedCourses.forEach((course, index) => {
      selectedCourses.slice(index + 1).forEach((other) => {
        const slots = getConflictSlots(course, other);
        if (slots.length) pairs.push({ left: course, right: other, slots });
      });
    });
    return pairs;
  }, [selectedCourses]);

  const programGaps = useMemo(
    () =>
      calculateProgramGaps({
        selectedCourses: allSelectedCourses,
        semesterCourses: selectedCourses,
        designations: allSelectedDesignations,
        historicalRecords,
        exemptionStatus: englishExemptionStatus,
        plan: activePlan,
        termLabel: activeDataset.label,
        futureCourses: futureSpringCourses,
      }),
    [
      activeDataset.label,
      activePlan,
      futureSpringCourses,
      allSelectedDesignations,
      selectedCourses,
      allSelectedCourses,
      englishExemptionStatus,
      historicalRecords,
    ],
  );
  const semesterEligibleCredits = programGaps.semesterCredits;
  const semesterCreditGap = programGaps.semesterCreditGap;
  const selectedSportsCourses = countedSelectedCourses.filter(
    (course) => course.subject === '体育学',
  );
  const selectedDegreeCoreCount = programGaps.coreCount;
  const selectedDegreeProfessionalCount = programGaps.professionalCount;
  const unsetDesignationCount = countedSelectedCourses.filter(
    (course) =>
      getCourseDesignation(course, activeDesignations, activePlan) === 'unset',
  ).length;
  const publicRequiredDegreeTarget =
    activePlan.publicRequiredDegreeCredits ?? null;
  const publicRequiredNonDegreeTarget =
    activePlan.publicRequiredNonDegreeCredits ?? null;
  const publicElectiveTarget = activePlan.publicElectiveCredits;
  const programChecks = useMemo(
    () =>
      getProgramChecks({
        selectedCourses,
        designations: activeDesignations,
        historicalRecords,
        plan: activePlan,
        gaps: programGaps,
        termId: activeTermId,
        conflictCount: conflictPairs.length,
      }),
    [
      activeDesignations,
      activePlan,
      activeTermId,
      conflictPairs.length,
      selectedCourses,
      historicalRecords,
      programGaps,
    ],
  );
  const conflictPeers = useMemo(() => {
    const peers = new Map<string, Course[]>();
    conflictPairs.forEach(({ left, right }) => {
      peers.set(left.id, [...(peers.get(left.id) ?? []), right]);
      peers.set(right.id, [...(peers.get(right.id) ?? []), left]);
    });
    return peers;
  }, [conflictPairs]);

  const currentWeekConflicts = useMemo(() => {
    const result = new Set<string>();
    selectedCourses.forEach((course, index) => {
      selectedCourses.slice(index + 1).forEach((other) => {
        if (courseConflictsInWeek(course, other, week)) {
          result.add(course.id);
          result.add(other.id);
        }
      });
    });
    return result;
  }, [selectedCourses, week]);

  const filteredCourses = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const matches = initialCourses.filter((course) => {
      if (onlySelected) return selectedIds.includes(course.id);
      const matchesQuery =
        !normalized ||
        [
          course.name,
          course.englishName,
          course.code,
          course.teacher,
          course.college,
          course.subject,
          ...course.schedules.map((schedule) => schedule.room),
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalized);
      const matchesCollege =
        college === '全部院系' || course.college === college;
      const matchesSubject =
        subject === '全部学科/专业' || course.subject === subject;
      const matchesCategory =
        category === '全部类别' || course.category === category;
      const matchesDay =
        day === '全部星期' ||
        course.schedules.some((schedule) => schedule.day === day);
      const matchesSelected = !onlySelected || selectedIds.includes(course.id);
      const matchesConflict =
        !onlyNoConflict ||
        selectedCourses.every(
          (selected) =>
            courseFamilyKey(selected) === courseFamilyKey(course) ||
            !coursesConflict(course, selected),
        );
      return (
        matchesPlanScope(course, activePlan, planScope) &&
        matchesQuery &&
        matchesCollege &&
        matchesSubject &&
        matchesCategory &&
        matchesDay &&
        matchesSelected &&
        matchesConflict
      );
    });
    const coreOrder = new Map(
      activePlan.coreCourses.map((name, index) => [name, index]),
    );
    const professionalOrder = new Map(
      activePlan.professionalCourses.map((name, index) => [name, index]),
    );
    const priority = (course: Course) => {
      const coreIndex = coreOrder.get(course.name);
      if (coreIndex !== undefined) return [0, coreIndex];
      const professionalIndex = professionalOrder.get(course.name);
      if (professionalIndex !== undefined) return [1, professionalIndex];
      const requirementType = getCourseRequirementType(
        course,
        getCourseDesignation(course, activeDesignations, activePlan),
        activePlan,
      );
      const group =
        requirementType === 'publicRequiredDegree' ||
        requirementType === 'publicRequiredNonDegree'
          ? 2
          : requirementType === 'professionalElective'
            ? 3
            : requirementType === 'publicElective'
              ? 4
              : 5;
      return [group, Number.MAX_SAFE_INTEGER];
    };
    return matches
      .map((course, sourceIndex) => ({ course, sourceIndex }))
      .sort((left, right) => {
        const [leftGroup, leftOrder] = priority(left.course);
        const [rightGroup, rightOrder] = priority(right.course);
        return (
          leftGroup - rightGroup ||
          leftOrder - rightOrder ||
          left.course.name.localeCompare(right.course.name, 'zh-CN') ||
          left.course.code.localeCompare(right.course.code) ||
          left.sourceIndex - right.sourceIndex
        );
      })
      .map(({ course }) => course);
  }, [
    activeDesignations,
    activePlan,
    initialCourses,
    query,
    college,
    subject,
    category,
    day,
    onlySelected,
    onlyNoConflict,
    planScope,
    selectedIds,
    selectedCourses,
  ]);

  const recommendationPlans = useMemo<RecommendationPlan[]>(
    () =>
      recommendationDialogOpen
        ? generateRecommendationPlans({
            courses: initialCourses,
            selectedCourses,
            programCourses: allSelectedCourses,
            designations: allSelectedDesignations,
            historicalRecords,
            exemptionStatus: englishExemptionStatus,
            plan: activePlan,
            termLabel: activeDataset.label,
            termId: activeTermId,
            allowApprovalRequired: allowCrossMajorRecommendations,
            futureCourses: futureSpringCourses,
          })
        : [],
    [
      activeDataset.label,
      allSelectedDesignations,
      activePlan,
      activeTermId,
      allSelectedCourses,
      englishExemptionStatus,
      historicalRecords,
      initialCourses,
      selectedCourses,
      recommendationDialogOpen,
      allowCrossMajorRecommendations,
      futureSpringCourses,
    ],
  );

  function toggleCourse(id: string) {
    const course = initialCourses.find((item) => item.id === id);
    if (!course) return;
    const previousSelection = {
      termId: activeTermId,
      ids: [...selectedIds],
      designations: { ...activeDesignations },
    };
    const removing = selectedIds.includes(id);
    const sameCourse = selectedCourses.find(
      (selected) =>
        selected.id !== id &&
        courseFamilyKey(selected) === courseFamilyKey(course),
    );
    const peers = selectedCourses.filter(
      (selected) =>
        selected.id !== id &&
        selected.id !== sameCourse?.id &&
        coursesConflict(course, selected),
    );
    // 体育类课程每学期限选一门：再选其他体育课时弹窗提示并阻止加入
    if (
      !removing &&
      course.subject === '体育学' &&
      selectedSportsCourses.some(
        (selected) =>
          selected.id !== id &&
          courseFamilyKey(selected) !== courseFamilyKey(course),
      )
    ) {
      setSportsLimitOpen(true);
      return;
    }
    if (
      !removing &&
      // 仅对“强制只能非学位”的课程（研讨/实验/实践/讲座、公选、工程伦理、HIAS 等）
      // 自动落为非学位课；范围外专业课程保持“未归类”，留待用户决定。
      getCourseDesignation(course, {}, activePlan) === 'non-degree' &&
      activeDesignations[designationLookupKey(course)] === undefined &&
      activeDesignations[course.code] === undefined
    ) {
      setCourseDesignation(course, 'non-degree');
    }
    // 本专业核心课/专业课（学位课范围 eligible）加入时自动默认“学位课”（未手动设置过的前提下）
    if (
      !removing &&
      (isCoreDegreeType(course) || isProfessionalDegreeType(course)) &&
      getCourseRoleEligibility(course, activePlan).status === 'eligible' &&
      activeDesignations[designationLookupKey(course)] === undefined &&
      activeDesignations[course.code] === undefined
    ) {
      setCourseDesignation(course, 'degree');
    }
    setUndoSelection(previousSelection);
    setSelectedIdsForActive((current) =>
      removing
        ? current.filter((item) => item !== id)
        : [...current.filter((item) => item !== sameCourse?.id), id],
    );
    setSelectionMessage(
      removing
        ? '已移除「' + course.name + '」'
        : sameCourse
          ? '已将「' +
            sameCourse.name +
            '」换为「' +
            course.name +
            '」' +
            (peers.length ? '；有时间冲突，请检查课表。' : '')
          : '已加入「' +
            course.name +
            '」' +
            (peers.length
              ? '；与 ' +
                peers.map((peer) => peer.name).join('、') +
                ' 时间冲突。'
              : ''),
    );
  }

  function rememberSelection() {
    setUndoSelection({
      termId: activeTermId,
      ids: [...selectedIds],
      designations: { ...activeDesignations },
    });
  }

  function undoLastSelection() {
    if (!undoSelection || undoSelection.termId !== activeTermId) return;
    setSelectedIdsForActive(undoSelection.ids);
    setDesignationsByTerm((current) => ({
      ...current,
      [activeTermId]: undoSelection.designations,
    }));
    setUndoSelection(null);
    setSelectionMessage('已撤销上一步选课操作');
  }

  function applyRecommendationPlan(recommendation: RecommendationPlan) {
    if (!recommendation.addedCourses.length) return;
    rememberSelection();
    const additionsByFamily = new Map(
      recommendation.addedCourses.map((course) => [
        courseFamilyKey(course),
        course,
      ]),
    );
    setSelectedIdsForActive((current) => [
      ...current,
      ...[...additionsByFamily.values()]
        .map((course) => course.id)
        .filter((id) => !current.includes(id)),
    ]);
    setDesignationsByTerm((current) => {
      const next = { ...current[activeTermId] };
      recommendation.candidates.forEach(({ course, designation }) => {
        next[designationLookupKey(course)] = designation;
      });
      return { ...current, [activeTermId]: next };
    });
    setRecommendationDialogOpen(false);
    setPendingRecommendation(null);
    setSelectionMessage(`已应用${recommendation.label}，当前已选课程已保留。`);
  }

  function showSelectedCourses() {
    setMobilePlanOpen(false);
    dispatchCatalog({ type: 'selected', scrollY: currentCatalogScroll() });
    setWorkspaceMode('catalog');
    setView('courses');
  }

  function setView(nextView: typeof view) {
    if (
      view === 'courses' &&
      workspaceMode === 'catalog' &&
      !onlySelected &&
      nextView !== 'courses'
    )
      patchCatalog({ scrollY: window.scrollY });
    setMobilePlanOpen(false);
    setViewState(nextView);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function replaceCourse(sourceId: string, replacementId: string) {
    rememberSelection();
    const source = initialCourses.find((course) => course.id === sourceId);
    const replacement = initialCourses.find(
      (course) => course.id === replacementId,
    );
    if (source && replacement) {
      setSelectionMessage(
        '已将「' + source.name + '」换为「' + replacement.name + '」',
      );
      const designation = courseDesignation(source);
      const sourceFamily = courseFamilyKey(source);
      const replacementFamily = courseFamilyKey(replacement);
      const role =
        getCourseRoleEligibility(replacement, activePlan).status ===
        'ineligible'
          ? 'non-degree'
          : designation;
      setDesignationsByTerm((current) => {
        const next = { ...current[activeTermId] };
        // 同一门课不同班级仍用同一 family key，换班后学位属性自动延续；
        // 顺带清理两门课各班次的旧编码键。
        initialCourses
          .filter(
            (item) =>
              courseFamilyKey(item) === sourceFamily ||
              courseFamilyKey(item) === replacementFamily,
          )
          .forEach((item) => delete next[item.code]);
        if (sourceFamily !== replacementFamily) {
          delete next[designationLookupKey(source)];
        }
        next[designationLookupKey(replacement)] = role;
        return { ...current, [activeTermId]: next };
      });
    }
    setSelectedIdsForActive((current) => [
      ...current.filter((id) => id !== sourceId && id !== replacementId),
      replacementId,
    ]);
  }

  function getConflictAlternatives(source: Course) {
    const baseName = courseFamilyKey(source);
    return initialCourses.filter((candidate) => {
      if (
        candidate.id === source.id ||
        courseFamilyKey(candidate) !== baseName
      ) {
        return false;
      }
      return selectedCourses.every(
        (selected) =>
          selected.id === source.id ||
          selected.id === candidate.id ||
          !coursesConflict(candidate, selected),
      );
    });
  }

  function clearFilters() {
    dispatchCatalog({ type: 'reset' });
  }
  function currentCatalogScroll() {
    return view === 'courses' && workspaceMode === 'catalog' && !onlySelected
      ? window.scrollY
      : catalogNavigation.current.scrollY;
  }
  function showCatalog() {
    setMobilePlanOpen(false);
    if (view !== 'courses' || workspaceMode !== 'catalog' || onlySelected)
      dispatchCatalog({ type: 'browse' });
    setWorkspaceMode('catalog');
    setViewState('courses');
  }
  function showTimetable() {
    setMobilePlanOpen(false);
    if (view === 'courses' && workspaceMode === 'timetable') return;
    patchCatalog({ scrollY: currentCatalogScroll() });
    setWorkspaceMode('timetable');
    setView('courses');
  }

  function switchTerm(termId: string) {
    dispatchCatalog({ type: 'term', termId, scrollY: currentCatalogScroll() });
    setActiveTermId(termId);
    setWorkspaceMode('catalog');
    setSelectionMessage('');
    setUndoSelection(null);
    setClearDialogOpen(false);
    setDetailCourse(null);
    setDataError('');
    setDataMessage('');
  }

  function clearSelectedCourses() {
    if (!selectedCourses.length) return;
    rememberSelection();
    setSelectedIdsForActive([]);
    setDesignationsByTerm((current) => ({ ...current, [activeTermId]: {} }));
    setClearDialogOpen(false);
    setSelectionMessage('已清空「' + activeTermDisplayLabel + '」的已选课程');
  }

  function exportSelected() {
    if (selectedCourses.length) setExportReminderOpen(true);
  }

  function downloadSelectedCsv() {
    const header = [
      '课程名称',
      '星期',
      '开始节数',
      '结束节数',
      '老师',
      '地点',
      '周数',
    ];
    const rows = selectedCourses.flatMap((course) =>
      course.schedules.length
        ? course.schedules.map((schedule) => [
            course.name,
            schedule.dayIndex >= 0 ? schedule.dayIndex + 1 : '',
            schedule.start || '',
            schedule.end || '',
            course.teacher,
            schedule.room,
            templateWeekText(schedule),
          ])
        : [[course.name, '', '', '', course.teacher, '', '']],
    );
    const csv = `\ufeff${[header, ...rows]
      .map((row) => row.map(csvCell).join(','))
      .join('\n')}`;
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = '我的课程表.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadJson(fileName: string, payload: unknown) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportBackup() {
    const payload: BackupPayload = {
      version: BACKUP_VERSION,
      app: 'HIAS-CSA',
      savedAt: new Date().toISOString(),
      activeTermId,
      programPlanId,
      customDatasets,
      selectedByTerm,
      designationsByTerm,
      programPlans: customProgramPlans,
      historicalRecords,
      englishExemptionStatus,
    };
    downloadJson(`HIAS-CSA-备份-v${BACKUP_VERSION}.json`, payload);
    setDataManagementMessage(
      '备份已导出，包含选课、属性、培养方案、历史记录和免修状态。',
    );
    setDataManagementError('');
  }

  function parseBackupPayload(raw: unknown): BackupPayload {
    if (!raw || typeof raw !== 'object') throw new Error('备份文件不是对象。');
    const value = raw as Partial<BackupPayload>;
    if (
      value.app !== 'HIAS-CSA' ||
      (value.version !== 2 &&
        value.version !== 3 &&
        value.version !== BACKUP_VERSION)
    ) {
      throw new Error(
        `仅支持 HIAS-CSA v2、v3 或 v${BACKUP_VERSION} 备份文件。`,
      );
    }
    if (
      !Array.isArray(value.customDatasets) ||
      !value.customDatasets.every(
        (dataset) =>
          dataset &&
          typeof dataset.id === 'string' &&
          typeof dataset.label === 'string' &&
          Array.isArray(dataset.courses) &&
          dataset.courses.every(isCourse),
      )
    ) {
      throw new Error('备份中的课程数据格式不完整。');
    }
    if (
      value.programPlanId !== undefined &&
      typeof value.programPlanId !== 'string'
    ) {
      throw new Error('备份中的培养方向格式不完整。');
    }
    if (
      !value.selectedByTerm ||
      typeof value.selectedByTerm !== 'object' ||
      Array.isArray(value.selectedByTerm) ||
      !Object.values(value.selectedByTerm).every(
        (ids) =>
          Array.isArray(ids) && ids.every((id) => typeof id === 'string'),
      ) ||
      !value.designationsByTerm ||
      typeof value.designationsByTerm !== 'object' ||
      Array.isArray(value.designationsByTerm) ||
      !Object.values(value.designationsByTerm).every(
        (entries) =>
          entries &&
          typeof entries === 'object' &&
          !Array.isArray(entries) &&
          Object.values(entries).every((designation) =>
            ['degree', 'non-degree', 'unset'].includes(designation),
          ),
      ) ||
      !Array.isArray(value.programPlans) ||
      !value.programPlans.every(isProgramPlan) ||
      !Array.isArray(value.historicalRecords) ||
      !value.historicalRecords.every(
        (record) =>
          record &&
          typeof record.id === 'string' &&
          typeof record.term === 'string' &&
          typeof record.courseName === 'string' &&
          typeof record.courseCode === 'string' &&
          typeof record.credits === 'number' &&
          Number.isFinite(record.credits) &&
          record.credits >= 0 &&
          typeof record.category === 'string' &&
          validHistoryExtensions(record),
      ) ||
      !['normal', 'planned', 'approved'].includes(
        value.englishExemptionStatus || '',
      )
    ) {
      throw new Error('备份中的选课、培养方案或历史记录格式不完整。');
    }
    return value as BackupPayload;
  }

  async function handleBackupImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setDataManagementError('');
    setDataManagementMessage('');
    try {
      const payload = parseBackupPayload(JSON.parse(await file.text()));
      const currentCourseIds = new Set(
        [...availableDatasets, ...payload.customDatasets].flatMap((dataset) =>
          dataset.courses.map((course) => course.id),
        ),
      );
      const importedSelected = Object.values(payload.selectedByTerm).flat();
      const unmatched = importedSelected.filter(
        (id) => !currentCourseIds.has(id),
      );
      const existingDatasetIds = new Set(
        availableDatasets.map((dataset) => dataset.id),
      );
      const added = payload.customDatasets.filter(
        (dataset) => !existingDatasetIds.has(dataset.id),
      ).length;
      const replaced = payload.customDatasets.length - added;
      setRestorePreview({
        payload,
        summary: [
          `将新增 ${added} 个课程数据集，替换 ${replaced} 个同名数据集。`,
          `将恢复 ${importedSelected.length} 条按学期保存的选课记录。`,
          unmatched.length
            ? `${unmatched.length} 条选课记录在当前内置数据中无法匹配，应用后会保留记录但不加入当前课程表。`
            : '所有备份中的课程记录都能在当前数据中匹配。',
          `将恢复 ${payload.historicalRecords.length} 条历史记录和英语免修状态。`,
        ],
      });
    } catch (error) {
      setDataManagementError(
        error instanceof Error ? error.message : '备份读取失败，请检查文件。',
      );
    }
  }

  function applyRestore() {
    if (!restorePreview) return;
    setUndoSelection(null);
    setSelectionMessage('');
    const { payload } = restorePreview;
    setCustomDatasets(payload.customDatasets);
    setActiveTermId(
      TERM_TEMPLATE_IDS.has(payload.activeTermId) ||
        payload.customDatasets.some(
          (dataset) => dataset.id === payload.activeTermId,
        )
        ? payload.activeTermId
        : DEFAULT_TERM_ID,
    );
    setSelectedByTerm(payload.selectedByTerm);
    setDesignationsByTerm(payload.designationsByTerm);
    setCustomProgramPlans(payload.programPlans);
    const restoredPlanId = payload.programPlanId;
    if (
      restoredPlanId &&
      [...PROGRAM_PLANS, ...payload.programPlans].some(
        (plan) => plan.id === restoredPlanId,
      )
    ) {
      setProgramPlanId(restoredPlanId);
    }
    setHistoricalRecords(payload.historicalRecords);
    setEnglishExemptionStatus(payload.englishExemptionStatus);
    setRestorePreview(null);
    setDataManagementMessage(
      '备份已恢复；原有内置课程数据仍保留，无法匹配的记录未被删除。',
    );
  }

  function addHistoricalRecord() {
    const credits = Number(historyDraft.credits);
    if (!Number.isFinite(credits) || credits <= 0) {
      setDataManagementError('请填写大于 0 的历史学分。');
      return;
    }
    const courseCode = historyDraft.courseCode
      .trim()
      .toUpperCase()
      .replace(/-\d+$/, '');
    if (
      courseCode &&
      courseCode !== 'HIAS-LECTURE' &&
      historicalRecords.some(
        (record) =>
          record.courseCode.trim().toUpperCase().replace(/-\d+$/, '') ===
          courseCode,
      )
    ) {
      setDataManagementError(
        '这门课程已经在历史记录中，重复课程不会再次计入学分。',
      );
      return;
    }
    const matchedCourse = availableDatasets
      .flatMap((dataset) => dataset.courses)
      .find((course) => course.code.toUpperCase() === courseCode);
    setHistoricalRecords((current) => [
      ...current,
      {
        id: `history-${Date.now()}`,
        term: historyDraft.term.trim() || '学期待补充',
        courseName: historyDraft.courseName.trim(),
        courseCode,
        credits,
        category: historyDraft.category,
        subject: matchedCourse?.subject,
        level: historyDraft.level || matchedCourse?.level,
        designation: historyDraft.designation,
        module: historyDraft.module,
        courseCount: historyDraft.courseName.trim() ? 1 : null,
        source: '用户手动录入',
      },
    ]);
    setHistoryDraft((current) => ({
      ...current,
      courseName: '',
      courseCode: '',
      credits: '',
    }));
    setDataManagementError('');
    setDataManagementMessage('历史记录已加入，统计会立即更新。');
  }

  function addHiasRecord() {
    const attendanceCount = Number(hiasDraft.attendanceCount);
    if (!Number.isInteger(attendanceCount) || attendanceCount <= 0) {
      setDataManagementError('请填写大于 0 的整数参加次数。');
      return;
    }
    const hours = attendanceCount * 2;
    if (!lectureAcademicYear(hiasDraft.term)) {
      setDataManagementError('请选择明确学年/学期，讲座学时不能跨学年拼接。');
      return;
    }
    const lectureName = hiasDraft.kind === 'hias' ? 'HIAS讲堂' : '科学前沿讲座';
    setHistoricalRecords((current) => [
      ...current,
      {
        id: `history-hias-${Date.now()}`,
        term: hiasDraft.term.trim() || '学期待补充',
        courseName: lectureName,
        courseCode:
          hiasDraft.kind === 'hias' ? 'HIAS-LECTURE' : 'FRONTIER-LECTURE',
        credits: 0,
        category: hiasDraft.kind === 'hias' ? '公共选修课' : '科学前沿讲座',
        subject: lectureName,
        designation: 'non-degree',
        module: hiasDraft.kind === 'hias' ? 'hias' : 'regular',
        lectureStatus: 'attendance',
        hours,
        attendanceCount,
        courseCount: 0,
        source:
          '用户登记学时·每次2学时，同学年同类别每满20学时预计1分，学年结束认定',
      },
    ]);
    setHiasDraft((current) => ({ ...current, attendanceCount: '' }));
    setDataManagementError('');
    setDataManagementMessage(
      `已登记 ${attendanceCount} 次${lectureName}（${hours} 学时）；仅累计学时，学年结束认定前不计入已修学分。`,
    );
  }

  function setEnglishStatus(status: ExemptionStatus) {
    setUndoSelection(null);
    setEnglishExemptionStatus(status);
    setSelectionMessage(
      status === 'normal'
        ? '已设置为未获得英语免修免考资格；已选英语课程仍保留。'
        : status === 'planned'
          ? '旧版备份中的拟申请状态按未获得英语免修免考资格处理；已选英语课程仍保留。'
          : '已标记为已获得英语免修免考资格：按培养要求计入，已选英语课程保留但不重复计分，请按学校审核结果核对。',
    );
  }

  function completeSettings() {
    const saved = persistStorage([
      [ACTIVE_PROGRAM_STORAGE_KEY, programPlanId],
      [ENGLISH_EXEMPTION_STORAGE_KEY, englishExemptionStatus],
      [INITIAL_SETTINGS_STORAGE_KEY, '1'],
    ]);
    if (saved) {
      setIsInitialSetup(false);
    } else {
      setSelectionMessage(
        '设置已在本次打开期间生效，但浏览器未能保存；下次打开时可能需要重新确认。',
      );
    }
    setSettingsOpen(false);
  }

  const activeFilterChips = [
    ...(query.trim()
      ? [{ label: '搜索：' + query.trim(), clear: () => setQuery('') }]
      : []),
    ...(college !== '全部院系'
      ? [{ label: college, clear: () => setCollege('全部院系') }]
      : []),
    ...(subject !== '全部学科/专业'
      ? [{ label: subject, clear: () => setSubject('全部学科/专业') }]
      : []),
    ...(category !== '全部类别'
      ? [{ label: category, clear: () => setCategory('全部类别') }]
      : []),
    ...(day !== '全部星期'
      ? [{ label: day, clear: () => setDay('全部星期') }]
      : []),
    ...(planScope !== 'all'
      ? [
          {
            label: planScope === 'core' ? '本方案核心课' : '本方案专业课',
            clear: () => patchCatalog({ scope: 'all' }),
          },
        ]
      : []),
    ...(onlyNoConflict
      ? [{ label: '避开已知时间冲突', clear: () => setOnlyNoConflict(false) }]
      : []),
  ];
  const navigation = [
    { value: 'courses', label: '选课工作台', icon: BookOpen },
    { value: 'guide', label: '培养进度', icon: GraduationCap },
    { value: 'exams', label: '考核分布', icon: BarChart3 },
    { value: 'notice', label: '选课须知', icon: Info },
    { value: 'data', label: '工具与数据', icon: RefreshCw },
  ] as const;

  // 侧栏刊头用的学期短标签：从「2026—2027学年(秋)第一学期」提取「2026 秋」
  const termShortLabel = (() => {
    const match = /(\d{4})[^（(]*[（(]([春夏秋])/.exec(activeDataset.label);
    return match ? `${match[1]} ${match[2]}` : activeDataset.label;
  })();
  const coreTarget = programGaps.coreTarget;
  const professionalTarget = programGaps.professionalTarget;
  const coreMet = coreTarget !== null && programGaps.coreCount >= coreTarget;
  const professionalMet =
    professionalTarget !== null &&
    programGaps.professionalCount >= professionalTarget;
  const eligibleMet =
    programGaps.semesterMinimumTarget !== null &&
    semesterEligibleCredits >= programGaps.semesterMinimumTarget;
  const passedChecks = [coreMet, professionalMet, eligibleMet].filter(
    Boolean,
  ).length;

  const selectionPanel = (
    <aside className="selection-sidebar" aria-label="本学期选课方案">
      <div className="selection-summary-head">
        <span>我的预选方案</span>
        <span className="local-save-state">
          {!storageReady
            ? '正在恢复…'
            : storageStatus === 'error'
              ? '保存失败'
              : storageStatus === 'synced'
                ? '已同步'
                : '已保存在本机'}
        </span>
      </div>
      <div className="selection-numbers">
        <div>
          <strong>{formatCredits(selectedCredits)}</strong>
          <span>方案学分合计</span>
        </div>
        <button type="button" onClick={showSelectedCourses}>
          <strong>{selectedCourses.length}</strong>
          <span>
            已选课程 <ArrowRight />
          </span>
        </button>
      </div>
      <div className="plan-eligible">
        <span>本学期有效学分</span>
        <strong>
          {formatCredits(semesterEligibleCredits)}
          {programGaps.semesterMinimumTarget !== null && (
            <small> / {programGaps.semesterMinimumTarget}</small>
          )}
        </strong>
        <p>按现有培养规则计算，与方案合计口径不同。</p>
      </div>
      <div className="plan-next-steps">
        <h3>
          方案检查
          {passedChecks > 0 && (
            <span className="plan-check-pass">{passedChecks} 项达标</span>
          )}
        </h3>
        <div className="plan-course-shortcuts">
          <button
            type="button"
            onClick={() => {
              dispatchCatalog({
                type: 'focus',
                scope: 'core',
                scrollY: currentCatalogScroll(),
              });
              setView('courses');
              setWorkspaceMode('catalog');
            }}
          >
            核心课累计 {programGaps.coreCount} /{' '}
            {programGaps.coreTarget ?? '待确认'} · 找核心课
          </button>
          <button
            type="button"
            onClick={() => {
              dispatchCatalog({
                type: 'focus',
                scope: 'professional',
                scrollY: currentCatalogScroll(),
              });
              setView('courses');
              setWorkspaceMode('catalog');
            }}
          >
            专业课累计 {programGaps.professionalCount} /{' '}
            {programGaps.professionalTarget ?? '待确认'} · 找专业课
          </button>
        </div>
        {selectedCourses.some((course) => !course.schedules.length) && (
          <p className="plan-warning">
            <Clock3 aria-hidden="true" /> 有课程上课时间待确认
          </p>
        )}
        {conflictPairs.length > 0 && (
          <p className="plan-warning">
            <TriangleAlert aria-hidden="true" /> {conflictPairs.length}{' '}
            组已知时间冲突，查看上方冲突明细
          </p>
        )}
        {[...programChecks]
          .sort(
            (a, b) =>
              ({ must_handle: 0, verification: 1, progress: 2 })[a.severity] -
              { must_handle: 0, verification: 1, progress: 2 }[b.severity],
          )
          .slice(0, 3)
          .map((check) => (
            <button
              key={check.id}
              type="button"
              onClick={() => setView('guide')}
            >
              <span>
                {check.severity === 'verification'
                  ? '待核对'
                  : check.severity === 'must_handle'
                    ? '需处理'
                    : '培养累计'}
              </span>
              <strong>{check.label}</strong>
              <small>{check.detail}</small>
            </button>
          ))}
        {!programChecks.length && (
          <p>当前检查未发现待处理项；请继续核对正式培养材料。</p>
        )}
        <button
          className="plan-full-progress"
          type="button"
          onClick={() => setView('guide')}
        >
          查看全部培养进度 <ArrowRight aria-hidden="true" />
        </button>
      </div>
      {englishQualificationCredits > 0 && (
        <p className="selection-exemption-note">
          <CheckCircle2 />
          方案合计含英语免修免考 +{formatCredits(
            englishQualificationCredits,
          )}{' '}
          学分
        </p>
      )}
      <button
        type="button"
        className="plan-context-link"
        onClick={() => setSettingsOpen(true)}
      >
        <GraduationCap />
        <span>
          {activePlan.label}
          <small>
            英语免修免考：{englishStatusLabel(englishExemptionStatus)}
          </small>
        </span>
        <Settings2 />
      </button>
      {selectedCourses.length ? (
        <>
          <div className="selection-list-heading">
            <h3>已选课程</h3>
            <button type="button" onClick={showSelectedCourses}>
              查看全部
            </button>
          </div>
          <div className="selection-list">
            {selectedCourses.map((course) => (
              <div
                key={course.id}
                data-recent-selection={
                  undoSelection?.termId === activeTermId &&
                  !undoSelection.ids.includes(course.id)
                    ? ''
                    : undefined
                }
                className={conflictingIds.has(course.id) ? 'has-conflict' : ''}
              >
                <button type="button" onClick={() => setDetailCourse(course)}>
                  <strong>{course.name}</strong>
                  <span>
                    {formatCredits(course.credits)} 学分 ·{' '}
                    {course.schedules[0]?.periodText || '时间待定'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={'移除' + course.name}
                  onClick={() => toggleCourse(course.id)}
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
          <Collapsible className="credit-details">
            <CollapsibleTrigger>
              学分分类明细
              <ChevronDown />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <h4>课程类别</h4>
              <div className="credit-breakdown">
                {selectedCreditBreakdown.map(([label, credits]) => (
                  <span key={label}>
                    {label} {formatCredits(credits)}
                  </span>
                ))}
              </div>
              <h4>培养要求归属</h4>
              <div className="credit-breakdown">
                {selectedRequirementBreakdown.map(([type, credits]) => (
                  <span key={type}>
                    {getCourseRequirementTypeLabel(type)}{' '}
                    {formatCredits(credits)}
                  </span>
                ))}
              </div>
              {creditSummary.duplicatePlannedCourseCount > 0 && (
                <p>
                  有 {creditSummary.duplicatePlannedCourseCount}{' '}
                  门已修课程，已避免重复计分。
                </p>
              )}
            </CollapsibleContent>
          </Collapsible>
        </>
      ) : (
        <div className="selection-empty">
          <CalendarDays />
          <p>把想学的课程加入课表</p>
          <span>这里会实时汇总学分与安排</span>
        </div>
      )}
      <div className="selection-actions">
        <Button onClick={showTimetable}>
          <CalendarDays />
          查看我的课表
        </Button>
        <Button
          variant="outline"
          disabled={!selectedCourses.length}
          onClick={exportSelected}
        >
          <Download />
          导出课表 CSV
        </Button>
      </div>
      <p className="export-hint">CSV 可导入 WakeUp 课程表</p>
      {
        <button
          type="button"
          className="recommendation-link"
          onClick={() => setRecommendationDialogOpen(true)}
        >
          <Sparkles />
          智能补全方案
          <ArrowRight />
        </button>
      }
      <button
        type="button"
        className="clear-selection"
        disabled={!selectedCourses.length}
        onClick={() => setClearDialogOpen(true)}
      >
        <Trash2 />
        清空当前学期
      </button>
    </aside>
  );

  // 今日空档：当前周、今天没有排课的连续节次
  const todayBusyPeriods = new Set<number>();
  if (isCurrentWeek) {
    selectedCourses.forEach((course) => {
      course.schedules.forEach((schedule) => {
        if (schedule.dayIndex !== todayIndex) return;
        if (!schedule.weeks.includes(week)) return;
        for (let period = schedule.start; period <= schedule.end; period += 1) {
          todayBusyPeriods.add(period);
        }
      });
    });
  }
  const todayGaps: Array<{ start: number; end: number }> = [];
  if (isCurrentWeek && selectedCourses.length > 0) {
    let gapStart = 0;
    for (let period = 1; period <= 13; period += 1) {
      if (!todayBusyPeriods.has(period)) {
        if (gapStart === 0) gapStart = period;
      } else if (gapStart !== 0) {
        todayGaps.push({ start: gapStart, end: period - 1 });
        gapStart = 0;
      }
    }
    if (gapStart !== 0) todayGaps.push({ start: gapStart, end: 13 });
  }
  const nowClockText = `${String(nowTick.getHours()).padStart(2, '0')}:${String(
    nowTick.getMinutes(),
  ).padStart(2, '0')}`;

  const timetableContent = (
    <div className="workspace-timetable-content">
      {selectedCourses.some((course) => !course.schedules.length) && (
        <p className="plan-warning">
          <Clock3 aria-hidden="true" />
          有课程时间待确认，尚未绘入课表。
        </p>
      )}
      {selectedCourses.length > 0 &&
        !selectedCourses.some((course) =>
          course.schedules.some((schedule) => schedule.weeks.includes(week)),
        ) && (
          <p className="browse-return-note">
            本周没有已知排课，可切换周次查看其他安排。
          </p>
        )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-slate-500">
          点击课程块可查看课程详情；课表按所选周次显示。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {week !== currentWeek && (
            <button
              type="button"
              className="timetable-back-today"
              onClick={() => setWeek(currentWeek)}
            >
              回到本周（第 {currentWeek} 周）
            </button>
          )}
          <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
            查看周次
            <NativeSelect
              aria-label="查看周次"
              className="min-w-28 [&>select]:h-10"
              onChange={(event) => setWeek(Number(event.target.value))}
              value={week}
            >
              {Array.from({ length: 20 }, (_, index) => index + 1).map(
                (value) => (
                  <NativeSelectOption key={value} value={value}>
                    第 {value} 周{value === currentWeek ? '（本周）' : ''}
                  </NativeSelectOption>
                ),
              )}
            </NativeSelect>
          </label>
        </div>
      </div>
      {selectedCourses.length ? (
        <div className="min-w-0 w-full rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          {currentWeekConflicts.size > 0 && (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <Zap className="size-4" /> 本周有 {currentWeekConflicts.size}{' '}
              门课程时间重叠，已用红色标出。
            </div>
          )}
          {isCurrentWeek && todayGaps.length > 0 && (
            <div className="timetable-gap-bar">
              <Clock3 className="size-4" aria-hidden="true" />
              <span>今日空档</span>
              {todayGaps.slice(0, 3).map((gap) => (
                <b key={`${gap.start}-${gap.end}`}>
                  第 {gap.start}
                  {gap.end > gap.start ? `-${gap.end}` : ''} 节（
                  {periodRangeText(gap.start, gap.end)}）
                </b>
              ))}
              <button
                type="button"
                className="timetable-gap-action"
                onClick={showCatalog}
              >
                去挑课
              </button>
            </div>
          )}
          <div className="w-full min-w-0 overflow-x-auto pb-2">
            <div className="timetable-grid">
              <div className="timetable-corner">节次</div>
              {DAYS.map((label, index) => (
                <div
                  className={`timetable-day${
                    isCurrentWeek && index === todayIndex ? ' is-today' : ''
                  }`}
                  key={label}
                  style={{ gridColumn: index + 2, gridRow: 1 }}
                >
                  {label}
                </div>
              ))}
              {Array.from({ length: 13 }, (_, index) => index + 1).map(
                (period) => (
                  <div
                    className="timetable-period"
                    key={period}
                    style={{ gridColumn: 1, gridRow: period + 1 }}
                  >
                    <strong>{period}</strong>
                    <span>第 {period} 节</span>
                  </div>
                ),
              )}
              {DAYS.flatMap((_, dayIndex) =>
                Array.from({ length: 13 }, (_, index) => index + 1).map(
                  (period) => (
                    <div
                      className={`timetable-cell${
                        isCurrentWeek && dayIndex === todayIndex
                          ? ' is-today'
                          : ''
                      }`}
                      key={`${dayIndex}-${period}`}
                      style={{
                        gridColumn: dayIndex + 2,
                        gridRow: period + 1,
                      }}
                    />
                  ),
                ),
              )}
              {selectedCourses.flatMap((course) =>
                course.schedules
                  .filter((schedule) => schedule.weeks.includes(week))
                  .map((schedule, scheduleIndex) => {
                    const color = courseColor(course.id);
                    const conflict = currentWeekConflicts.has(course.id);
                    const ongoing =
                      isCurrentWeek &&
                      schedule.dayIndex === todayIndex &&
                      periodState.phase === 'during' &&
                      periodState.period >= schedule.start &&
                      periodState.period <= schedule.end;
                    return (
                      <button
                        className={`timetable-course${
                          conflict ? ' timetable-course-conflict' : ''
                        }${ongoing ? ' is-ongoing' : ''}`}
                        key={`${course.id}-${scheduleIndex}`}
                        onClick={() => setDetailCourse(course)}
                        style={{
                          gridColumn: schedule.dayIndex + 2,
                          gridRow: `${schedule.start + 1} / ${schedule.end + 2}`,
                          backgroundColor: conflict ? '#ffe4e6' : color[0],
                          borderColor: conflict ? '#e11d48' : color[1],
                          color: conflict ? '#9f1239' : color[1],
                        }}
                        type="button"
                      >
                        <strong>{course.name}</strong>
                        <span>{schedule.room}</span>
                      </button>
                    );
                  }),
              )}
              {isCurrentWeek && periodState.phase === 'during' && (
                <div
                  className="timetable-now-cell"
                  style={{
                    gridColumn: todayIndex + 2,
                    gridRow: periodState.period + 1,
                  }}
                  aria-hidden="true"
                >
                  <div
                    className="timetable-nowline"
                    style={{ top: `${periodState.progress * 100}%` }}
                  >
                    <span>{nowClockText}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <CalendarDays />
          <h3>课表还是空的</h3>
          <p>回到课程列表，点击「加入课表」即可加入。</p>
          <Button
            onClick={() => {
              setTimetableOpen(false);
              showCatalog();
            }}
          >
            去选择课程
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <main
      className="course-app workspace-redesigned"
      data-layout={catalogLayout}
    >
      <a className="skip-link" href="#workspace-content">
        跳到主要内容
      </a>
      <div className="app-shell">
        <header className="app-header">
          <div className="app-identity">
            <div className="app-monogram" aria-hidden="true">
              <BookOpen />
            </div>
            <div>
              <div className="app-wordmark">
                HIAS-CSA <span>杭州高等研究院</span>
              </div>
              <h1>预选课助手</h1>
            </div>
          </div>
          <div className="header-context">
            <button
              type="button"
              className="header-selection"
              onClick={showSelectedCourses}
              aria-label={`查看已选 ${selectedCourses.length} 门课程，方案合计 ${formatCredits(selectedCredits)} 学分`}
              title={
                englishQualificationCredits > 0
                  ? `查看已选课程，合计含英语免修免考 ${formatCredits(englishQualificationCredits)} 学分`
                  : '查看已选课程'
              }
            >
              <span className="header-selection-icon" aria-hidden="true">
                <Star />
              </span>
              <span className="header-selection-metric">
                已选 <strong>{selectedCourses.length}</strong> 门
              </span>
              <span className="header-selection-divider" aria-hidden="true" />
              <span className="header-selection-metric">
                <strong>{formatCredits(selectedCredits)}</strong> 学分
              </span>
              <ArrowRight
                className="header-selection-arrow"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={() =>
                setThemeTone((tone) => (tone === 'ink' ? 'blue' : 'ink'))
              }
              aria-label={
                themeTone === 'ink'
                  ? '切换到学院蓝主题'
                  : '切换到学院风墨绿主题'
              }
              title={
                themeTone === 'ink'
                  ? '当前：学院风墨绿，点击切换学院蓝'
                  : '当前：学院蓝，点击切换学院风墨绿'
              }
            >
              <Palette aria-hidden="true" />
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setDarkMode((dark) => !dark)}
              aria-label={darkMode ? '切换到浅色模式' : '切换到深色模式'}
              title={darkMode ? '当前：深色，点击切换浅色' : '当前：浅色，点击切换深色'}
            >
              {darkMode ? (
                <Moon aria-hidden="true" />
              ) : (
                <Sun aria-hidden="true" />
              )}
            </button>
            <NativeSelect
              id="term-select"
              aria-label="切换课程数据学期"
              value={activeTermId}
              onChange={(event) => switchTerm(event.target.value)}
            >
              {availableDatasets.map((dataset) => (
                <NativeSelectOption key={dataset.id} value={dataset.id}>
                  {dataset.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button variant="outline" onClick={() => setSettingsOpen(true)}>
              <Settings2 />
              <span>培养设置</span>
            </Button>
          </div>
        </header>
        <div className="context-caption">
          <span>{audienceLabel} · 非官方模拟选课</span>
          <button
            type="button"
            onClick={() => setFeedbackContext({ term: activeDataset.label })}
          >
            意见反馈
          </button>
          <span>最终课程安排以学校正式通知为准</span>
        </div>
        {isInitialSetup && !setupBannerDismissed && (
          <output className="setup-banner">
            <span className="setup-banner-text">
              <b>培养设置待确认</b>
              {activePlan.label} ·{' '}
              {englishStatusLabel(englishExemptionStatus)}
            </span>
            <button
              type="button"
              className="setup-banner-action"
              onClick={() => setSettingsOpen(true)}
            >
              去确认
            </button>
            <button
              type="button"
              className="setup-banner-dismiss"
              onClick={() => setSetupBannerDismissed(true)}
            >
              稍后
            </button>
          </output>
        )}
        {storageReady && roomCorrection.changes.length > 0 && (
          <div className="workspace-feedback">
            <p>
              当前导入数据仍使用旧教室：《光电子材料与器件》13-110 →
              13-312（2026-09-11 更新）。
            </p>
            <p>只更新这门课的旧教室，保留时间、周次、已选课程和学位属性。</p>
            <Button
              variant="outline"
              onClick={() => {
                setCustomDatasets((datasets) =>
                  datasets.map((dataset) =>
                    dataset.id === activeDataset.id
                      ? {
                          ...dataset,
                          courses: correctKnownRooms(
                            dataset.id,
                            dataset.courses,
                          ).courses,
                        }
                      : dataset,
                  ),
                );
                setDataMessage(
                  '已更新《光电子材料与器件》教室为 13-312；已有选课和学位属性已保留。',
                );
              }}
            >
              应用教室更新
            </Button>
          </div>
        )}
        <Tabs
          className="workspace-tabs"
          orientation={verticalNavigation ? 'vertical' : 'horizontal'}
          value={view}
          onValueChange={(value) => {
            if (value === 'courses') showCatalog();
            else setView(value as typeof view);
          }}
        >
          <div className="workspace-nav">
            <div className="nav-masthead">
              <div className="m-term">{activePlan.program || activePlan.label}</div>
              <div className="m-prog">
                {activePlan.degree} · {termShortLabel}
              </div>
              <div className="m-rule" />
              <div className="m-stat">
                <span>核心课</span>
                <b>
                  {programGaps.coreCount} / {coreTarget ?? '待确认'}
                </b>
                <i className={coreMet ? 'is-ok' : 'is-warn'}>
                  {coreMet ? '达标' : '待补'}
                </i>
              </div>
              <div className="m-stat">
                <span>专业课</span>
                <b>
                  {programGaps.professionalCount} /{' '}
                  {professionalTarget ?? '待确认'}
                </b>
                <i className={professionalMet ? 'is-ok' : 'is-warn'}>
                  {professionalMet ? '达标' : '待补'}
                </i>
              </div>
              <div className="m-stat">
                <span>有效学分</span>
                <b>
                  {formatCredits(semesterEligibleCredits)}
                  {programGaps.semesterMinimumTarget !== null
                    ? ` / ${programGaps.semesterMinimumTarget}`
                    : ''}
                </b>
                <i className={eligibleMet ? 'is-ok' : 'is-warn'}>
                  {programGaps.semesterMinimumTarget === null
                    ? '不限'
                    : eligibleMet
                      ? '达标'
                      : '待补'}
                </i>
              </div>
            </div>
            <TabsList className="workspace-tab-list" aria-label="选课助手导航">
              {navigation.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="workspace-tab"
                >
                  <Icon />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {(dataMessage || dataError) && view !== 'data' && (
            <div
              className={'workspace-feedback ' + (dataError ? 'is-error' : '')}
              role={dataError ? 'alert' : 'status'}
            >
              {dataError || dataMessage}
            </div>
          )}
          {conflictPairs.length > 0 && (
            <Collapsible className="conflict-panel workspace-conflicts">
              <CollapsibleTrigger className="conflict-disclosure">
                <TriangleAlert />
                <strong>发现 {conflictPairs.length} 组时间冲突</strong>
                <span>查看冲突与替代班次</span>
                <ChevronDown />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="conflict-list">
                  {conflictPairs.map(({ left, right, slots }) => {
                    const alternatives = [left, right]
                      .map((source) => ({
                        source,
                        courses: getConflictAlternatives(source),
                      }))
                      .filter((group) => group.courses.length > 0);
                    return (
                      <div
                        className="conflict-row"
                        key={`${left.id}-${right.id}`}
                      >
                        <div className="conflict-courses">
                          <button
                            onClick={() => setDetailCourse(left)}
                            type="button"
                          >
                            {left.name}
                          </button>
                          <span>与</span>
                          <button
                            onClick={() => setDetailCourse(right)}
                            type="button"
                          >
                            {right.name}
                          </button>
                          <strong>冲突</strong>
                        </div>
                        <div className="conflict-slots">
                          {slots.map((slot, index) => (
                            <span key={`${formatConflictSlot(slot)}-${index}`}>
                              <Clock3 /> {formatConflictSlot(slot)}
                            </span>
                          ))}
                        </div>
                        {alternatives.length > 0 ? (
                          <div className="conflict-alternatives">
                            <div className="conflict-alternatives-title">
                              <Repeat2 /> 无冲突替代班次
                            </div>
                            {alternatives.map(({ source, courses }) => (
                              <div
                                className="alternative-group"
                                key={source.id}
                              >
                                <span>替换 {source.name}</span>
                                <div>
                                  {courses.slice(0, 4).map((candidate) => (
                                    <button
                                      key={candidate.id}
                                      onClick={() =>
                                        replaceCourse(source.id, candidate.id)
                                      }
                                      type="button"
                                    >
                                      换成 {candidate.name}
                                      <small>
                                        {candidate.schedules
                                          .map((item) => item.periodText)
                                          .join('、')}
                                      </small>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="conflict-no-alternative">
                            暂无可直接替换的同课无冲突班次
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
          <div
            className={
              'workspace-layout ' + (view === 'courses' ? 'with-selection' : '')
            }
          >
            <TabsContent
              value={view}
              id="workspace-content"
              className="workspace-content"
              tabIndex={0}
            >
              {view === 'courses' ? (
                <section className="catalog-page py-6">
                  <div
                    className="workspace-view-switch"
                    aria-label="工作台视图"
                  >
                    <button
                      type="button"
                      aria-pressed={workspaceMode === 'catalog'}
                      onClick={showCatalog}
                    >
                      <BookOpen aria-hidden="true" />
                      课程目录
                    </button>
                    <button
                      type="button"
                      aria-pressed={workspaceMode === 'timetable'}
                      onClick={showTimetable}
                    >
                      <CalendarDays aria-hidden="true" />
                      我的课表
                    </button>
                  </div>
                  {workspaceMode === 'timetable' ? (
                    <div className="inline-timetable">
                      <div className="section-heading">
                        <div>
                          <h2>我的模拟课表</h2>
                          <p>
                            第 {week} 周 · 已选 {selectedCourses.length} 门课程
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => setTimetableOpen(true)}
                        >
                          展开完整课表
                        </Button>
                      </div>
                      {timetableContent}
                    </div>
                  ) : (
                    <>
                      <div className="catalog-heading section-heading mb-4 flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <h2>
                            {onlySelected ? '已选课程' : '选择本学期课程'}{' '}
                            <span className="result-count">
                              {filteredCourses.length}
                            </span>
                          </h2>
                          <div className="section-description">
                            {onlySelected
                              ? '查看已选安排，点击课程名称核对详情。'
                              : '按课程、教师或上课时间查找，加入你的模拟课表。'}
                          </div>
                        </div>
                        <div className="catalog-display-controls">
                          <div
                            className="catalog-density"
                            aria-label="课程显示方式"
                          >
                            <button
                              type="button"
                              aria-pressed={catalogLayout === 'list'}
                              onClick={() => setCatalogLayout('list')}
                            >
                              列表
                            </button>
                            <button
                              type="button"
                              aria-pressed={catalogLayout === 'cards'}
                              onClick={() => setCatalogLayout('cards')}
                            >
                              卡片
                            </button>
                          </div>
                          <p className="text-sm text-slate-500">
                            已显示{' '}
                            {Math.min(visibleCount, filteredCourses.length)} /{' '}
                            {filteredCourses.length}
                          </p>
                        </div>
                      </div>

                      <div className="catalog-plan-strip">
                        <GraduationCap aria-hidden="true" />
                        <div>
                          <strong>{activePlan.label}</strong>
                          <span>
                            优先浏览方案核心课、专业课，再补充必修与选修
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSettingsOpen(true)}
                        >
                          调整培养设置 <Settings2 aria-hidden="true" />
                        </button>
                      </div>

                      <div className="catalog-filters" hidden={onlySelected}>
                        <div className="search-row">
                          <div className="search-field">
                            <Search aria-hidden="true" />
                            <Input
                              id="course-search"
                              aria-label="搜索课程"
                              placeholder="课程名称、编码、教师或教室"
                              value={query}
                              onChange={(event) => setQuery(event.target.value)}
                            />
                            {query && (
                              <button
                                type="button"
                                aria-label="清空搜索关键词"
                                onClick={() => setQuery('')}
                              >
                                <X />
                              </button>
                            )}
                          </div>
                          <Button
                            variant="outline"
                            className="filter-toggle"
                            aria-expanded={filtersOpen}
                            aria-controls="advanced-filters"
                            onClick={() => setFiltersOpen((open) => !open)}
                          >
                            <SlidersHorizontal /> 筛选
                            {activeFilterChips.length > 0 && (
                              <b>{activeFilterChips.length}</b>
                            )}
                          </Button>
                        </div>
                        <Collapsible
                          open={filtersOpen}
                          onOpenChange={setFiltersOpen}
                        >
                          <CollapsibleContent id="advanced-filters">
                            <div className="filter-reveal-inner">
                              <div className="advanced-filters">
                                {' '}
                                <NativeSelect
                                  aria-label="按开课院系筛选"
                                  className="w-full [&>select]:h-11"
                                  onChange={(event) => {
                                    setCollege(event.target.value);
                                    setSubject('全部学科/专业');
                                  }}
                                  value={college}
                                >
                                  <NativeSelectOption value="全部院系">
                                    全部院系
                                  </NativeSelectOption>
                                  {colleges.map((item) => (
                                    <NativeSelectOption key={item} value={item}>
                                      {item}
                                    </NativeSelectOption>
                                  ))}
                                </NativeSelect>
                                <NativeSelect
                                  aria-label="按所属学科或专业筛选（需先选择学院）"
                                  className="w-full [&>select]:h-11"
                                  onChange={(event) =>
                                    setSubject(event.target.value)
                                  }
                                  value={subject}
                                  disabled={college === '全部院系'}
                                >
                                  <NativeSelectOption value="全部学科/专业">
                                    全部学科/专业
                                  </NativeSelectOption>
                                  {subjectGroups.map((group) => (
                                    <optgroup
                                      key={group.id}
                                      label={group.label}
                                    >
                                      {group.items.length > 0 ? (
                                        group.items.map((item) => (
                                          <NativeSelectOption
                                            key={item}
                                            value={item}
                                          >
                                            {item}
                                          </NativeSelectOption>
                                        ))
                                      ) : (
                                        <NativeSelectOption
                                          disabled
                                          value={'empty-' + group.id}
                                        >
                                          暂无已载入专业
                                        </NativeSelectOption>
                                      )}
                                    </optgroup>
                                  ))}
                                </NativeSelect>
                                <NativeSelect
                                  aria-label="按课程类别筛选"
                                  className="w-full [&>select]:h-11"
                                  onChange={(event) =>
                                    setCategory(event.target.value)
                                  }
                                  value={category}
                                >
                                  <NativeSelectOption value="全部类别">
                                    全部课程类别
                                  </NativeSelectOption>
                                  {categories.map((item) => (
                                    <NativeSelectOption key={item} value={item}>
                                      {item}
                                    </NativeSelectOption>
                                  ))}
                                </NativeSelect>
                                <NativeSelect
                                  aria-label="按星期筛选"
                                  className="w-full [&>select]:h-11"
                                  onChange={(event) =>
                                    setDay(event.target.value)
                                  }
                                  value={day}
                                >
                                  <NativeSelectOption value="全部星期">
                                    全部星期
                                  </NativeSelectOption>
                                  {DAYS.map((item) => (
                                    <NativeSelectOption key={item} value={item}>
                                      {item}
                                    </NativeSelectOption>
                                  ))}
                                </NativeSelect>
                              </div>
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                        <div className="filter-bottom-row">
                          <div className="catalog-scope" aria-label="课程范围">
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected && planScope === 'all'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'all',
                                  onlySelected: false,
                                })
                              }
                            >
                              全部课程
                            </button>
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected && planScope === 'core'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'core',
                                  onlySelected: false,
                                })
                              }
                            >
                              本方案核心课
                            </button>
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected && planScope === 'professional'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'professional',
                                  onlySelected: false,
                                })
                              }
                            >
                              本方案专业课
                            </button>
                            <button
                              type="button"
                              aria-pressed={onlySelected}
                              onClick={showSelectedCourses}
                            >
                              已选 <b>{selectedCourses.length}</b>
                            </button>
                          </div>
                          <label className="conflict-filter">
                            <input
                              type="checkbox"
                              checked={onlyNoConflict}
                              onChange={(event) =>
                                setOnlyNoConflict(event.target.checked)
                              }
                            />
                            避开已知时间冲突
                          </label>
                        </div>
                        {!onlySelected && activeFilterChips.length > 0 && (
                          <div
                            className="active-filters"
                            aria-label="已启用的筛选条件"
                          >
                            {activeFilterChips.map((chip) => (
                              <button
                                key={chip.label}
                                type="button"
                                onClick={chip.clear}
                                aria-label={'取消筛选：' + chip.label}
                              >
                                {chip.label}
                                <X />
                              </button>
                            ))}
                            <button
                              type="button"
                              className="reset-filters"
                              onClick={clearFilters}
                            >
                              重置筛选
                            </button>
                          </div>
                        )}
                      </div>

                      {catalogNavigation.returnBrowse && !onlySelected && (
                        <p className="browse-return-note">
                          正在查看培养方案对应课程。
                          <button
                            type="button"
                            onClick={() => dispatchCatalog({ type: 'return' })}
                          >
                            返回之前的目录
                          </button>
                        </p>
                      )}
                      {onlySelected && (
                        <p className="browse-return-note">
                          正在查看全部已选课程，目录筛选已暂时绕开。
                          <button type="button" onClick={showCatalog}>
                            返回原课程目录
                          </button>
                        </p>
                      )}
                      {onlyNoConflict && !onlySelected && (
                        <p className="browse-return-note">
                          仅排除已知排课冲突；时间待确认的课程仍需人工核对。
                        </p>
                      )}
                      {onlySelected && selectedCourses.length > 0 && (
                        <div className="selected-toolbar">
                          <Button
                            variant="outline"
                            onClick={() => setTimetableOpen(true)}
                          >
                            <CalendarDays />
                            查看课表
                          </Button>
                          <Button variant="outline" onClick={exportSelected}>
                            <Download />
                            导出 CSV
                          </Button>
                          {
                            <Button
                              variant="outline"
                              onClick={() => setRecommendationDialogOpen(true)}
                            >
                              <Sparkles />
                              补充建议
                            </Button>
                          }
                          <Button
                            variant="ghost"
                            className="text-rose-700"
                            onClick={() => setClearDialogOpen(true)}
                          >
                            <Trash2 />
                            清空本学期
                          </Button>
                        </div>
                      )}
                      {filteredCourses.length ? (
                        <div
                          className={`catalog-grid catalog-compact catalog-${catalogLayout}`}
                        >
                          {filteredCourses
                            .slice(0, visibleCount)
                            .map((course) => {
                              const selected = selectedIds.includes(course.id);
                              const conflict =
                                selected && conflictingIds.has(course.id);
                              const peers = selected
                                ? (conflictPeers.get(course.id) ?? [])
                                : selectedCourses.filter(
                                    (other) =>
                                      courseFamilyKey(other) !==
                                        courseFamilyKey(course) &&
                                      coursesConflict(course, other),
                                  );
                              return (
                                <article
                                  className={`course-card ${selected ? 'course-card-selected' : ''} ${conflict ? 'course-card-conflict' : ''}`}
                                  key={course.id}
                                  data-recent-selection={
                                    selected &&
                                    undoSelection?.termId === activeTermId &&
                                    !undoSelection.ids.includes(course.id)
                                      ? ''
                                      : undefined
                                  }
                                >
                                  <div className="course-card-heading">
                                    <h3>
                                      <button
                                        className="course-title"
                                        onClick={() => setDetailCourse(course)}
                                        type="button"
                                      >
                                        {course.name}
                                      </button>
                                    </h3>
                                    <div className="course-credit">
                                      <strong>
                                        {formatCredits(course.credits)}
                                      </strong>
                                      <span>学分</span>
                                    </div>
                                  </div>
                                  <div className="course-tags">
                                    <Badge variant="secondary">
                                      {course.category}
                                    </Badge>
                                    {course.scheduleStatus === 'planned' && (
                                      <Badge
                                        className="bg-amber-50 text-amber-700"
                                        variant="secondary"
                                      >
                                        春季计划课程
                                      </Badge>
                                    )}
                                    {!isCourseApplicableToPlan(
                                      course,
                                      activePlan,
                                    ) && (
                                      <Badge
                                        className="bg-slate-100 text-slate-600"
                                        variant="secondary"
                                      >
                                        当前培养类型不适用
                                      </Badge>
                                    )}
                                    {activePlan.coreCourses.includes(
                                      course.name,
                                    ) ? (
                                      <Badge
                                        className="bg-accent text-primary"
                                        variant="secondary"
                                      >
                                        方案核心课
                                      </Badge>
                                    ) : activePlan.professionalCourses.includes(
                                        course.name,
                                      ) ? (
                                      <Badge
                                        className="bg-accent text-primary"
                                        variant="secondary"
                                      >
                                        方案专业课
                                      </Badge>
                                    ) : null}
                                    {isInnovationCourse(course) && (
                                      <Badge variant="secondary">
                                        创新创业
                                      </Badge>
                                    )}
                                    {selected && (
                                      <Badge variant="secondary">
                                        {designationLabel(
                                          courseDesignation(course),
                                        )}
                                      </Badge>
                                    )}
                                    {selected &&
                                      courseDesignation(course) ===
                                        'degree' && (
                                        <Badge variant="outline">
                                          {recognitionStatusLabel(
                                            getCourseRoleEligibility(
                                              course,
                                              activePlan,
                                            ).status,
                                          )}
                                        </Badge>
                                      )}
                                  </div>
                                  <div className="course-divider my-3.5 h-px bg-slate-100" />
                                  <div className="course-people grid grid-cols-2 gap-3 text-sm">
                                    <div className="info-pair">
                                      <Users />
                                      <span>
                                        <strong>{course.teacher}</strong>
                                        <small>任课教师</small>
                                      </span>
                                    </div>
                                    <div className="info-pair">
                                      <GraduationCap />
                                      <span>
                                        <strong>{course.subject}</strong>
                                        <small>{course.college}</small>
                                      </span>
                                    </div>
                                  </div>
                                  <div className="course-extra mt-4">
                                    <span>
                                      <ClipboardCheck />{' '}
                                      {course.examMode || '考试方式待定'}
                                    </span>
                                    <span>
                                      <Presentation />{' '}
                                      {course.teachingMode || '授课方式待定'}
                                    </span>
                                    <span>
                                      <Clock3 /> {course.hours || '学时待定'}
                                    </span>
                                  </div>
                                  {peers.length > 0 && (
                                    <div className="course-conflict-note">
                                      <Zap />
                                      <span>
                                        与{' '}
                                        {peers
                                          .map((peer) => peer.name)
                                          .join('、')}{' '}
                                        的上课时间冲突
                                      </span>
                                    </div>
                                  )}
                                  <div className="course-time-block">
                                    <div className="course-schedule-label">
                                      <CalendarDays aria-hidden="true" />
                                      上课安排
                                    </div>
                                    {course.schedules.length ? (
                                      <>
                                        <ScheduleLines
                                          schedules={course.schedules.slice(
                                            0,
                                            1,
                                          )}
                                        />
                                        {course.schedules.length > 1 && (
                                          <details className="schedule-more">
                                            <summary>
                                              另有 {course.schedules.length - 1}{' '}
                                              组安排
                                            </summary>
                                            <ScheduleLines
                                              schedules={course.schedules.slice(
                                                1,
                                              )}
                                            />
                                          </details>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-sm text-amber-700">
                                        上课时间待确认
                                      </span>
                                    )}
                                  </div>
                                  <div className="course-enrollment">
                                    {formatEnrollment(course)}
                                  </div>
                                  <div className="course-card-footer">
                                    <button
                                      className="course-detail-link"
                                      type="button"
                                      onClick={() => setDetailCourse(course)}
                                    >
                                      课程详情
                                      <ArrowRight />
                                    </button>
                                    <Button
                                      disabled={!storageReady}
                                      variant={selected ? 'outline' : 'default'}
                                      aria-pressed={selected}
                                      aria-label={
                                        (selected ? '移除' : '选择') +
                                        course.name
                                      }
                                      onClick={() => toggleCourse(course.id)}
                                    >
                                      {selected ? <CheckCircle2 /> : <Plus />}
                                      {selected ? '已选 · 移除' : '加入课表'}
                                    </Button>
                                  </div>
                                </article>
                              );
                            })}
                        </div>
                      ) : (
                        <div className="empty-state">
                          <SlidersHorizontal />
                          <h3>
                            {!initialCourses.length
                              ? '本学期尚未载入课程数据'
                              : onlySelected && !selectedCourses.length
                                ? '还没有选择课程'
                                : '没有找到匹配课程'}
                          </h3>
                          <p>
                            {initialCourses.length
                              ? onlySelected && !selectedCourses.length
                                ? '切换到全部课程，找到想学的课程后点击「加入课表」。'
                                : '试试缩短关键词，或取消上方的筛选条件。'
                              : '请在“数据管理”中导入本学期课程 JSON；当前学期的选课记录会独立保存。'}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <Button
                              onClick={
                                onlySelected ? showCatalog : clearFilters
                              }
                              variant="outline"
                            >
                              {onlySelected && !selectedCourses.length
                                ? '浏览全部课程'
                                : '重置筛选'}
                            </Button>
                            {!initialCourses.length && (
                              <Button
                                onClick={() => setView('data')}
                                variant="outline"
                              >
                                打开数据管理
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                      {visibleCount < filteredCourses.length && (
                        <div className="mt-6 flex justify-center">
                          <Button
                            className="h-11 rounded-xl px-6"
                            onClick={() =>
                              patchCatalog({
                                visibleCount: visibleCount + PAGE_SIZE,
                              })
                            }
                            variant="outline"
                          >
                            <ChevronDown /> 显示更多课程
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </section>
              ) : view === 'data' ? (
                <section className="py-6">
                  <div className="section-heading mb-5">
                    <p>DATA MANAGEMENT</p>
                    <h2>数据管理</h2>
                    <div className="section-description">
                      更新课程数据、导出/恢复个人备份都在这里完成。所有数据仍只保存在当前浏览器；导入失败不会覆盖原数据。
                    </div>
                  </div>
                  {(dataManagementMessage ||
                    dataManagementError ||
                    dataMessage ||
                    dataError) && (
                    <div
                      className={`mb-4 rounded-xl border px-3 py-2.5 text-sm leading-6 ${
                        dataManagementError || dataError
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                      role={
                        dataManagementError || dataError ? 'alert' : 'status'
                      }
                    >
                      {dataManagementError ||
                        dataError ||
                        dataManagementMessage ||
                        dataMessage}
                    </div>
                  )}
                  <div className="data-management-grid">
                    <article className="data-management-card">
                      <div className="data-management-card-head">
                        <GraduationCap />
                        <div>
                          <h3>导入培养方案</h3>
                          <p>
                            添加其他培养方向的方案，导入后可在“培养设置”中选择。
                          </p>
                        </div>
                      </div>
                      <input
                        accept=".json,application/json"
                        className="sr-only"
                        onChange={handleProgramPlanImport}
                        ref={programPlanFileRef}
                        type="file"
                      />
                      <Button
                        className="mt-4 h-10"
                        variant="outline"
                        onClick={() => programPlanFileRef.current?.click()}
                      >
                        <RefreshCw />
                        选择培养方案 JSON
                      </Button>
                      {(programPlanMessage || programPlanError) && (
                        <p
                          className="mt-3 text-sm"
                          role={programPlanError ? 'alert' : 'status'}
                        >
                          {programPlanError || programPlanMessage}
                        </p>
                      )}
                    </article>

                    <article className="data-management-card">
                      <div className="data-management-card-head">
                        <RefreshCw />
                        <div>
                          <h3>更新课程数据</h3>
                          <p>
                            支持课程
                            JSON；按课程编码尝试保留对应学期的已选记录。
                          </p>
                        </div>
                      </div>
                      <input
                        accept=".json,application/json"
                        className="sr-only"
                        onChange={handleCourseDataImport}
                        ref={dataFileRef}
                        type="file"
                      />
                      <Button
                        className="mt-4 h-10 rounded-xl"
                        onClick={() => dataFileRef.current?.click()}
                      >
                        选择课程数据 JSON
                      </Button>
                      <p className="data-management-note">
                        更新同一学期时，会尝试保留已选课程；切换学期后，各学期的选课记录独立保存。
                      </p>
                    </article>
                    <article className="data-management-card">
                      <div className="data-management-card-head">
                        <Download />
                        <div>
                          <h3>备份与恢复</h3>
                          <p>
                            备份版本 v{BACKUP_VERSION}{' '}
                            包含学期课程、选课、属性、培养方案、历史记录和免修状态。
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          className="h-10 rounded-xl"
                          onClick={exportBackup}
                        >
                          <Download /> 导出完整备份
                        </Button>
                        <input
                          accept=".json,application/json"
                          className="sr-only"
                          onChange={handleBackupImport}
                          ref={backupFileRef}
                          type="file"
                        />
                        <Button
                          className="h-10 rounded-xl"
                          onClick={() => backupFileRef.current?.click()}
                          variant="outline"
                        >
                          <RefreshCw /> 选择备份恢复
                        </Button>
                      </div>
                      {restorePreview && (
                        <section
                          className="restore-preview"
                          aria-label="确认恢复备份"
                        >
                          <strong>恢复前预览</strong>
                          <ul>
                            {restorePreview.summary.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              className="h-9 rounded-lg"
                              onClick={applyRestore}
                            >
                              确认应用恢复
                            </Button>
                            <Button
                              className="h-9 rounded-lg"
                              onClick={() => setRestorePreview(null)}
                              variant="outline"
                            >
                              取消
                            </Button>
                          </div>
                        </section>
                      )}
                    </article>
                    <article className="data-management-card sm:col-span-2">
                      <div className="data-management-card-head">
                        <ClipboardList />
                        <div>
                          <h3>历史学分与讲座认定</h3>
                          <p>
                            已修课程按培养要求累计；讲座先记学时，学年结束认定后再计已修学分。数据仅存本机。
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-700">
                              历史已修
                            </h4>
                            <Badge variant="secondary">
                              {formatCredits(creditSummary.historicalCredits)}{' '}
                              学分
                            </Badge>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <NativeSelect
                              aria-label="历史学期"
                              onChange={(event) =>
                                setHistoryDraft((current) => ({
                                  ...current,
                                  term: event.target.value,
                                }))
                              }
                              value={historyDraft.term}
                            >
                              <NativeSelectOption value="" disabled>
                                选择学期
                              </NativeSelectOption>
                              {availableDatasets.map((dataset) => (
                                <NativeSelectOption
                                  key={dataset.id}
                                  value={dataset.label}
                                >
                                  {dataset.label}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                            <Input
                              aria-label="历史学分"
                              onChange={(event) =>
                                setHistoryDraft((current) => ({
                                  ...current,
                                  credits: event.target.value,
                                }))
                              }
                              placeholder="学分"
                              type="number"
                              value={historyDraft.credits}
                            />
                            <Input
                              aria-label="历史课程名称，可留空"
                              onChange={(event) =>
                                setHistoryDraft((current) => ({
                                  ...current,
                                  courseName: event.target.value,
                                }))
                              }
                              placeholder="课程名称（可留空）"
                              value={historyDraft.courseName}
                            />
                            <NativeSelect
                              aria-label="历史课程类别"
                              onChange={(event) =>
                                setHistoryDraft((current) => ({
                                  ...current,
                                  category: event.target.value,
                                }))
                              }
                              value={historyDraft.category}
                            >
                              {[
                                '公共必修课',
                                '公共选修课',
                                '专业核心课',
                                '学科核心课',
                                '专业课',
                                '研讨课',
                                '实验课',
                              ].map((value) => (
                                <NativeSelectOption key={value} value={value}>
                                  {value}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                            <NativeSelect
                              aria-label="历史课程学位属性"
                              className="col-span-2"
                              onChange={(event) =>
                                setHistoryDraft((current) => ({
                                  ...current,
                                  designation: event.target
                                    .value as HistoricalRecord['designation'],
                                }))
                              }
                              value={historyDraft.designation}
                            >
                              <NativeSelectOption value="unknown">
                                学位属性待核验
                              </NativeSelectOption>
                              <NativeSelectOption value="degree">
                                学位课
                              </NativeSelectOption>
                              <NativeSelectOption value="non-degree">
                                非学位课
                              </NativeSelectOption>
                            </NativeSelect>
                          </div>
                          <NativeSelect
                            aria-label="历史课程培养层次"
                            value={historyDraft.level}
                            onChange={(event) =>
                              setHistoryDraft((current) => ({
                                ...current,
                                level: event.target.value,
                              }))
                            }
                          >
                            <NativeSelectOption value="">
                              培养层次未知（或按匹配课程）
                            </NativeSelectOption>
                            <NativeSelectOption value="硕士课程">
                              硕士专属课程
                            </NativeSelectOption>
                            <NativeSelectOption value="硕博通用课程">
                              硕博通用课程
                            </NativeSelectOption>
                            <NativeSelectOption value="博士课程">
                              博士课程
                            </NativeSelectOption>
                          </NativeSelect>
                          <Button
                            className="mt-2 h-9 w-full"
                            onClick={addHistoricalRecord}
                          >
                            <ClipboardList /> 添加历史记录
                          </Button>
                          {historyToVerify.length > 0 && (
                            <div className="my-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6">
                              <h5 className="font-semibold text-amber-800">
                                旧数据核验清单 · {historyToVerify.length} 项
                              </h5>
                              <p className="text-xs text-slate-600">
                                请依据原始材料补充，不要猜测。修改后统计自动更新，原记录不会被删除。
                              </p>
                              <ul className="mt-2 space-y-2">
                                {historyToVerify.map((record) => (
                                  <li key={record.id}>
                                    <a
                                      className="font-medium text-primary underline"
                                      href={`#history-record-${record.id}`}
                                    >
                                      {record.courseName || '未命名历史课程'}
                                    </a>
                                    <p className="text-xs text-amber-800">
                                      {isAttendanceRecord(record)
                                        ? !lectureAcademicYear(record.term)
                                          ? '学年缺失：补充学年后才能正确汇总预计讲座学分。'
                                          : '旧讲座换算：请核对教务认定结果；原小数学分不直接作为已修。'
                                        : '专业课程层次待核验：在下方补充层次后重新判断博士培养学分。'}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {historicalRecords.length > 0 && (
                            <div className="history-record-list mt-2">
                              {historicalRecords.map((record) => (
                                <div
                                  key={record.id}
                                  id={`history-record-${record.id}`}
                                >
                                  <span>
                                    {record.courseName || '分类学分'} ·{' '}
                                    {record.term}
                                  </span>
                                  <b>
                                    {isAttendanceRecord(record)
                                      ? `${record.hours ?? (record.attendanceCount ?? 0) * 2} 学时 · ${record.lectureStatus === 'recognized' ? '已登记认定' : '待学年结束认定'}${record.lectureStatus === undefined ? '（保留旧换算值，未直接计分）' : ''}`
                                      : `${formatCredits(record.credits)} 学分`}
                                  </b>
                                  {isAttendanceRecord(record) &&
                                    !lectureAcademicYear(record.term) && (
                                      <Input
                                        aria-label={`${record.courseName}记录学年`}
                                        placeholder="如2026-2027"
                                        defaultValue={record.term}
                                        onBlur={(event) => {
                                          if (
                                            lectureAcademicYear(
                                              event.target.value,
                                            )
                                          )
                                            setHistoricalRecords((current) =>
                                              current.map((item) =>
                                                item.id === record.id
                                                  ? {
                                                      ...item,
                                                      term: event.target.value,
                                                      lectureStatus:
                                                        'attendance',
                                                    }
                                                  : item,
                                              ),
                                            );
                                        }}
                                      />
                                    )}
                                  {doctoralProfessionalLevel(
                                    historicalCourseLike(record),
                                    activePlan,
                                  ) !== 'eligible' && (
                                    <span className="text-xs text-amber-700">
                                      未计入博士培养：
                                      {record.level || '层次待核验'}
                                    </span>
                                  )}
                                  {!isAttendanceRecord(record) && (
                                    <NativeSelect
                                      aria-label={`${record.courseName}历史培养层次`}
                                      value={record.level ?? ''}
                                      onChange={(event) =>
                                        setHistoricalRecords((current) =>
                                          current.map((item) =>
                                            item.id === record.id
                                              ? {
                                                  ...item,
                                                  level: event.target.value,
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                    >
                                      <NativeSelectOption value="">
                                        层次未知/按编码
                                      </NativeSelectOption>
                                      <NativeSelectOption value="硕士课程">
                                        硕士专属
                                      </NativeSelectOption>
                                      <NativeSelectOption value="硕博通用课程">
                                        硕博通用
                                      </NativeSelectOption>
                                      <NativeSelectOption value="博士课程">
                                        博士
                                      </NativeSelectOption>
                                    </NativeSelect>
                                  )}
                                  <button
                                    aria-label={`删除${record.courseName || record.category}历史记录`}
                                    onClick={() =>
                                      setHistoricalRecords((current) =>
                                        current.filter(
                                          (item) => item.id !== record.id,
                                        ),
                                      )
                                    }
                                    type="button"
                                  >
                                    <X />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-700">
                              讲座学时与学年认定
                            </h4>
                            <Badge variant="secondary">
                              分学年、分类别累计
                            </Badge>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <NativeSelect
                              aria-label="讲座学期"
                              onChange={(event) =>
                                setHiasDraft((current) => ({
                                  ...current,
                                  term: event.target.value,
                                }))
                              }
                              value={hiasDraft.term}
                            >
                              <NativeSelectOption value="" disabled>
                                选择学期
                              </NativeSelectOption>
                              {availableDatasets.map((dataset) => (
                                <NativeSelectOption
                                  key={dataset.id}
                                  value={dataset.label}
                                >
                                  {dataset.label}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                            <Input
                              aria-label="讲座参加次数"
                              min="1"
                              onChange={(event) =>
                                setHiasDraft((current) => ({
                                  ...current,
                                  attendanceCount: event.target.value,
                                }))
                              }
                              placeholder="参加次数"
                              type="number"
                              value={hiasDraft.attendanceCount}
                            />
                          </div>
                          <NativeSelect
                            aria-label="讲座类别"
                            value={hiasDraft.kind}
                            onChange={(event) =>
                              setHiasDraft((current) => ({
                                ...current,
                                kind: event.target.value as 'hias' | 'frontier',
                              }))
                            }
                          >
                            <NativeSelectOption value="hias">
                              HIAS讲堂 · 公共选修
                            </NativeSelectOption>
                            <NativeSelectOption value="frontier">
                              科学前沿讲座 · 专业非学位
                            </NativeSelectOption>
                          </NativeSelect>
                          <div className="mt-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-500">
                            本次学时：
                            {hiasPreview
                              ? `${hiasPreview.hours} 学时；本次满20学时部分预计 ${hiasPreview.credits} 分，最终按同学年累计认定`
                              : '每次2学时，每满20学时预计1分，暂无上限；学年结束认定'}
                          </div>
                          <Button
                            className="mt-2 h-9 w-full"
                            onClick={addHiasRecord}
                          >
                            <ClipboardList /> 添加讲座记录
                          </Button>
                          <p className="mt-2 text-xs text-slate-500">
                            两类讲座不混算，未满20学时不跨学年结转；均不计秋春最低10分。下方“登记认定”仅记录你已获得的教务结果，不是本工具审批。
                          </p>
                          {lectureProgress.map((group) => (
                            <div
                              key={group.key}
                              className="mt-2 rounded-lg border bg-white p-3 text-xs leading-6"
                            >
                              <b>
                                {group.year ?? '学年待核验'} ·{' '}
                                {group.kind === 'hias'
                                  ? 'HIAS讲堂'
                                  : '科学前沿讲座'}
                              </b>
                              <p>
                                {group.hours} 学时 · 预计可认定{' '}
                                {group.estimatedCredits} 分 · 已登记认定{' '}
                                {group.recognizedCredits} 分
                              </p>
                              {group.legacy && (
                                <p className="text-amber-700">
                                  含旧版换算记录：原值保留，不再直接按小数学分累计，请核实学年和认定结果。
                                </p>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  !group.year ||
                                  group.estimatedCredits ===
                                    group.recognizedCredits
                                }
                                onClick={() =>
                                  setLectureConfirmation({
                                    key: group.key,
                                    revoke: false,
                                  })
                                }
                              >
                                登记学年结束后的认定结果
                              </Button>
                              {group.recognizedCredits > 0 && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setLectureConfirmation({
                                      key: group.key,
                                      revoke: true,
                                    })
                                  }
                                >
                                  撤回认定登记
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </article>
                  </div>
                  <div className="source-compare-note mt-5">
                    <ShieldCheck />
                    <span>
                      恢复会替换备份中包含的自定义数据和个人记录；内置课程与培养方案不会被删除。无法匹配的课程记录会在备份中保留，需重新导入对应课程数据后再使用。
                    </span>
                  </div>
                </section>
              ) : view === 'notice' ? (
                <section className="py-6">
                  <div className="section-heading mb-5">
                    <p>COURSE SELECTION GUIDE</p>
                    <h2>选课须知</h2>
                    <div className="section-description">
                      根据《国科大杭州高等研究院课程学习与选课须知（2026-2027
                      学年）》整理，供模拟选课时快速查阅；正式安排仍以学校通知和选课系统为准。
                    </div>
                  </div>

                  <div className="notice-grid">
                    {NOTICE_SECTIONS.map((section) => (
                      <article className="notice-card" key={section.title}>
                        <div className="notice-card-title">
                          <Info />
                          <h3>{section.title}</h3>
                        </div>
                        <div className="notice-list">
                          {section.items.map((item) => (
                            <div className="notice-item" key={item.label}>
                              <strong>{item.label}</strong>
                              <p>{item.detail}</p>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="source-compare-note mt-5">
                    <FileSpreadsheet />
                    <span>
                      本页内容来源于课程须知
                      PDF，重点用于提醒时间节点和通用规则，不会替代个人培养方案。若学院要求更高学分或有特殊规定，应以学院要求为准。
                    </span>
                  </div>
                </section>
              ) : view === 'guide' ? (
                <section className="guide-page py-6">
                  <div className="guide-plan-summary">
                    <div className="program-summary-header">
                      <div>
                        <h2>{activePlan.label}</h2>
                        <p>培养进度 · 历史已修与各学期已选/计划</p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => setSettingsOpen(true)}
                      >
                        <Settings2 />
                        培养设置
                      </Button>
                    </div>
                    <div className="program-credit-overview">
                      <div className="program-credit-total">
                        <span>预计累计</span>
                        <strong>
                          {formatCredits(programCreditSummary.estimatedCredits)}{' '}
                          <small>
                            {activePlan.totalCredits === null
                              ? ' 学分 · 总要求待核验'
                              : `/ ${activePlan.totalCredits} 学分`}
                          </small>
                        </strong>
                        <span>
                          {activePlan.totalCredits === null
                            ? '请结合培养类型核对学院完整要求'
                            : programCreditSummary.estimatedCredits >=
                                activePlan.totalCredits
                              ? '总量已够，仍需核对分类与门数'
                              : `总量还差 ${formatCredits(activePlan.totalCredits - programCreditSummary.estimatedCredits)} 学分`}
                        </span>
                      </div>
                      <p className="program-credit-sources">
                        <span>
                          已修{' '}
                          {formatCredits(
                            programCreditSummary.historicalCredits,
                          )}
                        </span>
                        <span>
                          各学期已选/计划{' '}
                          {formatCredits(programCreditSummary.plannedCredits)}
                        </span>
                        <span>
                          当前学期预选{' '}
                          {formatCredits(creditSummary.plannedCredits)}
                        </span>
                        <span>
                          英语免修 +{formatCredits(englishQualificationCredits)}{' '}
                          学分
                        </span>
                      </p>
                      {englishExemptionStatus === 'approved' && (
                        <p className="px-6 pb-3 text-xs leading-5 text-slate-600">
                          获准硕士英语免修3学分计入培养累计及秋季最低10学分，春季不重复增加；与已选/历史英语去重，不替代博士学位英语。依据2026-09-17补充确认。
                        </p>
                      )}
                    </div>
                    {(programPlanMessage || programPlanError) && (
                      <div
                        className={`guide-feedback mb-4 rounded-xl border px-3 py-2.5 text-sm leading-6 ${
                          programPlanError
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                        role={programPlanError ? 'alert' : 'status'}
                      >
                        {programPlanError || programPlanMessage}
                      </div>
                    )}

                    {programChecks.length > 0 && (
                      <div
                        className="mb-5 space-y-2"
                        aria-label="培养方案体检结果"
                      >
                        {programChecks.map((check) => {
                          const tone =
                            check.severity === 'must_handle'
                              ? 'border-rose-200 bg-rose-50 text-rose-800'
                              : check.severity === 'verification'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800';
                          const prefix =
                            check.severity === 'must_handle'
                              ? '本学期必须处理'
                              : check.severity === 'verification'
                                ? '待确认事项'
                                : '培养方案进度';
                          return (
                            <div
                              className={`rounded-xl border px-3 py-2.5 text-sm leading-6 ${tone}`}
                              key={check.id}
                            >
                              <div className="font-semibold">
                                {prefix} · {check.label}
                              </div>
                              {check.relatedCourseGroups?.map((group) => (
                                <div className="mt-2" key={group.label}>
                                  <div className="mb-1 text-xs font-semibold text-amber-900">
                                    相关课程 · {group.label}
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {group.names.map((name) => (
                                      <span
                                        className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-sm font-medium text-amber-900 shadow-sm"
                                        key={name}
                                      >
                                        {name}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ))}
                              <p className="mt-2 text-sm leading-6">
                                {check.detail}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="guide-progress">
                      <h3>
                        分类学分 <small>预计累计 / 要求</small>
                      </h3>
                      <p className="mt-2 text-xs leading-5 text-slate-500">
                        历史已修 + 各学期预选/计划 + 不重复的免修资格 =
                        预计累计。展开明细可核对来源；春季计划不等于已正式开课或已修完成。
                      </p>
                      <div className="requirement-grid mt-3">
                        {[
                          [
                            '公共必修学位课',
                            formatRequirementProgress(
                              programCreditSummary.publicRequiredDegreeCredits,
                              publicRequiredDegreeTarget,
                            ),
                          ],
                          [
                            '专业学位课',
                            formatRequirementProgress(
                              programCreditSummary.professionalDegreeCredits,
                              activePlan.degreeCourseCredits,
                            ),
                          ],
                          [
                            '专业选修课',
                            formatRequirementProgress(
                              programCreditSummary.professionalElectiveCredits,
                              activePlan.professionalNonDegreeCredits,
                            ),
                          ],
                          [
                            '普通公共选修课',
                            formatRequirementProgress(
                              programCreditSummary.ordinaryPublicElectiveCredits,
                              publicElectiveTarget,
                            ),
                          ],
                          [
                            '公共必修非学位课',
                            formatRequirementProgress(
                              programCreditSummary.publicRequiredNonDegreeCredits,
                              publicRequiredNonDegreeTarget,
                            ),
                          ],
                          [
                            '创新创业课',
                            formatRequirementProgress(
                              programCreditSummary.innovationCredits,
                              activePlan.innovationCredits,
                            ),
                          ],
                        ].map(([label, value]) => (
                          <div
                            className="requirement-item"
                            key={`progress-${label}`}
                          >
                            <span>{label}</span>
                            <strong>{value}</strong>
                            <CreditDetails
                              label={label}
                              entries={programCreditSummary.entries}
                              termFor={(entry) =>
                                entry.term ||
                                (entry.origin === 'exemption'
                                  ? '培养累计；仅贡献秋季最低学分'
                                  : availableDatasets
                                      .filter((dataset) =>
                                        dataset.courses.some(
                                          (course) =>
                                            course.id === entry.course.id,
                                        ),
                                      )
                                      .map((dataset) => dataset.label)
                                      .join('、') || '学期待核对')
                              }
                            />
                            {label === '专业学位课' &&
                              programCreditSummary.approvalRequiredDegreeCredits >
                                0 && (
                                <small className="text-xs leading-5 text-amber-700">
                                  已确认{' '}
                                  {formatCredits(
                                    programCreditSummary.professionalDegreeCredits,
                                  )}{' '}
                                  /{' '}
                                  {formatCredits(
                                    activePlan.degreeCourseCredits,
                                  )}{' '}
                                  学分；非本专业的专业类课程 +
                                  {formatCredits(
                                    programCreditSummary.approvalRequiredDegreeCredits,
                                  )}{' '}
                                  学分，规划合计{' '}
                                  {formatCredits(
                                    programCreditSummary.professionalDegreeCreditsWithApproval,
                                  )}{' '}
                                  学分（待确认，不触发培养要求完成）
                                </small>
                              )}
                          </div>
                        ))}
                      </div>
                      {allSelectedCourses.some(
                        (course) => !isCourseApplicable(course, activePlan),
                      ) && (
                        <details className="mt-3 text-sm">
                          <summary className="cursor-pointer text-amber-800">
                            查看未计入培养累计的已选课程
                          </summary>
                          <ul className="mt-2 space-y-2">
                            {allSelectedCourses
                              .filter(
                                (course) =>
                                  !isCourseApplicable(course, activePlan),
                              )
                              .map((course) => (
                                <li key={course.id}>
                                  <b>{course.name}</b> · 未计入{' '}
                                  {formatCredits(course.credits)} 学分
                                  <p className="text-xs text-slate-600">
                                    {doctoralProfessionalLevel(
                                      course,
                                      activePlan,
                                    ) === 'verification'
                                      ? '专业课程层次缺失或冲突，请核对材料。'
                                      : '课程培养层次或适用学生类别不符合当前培养方向；已选记录保留，不等于禁止修读。'}
                                  </p>
                                </li>
                              ))}
                          </ul>
                        </details>
                      )}
                      {(activePlan.innovationCredits ?? 0) > 0 && (
                        <p className="mt-2 text-xs leading-5 text-slate-500">
                          公共选修体系合计要求{' '}
                          {formatCredits(
                            (publicElectiveTarget ?? 0) +
                              (activePlan.innovationCredits ?? 0),
                          )}{' '}
                          学分 = 普通公共选修{' '}
                          {formatCredits(publicElectiveTarget ?? 0)} 学分 +
                          创新创业{' '}
                          {formatCredits(activePlan.innovationCredits ?? 0)}{' '}
                          学分；创新创业已包含在体系合计内，不重复增加。
                        </p>
                      )}
                      {programCreditSummary.approvalRequiredDegreeCredits >
                        0 && (
                        <p className="mt-2 text-xs leading-5 text-amber-700">
                          非本专业的专业类课程可以作为专业学位规划学分补充，但不能替代本人培养方案的核心
                          2 门和专业 2
                          门；建议根据学校官网、学院培养方案和教务系统确认是否可以设置为学位课，并与自己的导师确认课程安排是否合理。
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="guide-coverage">
                    <h3>学位课门数要求（各学期规划累计）</h3>
                    <p className="mb-3 text-xs leading-5 text-slate-500">
                      预选与春季计划不等于已修完成。所有课程安排均建议与自己的导师确认是否合理。
                    </p>
                    <div className="degree-rule-grid">
                      {[
                        {
                          label: '核心课',
                          minimum: programGaps.coreTarget,
                          counted: selectedDegreeCoreCount,
                        },
                        {
                          label: '专业课',
                          minimum: programGaps.professionalTarget,
                          counted: selectedDegreeProfessionalCount,
                        },
                      ].map((rule) => (
                        <article className="degree-rule-card" key={rule.label}>
                          <div className="degree-rule-heading">
                            <h4>
                              <Target />
                              {rule.label}
                            </h4>
                            <span
                              className={
                                rule.minimum !== null &&
                                rule.counted >= rule.minimum
                                  ? 'rule-met'
                                  : ''
                              }
                            >
                              {rule.minimum === null
                                ? '待学院确认'
                                : rule.counted >= rule.minimum
                                  ? '门数已满足'
                                  : '尚差 ' +
                                    (rule.minimum - rule.counted) +
                                    ' 门'}
                            </span>
                          </div>
                          {rule.minimum === null ? (
                            <p className="degree-rule-minimum">
                              核心/专业门数要求待学院确认
                            </p>
                          ) : (
                            <p className="degree-rule-minimum">
                              至少 <strong>{rule.minimum}</strong> 门
                              <span>作为学位课</span>
                            </p>
                          )}
                          <div className="degree-rule-status">
                            <span>
                              当前计入 <b>{rule.counted}</b> 门
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                    <p className="degree-rule-note">
                      待确认属性的课程暂不计入门数。
                      {unsetDesignationCount > 0 && (
                        <a href="#guide-pending">
                          确认 {unsetDesignationCount} 门课程 <ArrowRight />
                        </a>
                      )}
                    </p>
                  </div>
                  {activePlan.note && (
                    <div className="guide-note program-note mt-4">
                      <Info /> {activePlan.note}
                    </div>
                  )}

                  <section
                    id="guide-pending"
                    className="guide-course-workspace"
                    aria-labelledby="guide-course-workspace-title"
                  >
                    <div className="guide-course-workspace-head">
                      <div>
                        <h3 id="guide-course-workspace-title">
                          培养方案课程与学位属性
                        </h3>
                        <p>
                          {activeTermDisplayLabel} ·
                          加入课程后可直接设置学位属性
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          上方培养进度按各学期已选课程合并计算；下方课程列表仅显示当前学期，切换学期可查看或调整对应课程。
                        </p>
                      </div>
                      <Badge variant="secondary">
                        已选 {selectedCourses.length} 门 · 属性未设置{' '}
                        {unsetDesignationCount} 门
                      </Badge>
                    </div>
                    {selectedTermSummaries.length > 0 && (
                      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm text-slate-800">
                            跨学期已选课程
                          </strong>
                          <span className="text-xs text-slate-500">
                            培养进度已合并计算
                          </span>
                        </div>
                        <div className="mt-2 space-y-2">
                          {selectedTermSummaries.map(({ dataset, courses }) => (
                            <div
                              className="flex flex-wrap items-center gap-2 text-xs leading-5"
                              key={dataset.id}
                            >
                              <strong className="text-slate-700">
                                {dataset.shortLabel || dataset.label}
                              </strong>
                              <span className="text-slate-600">
                                {courses
                                  .map((course) => course.name)
                                  .join('、')}
                              </span>
                              {dataset.id !== activeTermId && (
                                <button
                                  className="text-primary underline underline-offset-2"
                                  onClick={() => setActiveTermId(dataset.id)}
                                  type="button"
                                >
                                  查看/调整
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="guide-course-library merged-course-library">
                      {programCourseGroups
                        .filter(
                          (group) =>
                            group.kind !== 'other' || group.courses.length > 0,
                        )
                        .map(({ title, courses, kind }) => (
                          <div
                            className={`program-course-group ${kind === 'other' ? 'program-course-other' : ''}`}
                            key={title}
                          >
                            <div className="program-course-group-title">
                              <div>
                                <h3>{title}</h3>
                              </div>
                              <Badge variant="secondary">
                                已选{' '}
                                {
                                  courses.filter((course) =>
                                    selectedIds.includes(course.id),
                                  ).length
                                }{' '}
                                / {courses.length} 门
                              </Badge>
                            </div>
                            <div className="program-course-list">
                              {courses.map((course) => {
                                const selected = selectedIds.includes(
                                  course.id,
                                );
                                const designation = courseDesignation(course);
                                const degreeEligibility =
                                  getCourseRoleEligibility(course, activePlan);
                                const degreeSelectable =
                                  degreeEligibility.status !== 'ineligible';
                                return (
                                  <div
                                    className={`program-course-row ${selected ? 'program-course-row-selected' : ''}`}
                                    key={course.id}
                                  >
                                    <button
                                      onClick={() => setDetailCourse(course)}
                                      type="button"
                                    >
                                      <strong>
                                        {course.name}
                                        {selected && (
                                          <span className="program-course-selected-label">
                                            已选
                                          </span>
                                        )}
                                        {course.scheduleStatus ===
                                          'planned' && (
                                          <span className="program-course-selected-label text-amber-700">
                                            春季计划
                                          </span>
                                        )}
                                      </strong>
                                      <span>
                                        {course.teacher} ·{' '}
                                        {formatCredits(course.credits)} 学分 ·{' '}
                                        {course.schedules
                                          .map(
                                            (schedule) => schedule.periodText,
                                          )
                                          .join('、') || '上课时间待定'}
                                      </span>
                                      {selected && (
                                        <span className="program-course-requirement">
                                          {getCourseRequirementTypeLabel(
                                            courseRequirementType(course),
                                          )}
                                          {isInnovationCourse(course)
                                            ? ' · 创新创业课'
                                            : ''}
                                        </span>
                                      )}
                                    </button>
                                    <div className="program-course-actions">
                                      {selected && (
                                        <div className="program-course-designation">
                                          <NativeSelect
                                            aria-label={`设置${course.name}的学位课属性`}
                                            className="w-full [&>select]:h-11"
                                            disabled={!storageReady}
                                            onChange={(event) =>
                                              setCourseDesignation(
                                                course,
                                                event.target
                                                  .value as CourseDesignation,
                                              )
                                            }
                                            value={designation}
                                          >
                                            <NativeSelectOption
                                              disabled={!degreeSelectable}
                                              value="unset"
                                            >
                                              未确定
                                            </NativeSelectOption>
                                            <NativeSelectOption
                                              disabled={!degreeSelectable}
                                              value="degree"
                                            >
                                              学位课
                                            </NativeSelectOption>
                                            <NativeSelectOption value="non-degree">
                                              非学位课
                                            </NativeSelectOption>
                                          </NativeSelect>
                                        </div>
                                      )}
                                      <Button
                                        disabled={!storageReady}
                                        aria-pressed={selected}
                                        aria-label={
                                          selected
                                            ? `移除${course.name}`
                                            : `选择${course.name}`
                                        }
                                        className="program-select"
                                        onClick={() => toggleCourse(course.id)}
                                        size="sm"
                                        variant={
                                          selected ? 'outline' : 'default'
                                        }
                                      >
                                        {selected ? <X /> : <Plus />}
                                        {selected ? '移除' : '加入课表'}
                                      </Button>
                                    </div>
                                    {selected &&
                                      degreeEligibility.status !==
                                        'eligible' && (
                                        <p className="program-course-eligibility">
                                          {degreeEligibility.reason}
                                        </p>
                                      )}
                                  </div>
                                );
                              })}
                              {!courses.length && (
                                <div className="program-course-empty">
                                  {kind === 'other'
                                    ? '暂无其他已选课程。公共课或其他课程加入课表后，会出现在这里。'
                                    : '本学期课表中没有匹配到该类课程。'}
                                </div>
                              )}
                            </div>
                            {kind !== 'other' && (
                              <p className="program-course-footnote">
                                培养方案共列{' '}
                                {
                                  (kind === 'core'
                                    ? activePlan.coreCourses
                                    : activePlan.professionalCourses
                                  ).length
                                }{' '}
                                门，未出现的课程请切换学期查看。
                              </p>
                            )}
                          </div>
                        ))}
                    </div>
                    <div className="guide-course-workspace-footer">
                      <Button
                        variant="outline"
                        onClick={() => setView('courses')}
                      >
                        <BookOpen />
                        浏览全部课程
                      </Button>
                    </div>
                  </section>

                  <Collapsible className="guide-detail-rules">
                    <CollapsibleTrigger className="guide-detail-rules-trigger">
                      统计口径与来源 <ChevronDown />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <p className="guide-detail-rules-text">
                        预计累计包含预选课程，毕业需同时满足分类学分与学位课门数要求，以学校审核为准。英语免修免考：
                        {englishExemptionStatus === 'approved'
                          ? '已获得'
                          : '未获得'}
                        。{englishQualificationDetail}
                      </p>
                      <div className="guide-source source-compare-note mt-5">
                        <Info />
                        <span>
                          培养要求与课程库依据{' '}
                          {activePlan.source || '已整理的培养方案材料'}；
                          本学期课程的学分、教师、时间和教室仍以当前课程数据为准。
                          课程属性规则按课程编号第14位解释：1/2为核心课、3为专业课、4-7为强制非学位课、B/X为公共课程；无法解析的编码显示为待核验。
                          {` ${getGraduateProgramScopeLabel(activePlan)}`}
                          课程类别、培养要求分类和学位属性分开保存；《工程伦理》按公共必修非学位课统计，不计入学位课程。
                          创新创业课程编码依据“2026创新创业课秋季课表.xlsx”标记为“创新创业课”模块，仍按公共选修课归属，学分只累计一次。
                          两类讲座可在「数据管理」登记，每次2学时，同学年同类别每满20学时可认定1分，暂无上限；学年结束前只显示进度。HIAS归公共选修、科学前沿归专业非学位，均不计秋春最低10分。
                          {activePlan.program === '物理电子学' &&
                            ' 两份文件中“主被动光谱探测技术”的学分分别为2与2.5，本页采用秋季课表的2.5学分并保留此提示。'}
                        </span>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </section>
              ) : view === 'exams' ? (
                <section className="py-6">
                  <div className="section-heading mb-5">
                    <p>ASSESSMENT LOAD</p>
                    <h2>考试压力视图</h2>
                    <div className="section-description">
                      按课程文件中的考核方式整理已选课程，帮助你识别闭卷、报告、实践等任务的结构分布。
                    </div>
                  </div>

                  <div className="exam-summary">
                    <div className="exam-summary-icon">
                      <BarChart3 />
                    </div>
                    <div>
                      <span>当前考核结构提示</span>
                      <strong>{examPressureMessage}</strong>
                    </div>
                    <div className="exam-summary-total">
                      <b>{selectedCourses.length}</b>
                      <span>门已选课程</span>
                    </div>
                  </div>

                  {selectedCourses.length ? (
                    <div className="exam-grid mt-5">
                      {examGroups.map((group) => {
                        const credits = group.courses.reduce(
                          (sum, course) => sum + course.credits,
                          0,
                        );
                        return (
                          <article
                            className="exam-card"
                            data-tone={group.tone}
                            key={group.id}
                          >
                            <div className="exam-card-head">
                              <div>
                                <span>{group.label}</span>
                                <strong>{group.courses.length} 门</strong>
                              </div>
                              <b>{formatCredits(credits)} 学分</b>
                            </div>
                            <p>{group.description}</p>
                            <div className="exam-course-list">
                              {group.courses.map((course) => (
                                <button
                                  key={course.id}
                                  onClick={() => setDetailCourse(course)}
                                  type="button"
                                >
                                  <span>{course.name}</span>
                                  <small>
                                    {course.examMode || '考试方式待定'}
                                  </small>
                                </button>
                              ))}
                              {!group.courses.length && (
                                <span className="exam-course-empty">
                                  暂无已选课程
                                </span>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="empty-state mt-5">
                      <BarChart3 />
                      <h3>还没有可分析的课程</h3>
                      <p>
                        先选择课程，再回来查看闭卷、开卷、报告和实践考核的分布。
                      </p>
                      <Button onClick={() => setView('courses')}>
                        去选择课程
                      </Button>
                    </div>
                  )}

                  <div className="source-compare-note mt-5">
                    <FileSpreadsheet />
                    <span>
                      考试方式来自 {activeDataset.label}{' '}
                      课程数据；这里仅分析考核类型，不包含考试日期、实际难度或课程作业量，不能替代正式考试安排。
                    </span>
                  </div>
                </section>
              ) : null}
            </TabsContent>
            {view === 'courses' && selectionPanel}
          </div>
        </Tabs>

        <section aria-labelledby="disclaimer-title" className="disclaimer-card">
          <div className="disclaimer-icon" aria-hidden="true">
            <ShieldCheck />
          </div>
          <div>
            <h2 id="disclaimer-title">免责声明</h2>
            <p>
              本工具仅面向国科大杭州高等研究院 2026
              级研一新生使用，是非官方选课辅助项目，不代表国科大杭州高等研究院或学校教务部门。其他年级、其他入学年份或培养阶段的同学不应直接据此安排课程。
            </p>
            <p>
              课程、学分、培养要求、考试方式、选课人数及时间地点等信息可能存在更新延迟、遗漏或整理误差，最终请以学校教务系统、培养方案原文件和正式通知为准。
            </p>
            <p>
              使用者应在正式选课前自行核验关键信息。本工具不会将个人已选课程上传到服务器，相关选择记录仅保存在当前设备的浏览器中。
            </p>
          </div>
        </section>

        <footer className="mb-4 mt-2 flex flex-col gap-2 border-t border-slate-200 py-5 text-xs leading-5 text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>HIAS-CSA · {activeDataset.label}预选课辅助工具</span>
          <span>HIAS-CSA · Course Selection Assistant</span>
        </footer>
      </div>

      <div className="mobile-selection-bar" aria-label="选课快捷操作">
        <button
          type="button"
          aria-pressed={view === 'courses' && workspaceMode === 'catalog'}
          onClick={showCatalog}
        >
          <BookOpen aria-hidden="true" />
          <span>选课程</span>
        </button>
        <button type="button" onClick={() => setMobilePlanOpen(true)}>
          <ClipboardList aria-hidden="true" />
          <span>方案 · {selectedCourses.length} 门</span>
        </button>
        <button
          type="button"
          aria-pressed={view === 'courses' && workspaceMode === 'timetable'}
          onClick={showTimetable}
        >
          <CalendarDays aria-hidden="true" />
          <span>我的课表</span>
        </button>
        <button
          type="button"
          aria-pressed={view === 'notice'}
          onClick={() => setView('notice')}
        >
          <Info aria-hidden="true" />
          <span>须知</span>
        </button>
        <button
          type="button"
          aria-pressed={view === 'data'}
          onClick={() => setView('data')}
        >
          <RefreshCw aria-hidden="true" />
          <span>数据</span>
        </button>
      </div>
      <Sheet open={mobilePlanOpen} onOpenChange={setMobilePlanOpen}>
        <SheetContent
          className="mobile-plan-sheet w-full sm:max-w-md overflow-y-auto"
          side="right"
        >
          <SheetHeader>
            <SheetTitle>我的预选方案</SheetTitle>
            <SheetDescription>
              当前学期课程、有效学分与培养检查
            </SheetDescription>
          </SheetHeader>
          <div className="course-app workspace-redesigned">
            {selectionPanel}
          </div>
        </SheetContent>
      </Sheet>
      {selectionMessage && (
        <div className="selection-toast" key={selectionMessage}>
          <output>{selectionMessage}</output>
          {undoSelection && undoSelection.termId === activeTermId && (
            <button type="button" onClick={undoLastSelection}>
              <Undo2 />
              撤销
            </button>
          )}
          <button
            type="button"
            aria-label="关闭操作提示"
            onClick={() => {
              setSelectionMessage('');
              setUndoSelection(null);
            }}
          >
            <X />
          </button>
        </div>
      )}
      <Dialog
        open={settingsOpen}
        onOpenChange={(open) => {
          setSettingsOpen(open);
          if (!open) {
            setProgramPlanPickerOpen(false);
            setProgramPlanPickerCollege(null);
          }
        }}
      >
        <DialogContent className="settings-dialog">
          <DialogHeader>
            <DialogTitle>
              {isInitialSetup ? '先确认你的培养设置' : '培养设置'}
            </DialogTitle>
            <DialogDescription>
              {isInitialSetup
                ? '请选择培养方向，并确认是否已获得英语免修免考资格。完成后即可开始选课。'
                : '请先选择所属学院，再选择对应的培养方向；培养方向决定课程归属和学分要求。'}
            </DialogDescription>
          </DialogHeader>
          <div className="settings-field">
            <span>培养方向</span>
            <div className="program-plan-picker">
              <button
                type="button"
                className="program-plan-picker-trigger"
                aria-label="选择培养方向"
                aria-expanded={programPlanPickerOpen}
                aria-controls="program-plan-picker-menu"
                onClick={() => {
                  setProgramPlanPickerCollege(null);
                  setProgramPlanPickerOpen((open) => !open);
                }}
              >
                <span className="program-plan-picker-trigger-content">
                  <strong>{activePlan.label}</strong>
                  <small>{activeProgramCollege}</small>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={programPlanPickerOpen ? 'is-open' : ''}
                />
              </button>
              {programPlanPickerOpen && (
                <div
                  id="program-plan-picker-menu"
                  className="program-plan-picker-menu"
                  aria-label="选择学院和培养方向"
                >
                  <p className="program-plan-picker-hint">
                    先选择所属学院，再选择该学院内的培养方向或专业
                  </p>
                  {programPlanGroups.map((group) => {
                    const expanded = group.label === programPlanPickerCollege;
                    return (
                      <div className="program-plan-picker-group" key={group.id}>
                        <button
                          type="button"
                          className="program-plan-picker-group-toggle"
                          aria-expanded={expanded}
                          aria-controls={`program-plan-group-${group.id}`}
                          onClick={() =>
                            setProgramPlanPickerCollege((current) =>
                              current === group.label ? null : group.label,
                            )
                          }
                        >
                          <span>{group.label}</span>
                          <span className="program-plan-picker-count">
                            {group.plans.length > 0
                              ? `${group.plans.length} 个培养方向`
                              : '暂无已导入培养方案'}
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className={expanded ? 'is-open' : ''}
                          />
                        </button>
                        {expanded && (
                          <div
                            id={`program-plan-group-${group.id}`}
                            className="program-plan-picker-group-options"
                          >
                            {expandedProgramGroup?.plans.length ? (
                              expandedProgramGroup.plans.map((plan) => (
                                <button
                                  type="button"
                                  className="program-plan-picker-option"
                                  aria-pressed={plan.id === activePlan.id}
                                  key={plan.id}
                                  onClick={() => {
                                    setProgramPlanId(plan.id);
                                    setProgramPlanPickerOpen(false);
                                    setProgramPlanPickerCollege(null);
                                  }}
                                >
                                  <span>{plan.label}</span>
                                  {plan.id === activePlan.id && (
                                    <CheckCircle2 aria-hidden="true" />
                                  )}
                                </button>
                              ))
                            ) : (
                              <p className="program-plan-picker-empty">
                                该学院暂未导入培养方案，后续补充正式方案后会显示在这里。
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          <fieldset className="settings-qualification">
            <legend id="settings-qualification-label">
              是否已获得英语免修免考资格？
            </legend>
            <RadioGroup
              aria-labelledby="settings-qualification-label"
              value={
                englishExemptionStatus === 'approved' ? 'approved' : 'normal'
              }
              onValueChange={(value) =>
                setEnglishStatus(value === 'approved' ? 'approved' : 'normal')
              }
            >
              <label
                className="settings-qualification-option"
                htmlFor="english-normal"
              >
                <RadioGroupItem id="english-normal" value="normal" />
                <span>
                  未获得<small>未申请、待审核或未通过审核</small>
                </span>
              </label>
              <label
                className="settings-qualification-option"
                htmlFor="english-approved"
              >
                <RadioGroupItem id="english-approved" value="approved" />
                <span>
                  已获得<small>学校已审核通过免修免考资格</small>
                </span>
              </label>
            </RadioGroup>
          </fieldset>
          <p className="settings-explanation">
            {englishQualificationDetail}
            {englishExemptionStatus === 'approved' &&
              ' 按培养要求计入 ' +
                formatCredits(englishQualificationCredits) +
                ' 学分。'}
          </p>
          <p className="settings-explanation">{heroDescription}</p>
          <DialogFooter>
            <Button onClick={completeSettings} disabled={!storageReady}>
              {isInitialSetup ? '完成设置，开始选课' : '完成'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <FeedbackDialog
        key={JSON.stringify(feedbackContext)}
        context={feedbackContext}
        onClose={() => setFeedbackContext(null)}
      />
      <AlertDialog
        open={lectureConfirmation !== null}
        onOpenChange={(open) => {
          if (!open) setLectureConfirmation(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {lectureConfirmation?.revoke
                ? '撤回认定登记'
                : '登记教务认定结果'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {lectureConfirmation?.revoke
                ? '撤回本工具中的认定登记，全部学时和原始记录仍保留，不会撤销学校的认定。'
                : `请确认${confirmingLecture?.year ?? ''}学年已结束，且${confirmingLecture?.kind === 'hias' ? 'HIAS讲堂' : '科学前沿讲座'}已由教务认定共${confirmingLecture?.estimatedCredits ?? 0}学分。本工具仅登记结果，不提供审批。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={!confirmingLecture?.year}
              onClick={() => {
                if (!confirmingLecture?.year) return;
                const status = lectureConfirmation?.revoke
                  ? 'attendance'
                  : 'recognized';
                setHistoricalRecords((current) =>
                  current.map((record) =>
                    confirmingLecture.ids.includes(record.id)
                      ? { ...record, lectureStatus: status }
                      : record,
                  ),
                );
                setLectureConfirmation(null);
              }}
            >
              确认{lectureConfirmation?.revoke ? '撤回' : '登记'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={exportReminderOpen}
        onOpenChange={setExportReminderOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>导出前请留意课程调整</AlertDialogTitle>
            <AlertDialogDescription>
              课程可能因选课人数及其他教学安排调整上课时间和教室。请及时查看任课教师、学院及教务系统的最新通知，并按实际通知的时间和地点上课。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {roomCorrection.changes.length > 0 && (
            <p className="text-sm text-amber-700">
              当前仍有旧教室信息，建议返回核对并应用页面上的教室更新后再导出。
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>返回核对</AlertDialogCancel>
            <AlertDialogAction onClick={downloadSelectedCsv}>
              继续导出
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空当前学期的选课？</AlertDialogTitle>
            <AlertDialogDescription>
              将移除「{activeDataset.label}」的 {selectedCourses.length}{' '}
              门预选课程及其学位属性。其他学期和历史已修记录会保留。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>保留课程</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={clearSelectedCourses}
            >
              清空 {selectedCourses.length} 门课程
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={sportsLimitOpen} onOpenChange={setSportsLimitOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>体育类课程每学期限选一门</AlertDialogTitle>
            <AlertDialogDescription>
              你已在本学期选择了一门体育类课程。体育类公共选修课每个学期只允许选修
              1 门，请先移除已选的体育课再选择其他体育课。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>知道了</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        onOpenChange={setRecommendationDialogOpen}
        open={recommendationDialogOpen}
      >
        <DialogContent className="recommendation-dialog max-w-2xl">
          <DialogHeader>
            <DialogTitle>优化当前方案</DialogTitle>
            <DialogDescription>
              {semesterCreditGap > 0
                ? `当前有效选课学分为 ${formatCredits(semesterEligibleCredits)}，秋季/春季最低要求为 10 学分，还差 ${formatCredits(semesterCreditGap)} 学分。`
                : '本学期有效学分要求已满足或不设统一下限；培养缺口可在后续学期继续完成，无需为了补齐毕业要求过度选课。'}
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={allowCrossMajorRecommendations}
              onChange={(event) =>
                setAllowCrossMajorRecommendations(event.target.checked)
              }
            />
            显示需核对学位属性的跨专业课程（不能替代本专业门数要求）
          </label>
          {recommendationPlans.length ? (
            <>
              <section
                className="recommendation-comparison"
                aria-label="补全方案指标比较"
              >
                <table>
                  <caption>
                    仅比较已有数据；考核类型不代表难度，排课未知仍需核对。
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">方案</th>
                      <th scope="col">新增</th>
                      <th scope="col">有效学分</th>
                      <th scope="col">核心累计</th>
                      <th scope="col">专业累计</th>
                      <th scope="col">已知冲突</th>
                      <th scope="col">闭卷 / 报告</th>
                      <th scope="col">最高周节数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recommendationPlans.map((plan) => (
                      <tr key={plan.id}>
                        <th scope="row">{plan.label}</th>
                        <td>{plan.addedCourses.length} 门</td>
                        <td>
                          {formatCredits(plan.gaps.semesterCredits)} /{' '}
                          {plan.gaps.semesterMinimumTarget ?? '按需求'}
                        </td>
                        <td>
                          {plan.gaps.coreCount} /{' '}
                          {plan.gaps.coreTarget ?? '待确认'}
                        </td>
                        <td>
                          {plan.gaps.professionalCount} /{' '}
                          {plan.gaps.professionalTarget ?? '待确认'}
                        </td>
                        <td>{plan.conflicts} 组</td>
                        <td>
                          {plan.metrics.closedExamCount} /{' '}
                          {plan.metrics.reportCourseCount} 门
                        </td>
                        <td>{plan.metrics.weeklyDensity} 节</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <div className="recommendation-dialog-list">
                {recommendationPlans.map((recommendation) => (
                  <article
                    className="recommendation-row"
                    key={recommendation.id}
                  >
                    <div>
                      <strong>{recommendation.label}</strong>
                      <span>
                        新增 {recommendation.addedCourses.length} 门 ·
                        本学期总学分{' '}
                        {formatCredits(recommendation.semesterTotalCredits)} ·
                        有效学分{' '}
                        {formatCredits(recommendation.gaps.semesterCredits)}
                        {recommendation.gaps.semesterMinimumTarget === null
                          ? '（夏季按需求）'
                          : ' / 10'}
                      </span>
                      <details className="recommendation-reasons">
                        <summary>查看课程理由、培养累计与待核对项</summary>
                        <small>
                          核心{' '}
                          {recommendation.gaps.coreTarget === null
                            ? '待确认'
                            : `${recommendation.gaps.coreCount}/${recommendation.gaps.coreTarget}`}{' '}
                          · 专业{' '}
                          {recommendation.gaps.professionalTarget === null
                            ? '待确认'
                            : `${recommendation.gaps.professionalCount}/${recommendation.gaps.professionalTarget}`}{' '}
                          · 专业学位{' '}
                          {formatCredits(
                            recommendation.gaps.professionalDegreeCredits,
                          )}{' '}
                          {recommendation.gaps.approvalRequiredDegreeCredits >
                            0 && (
                            <>
                              · 非本专业的专业类课程{' '}
                              {formatCredits(
                                recommendation.gaps
                                  .approvalRequiredDegreeCredits,
                              )}{' '}
                              学分{' '}
                            </>
                          )}
                          · 周末课程 {recommendation.metrics.weekendCourseCount}{' '}
                          门
                        </small>
                        <small>
                          培养累计：专业选修{' '}
                          {formatCredits(
                            recommendation.gaps.professionalNonDegreeCredits,
                          )}
                          {' · '}普通公选{' '}
                          {formatCredits(
                            recommendation.gaps.ordinaryPublicElectiveCredits,
                          )}
                          {' · '}创新创业{' '}
                          {formatCredits(recommendation.gaps.innovationCredits)}
                          {' · '}已知冲突 {recommendation.conflicts} 组
                        </small>
                        <small>
                          本学期负担：闭卷{' '}
                          {recommendation.metrics.closedExamCount} 门 ·
                          报告/论文 {recommendation.metrics.reportCourseCount}{' '}
                          门{' · '}最高每周{' '}
                          {recommendation.metrics.weeklyDensity}{' '}
                          节（仅按已知排课）
                        </small>
                        <small>
                          {recommendation.addedCourses.length
                            ? `新增：${recommendation.addedCourses.map((course) => course.name).join('、')}`
                            : '当前没有可安全补充的课程'}
                        </small>
                        {recommendation.candidates.map((item) => (
                          <div
                            className="mt-2 text-xs leading-5"
                            key={item.course.id}
                          >
                            <b>{item.course.name}</b> ·{' '}
                            {item.designation === 'degree'
                              ? '学位课'
                              : '非学位课'}
                            <p>{item.reasons.join('；')}</p>
                            {item.verificationReasons.map((reason) => (
                              <p className="text-amber-700" key={reason}>
                                {reason}
                              </p>
                            ))}
                          </div>
                        ))}
                        {recommendation.remainingIssues.map((issue) => (
                          <p
                            className="mt-2 text-xs leading-5 text-amber-700"
                            key={issue}
                          >
                            {issue}
                          </p>
                        ))}
                      </details>
                    </div>
                    <Button
                      className="h-9 shrink-0 rounded-lg"
                      disabled={!recommendation.addedCourses.length}
                      onClick={() => setPendingRecommendation(recommendation)}
                      size="sm"
                    >
                      应用方案
                    </Button>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="recommendation-empty">
              当前没有找到符合培养要求且不与现有课表冲突的补充课程。
            </div>
          )}

          <p className="mt-3 text-xs leading-5 text-slate-500">
            当前已选课程默认锁定；应用前会再次确认，不会静默移除或替换。跨专业核心课/专业课可纳入规划学分合计，但不能替代本专业门数要求。请查阅正式材料核对学位属性，所有课程安排均建议与自己的导师确认是否合理。
            {englishExemptionStatus === 'approved' &&
              ' 获准硕士英语免修按现有规则计入培养累计和秋季最低学分，春季不重复增加；不替代博士学位英语。'}
          </p>

          <DialogFooter>
            <Button
              onClick={() => setRecommendationDialogOpen(false)}
              variant="outline"
            >
              稍后查看
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingRecommendation !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRecommendation(null);
        }}
      >
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>确认应用选课方案</AlertDialogTitle>
            <AlertDialogDescription>
              保留当前 {selectedCourses.length} 门已选课程。移除 0 门，换班 0
              门。 新增课程及学位属性如下，请确认后再应用：
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="space-y-2 text-sm">
            {pendingRecommendation?.candidates.map((item) => (
              <li key={item.course.id}>
                <strong>{item.course.name}</strong> ·{' '}
                {item.designation === 'degree' ? '学位课' : '非学位课'}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingRecommendation(null)}>
              返回预览
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingRecommendation)
                  applyRecommendationPlan(pendingRecommendation);
              }}
            >
              确认新增课程
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={timetableOpen} onOpenChange={setTimetableOpen}>
        <DialogContent className="flex min-w-0 flex-col w-[min(94vw,1520px)] max-w-none sm:max-w-none max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>我的模拟课程表</DialogTitle>
            <DialogDescription>
              共 {selectedCourses.length} 门课程 · 方案合计{' '}
              {formatCredits(selectedCredits)} 学分
              {englishQualificationCredits > 0 &&
                `（含英语免修免考 ${formatCredits(englishQualificationCredits)} 学分）`}
            </DialogDescription>
          </DialogHeader>

          {timetableContent}
        </DialogContent>
      </Dialog>

      <Sheet
        onOpenChange={(open) => {
          if (!open) setDetailCourse(null);
        }}
        open={Boolean(detailCourse)}
      >
        <SheetContent className="w-full max-w-xl overflow-y-auto border-l-slate-200 bg-white p-0 sm:max-w-xl">
          {detailCourse && (
            <>
              <SheetHeader className="border-b border-slate-100 p-6 pr-14">
                <div className="mb-2 flex flex-wrap gap-2">
                  <Badge
                    className="bg-accent text-primary"
                    variant="secondary"
                  >
                    {detailCourse.category}
                  </Badge>
                  <Badge
                    className="bg-teal-50 text-teal-700"
                    variant="secondary"
                  >
                    {getCourseRequirementTypeLabel(
                      getCourseRequirementType(
                        detailCourse,
                        selectedIds.includes(detailCourse.id)
                          ? courseDesignation(detailCourse)
                          : getCourseDesignation(detailCourse, {}, activePlan),
                        activePlan,
                      ),
                    )}
                  </Badge>
                  {isInnovationCourse(detailCourse) && (
                    <Badge
                      className="bg-fuchsia-50 text-fuchsia-700"
                      variant="secondary"
                    >
                      创新创业课
                    </Badge>
                  )}
                  <Badge variant="outline">{detailCourse.level}</Badge>
                  <Badge className="source-badge" variant="secondary">
                    <FileSpreadsheet />{' '}
                    {detailCourse.scheduleStatus === 'planned'
                      ? '春季计划课程'
                      : `${activeDataset.label}课程数据`}
                  </Badge>
                </div>
                <SheetTitle className="text-2xl font-bold leading-tight">
                  {detailCourse.name}
                </SheetTitle>
                <SheetDescription>
                  {detailCourse.englishName || formatCourseCode(detailCourse)}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-6 p-6">
                <Button
                  variant="outline"
                  onClick={() => {
                    setFeedbackContext({
                      term: activeDataset.label,
                      courseName: detailCourse.name,
                      courseCode: formatCourseCode(detailCourse),
                    });
                    setDetailCourse(null);
                  }}
                >
                  反馈课程信息
                </Button>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ['开课院系', detailCourse.college],
                      ['课程编码', formatCourseCode(detailCourse)],
                      ['课程属性', detailCourse.category],
                      ['培养层次', detailCourse.level],
                      ['所属学科/专业', detailCourse.subject],
                      [
                        '课时/学分',
                        `${detailCourse.hours || '—'} 学时 / ${formatCredits(detailCourse.credits)} 学分`,
                      ],
                      [
                        '限选人数',
                        detailCourse.capacity !== null &&
                        detailCourse.capacity > 0
                          ? `${detailCourse.capacity} 人`
                          : detailCourse.scheduleStatus === 'planned'
                            ? '待春季正式课表公布'
                            : '—',
                      ],
                      [
                        '教室',
                        [
                          ...new Set(
                            (detailCourse.schedules ?? [])
                              .map((schedule) => schedule.room)
                              .filter(Boolean),
                          ),
                        ].join('、') ||
                          (isPlannedCourse(detailCourse)
                            ? '待春季正式课表公布'
                            : '—'),
                      ],
                      ['授课方式', detailCourse.teachingMode],
                      [
                        '考试方式',
                        detailCourse.examMode ||
                          (isPlannedCourse(detailCourse)
                            ? '待春季正式课表公布'
                            : '—'),
                      ],
                      ['首席教授', detailCourse.chiefProfessor],
                      ['主讲教师', detailCourse.teacher],
                      ['助教', detailCourse.assistant],
                    ] as [string, string | undefined][]
                  ).map(([label, value]) => (
                    <div className="detail-field" key={label}>
                      <span>{label}</span>
                      <strong>{value || '—'}</strong>
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="mb-3 flex items-center gap-2 font-bold">
                    <Clock3 className="size-4 text-primary" /> 上课安排
                  </h3>
                  <div className="space-y-2">
                    {detailCourse.schedules.length ? (
                      detailCourse.schedules.map((schedule, index) => (
                        <div
                          className="schedule-detail"
                          key={`${schedule.periodText}-${index}`}
                        >
                          <div>
                            <strong>{schedule.periodText}</strong>
                            <span>{schedule.weeksText}</span>
                          </div>
                          <div className="flex items-center gap-1 text-sm text-slate-500">
                            <MapPin className="size-4" /> {schedule.room}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs leading-5 text-slate-500">
                        上课时间与地点待定，请以选课系统公布的最新安排为准。
                      </p>
                    )}
                  </div>
                </div>
                {selectedIds.includes(detailCourse.id) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <label
                      className="text-sm font-semibold text-slate-700"
                      htmlFor="detail-course-designation"
                    >
                      学位课属性
                      <NativeSelect
                        aria-label={`设置${detailCourse.name}的学位课属性`}
                        className="mt-2 w-full [&>select]:h-10"
                        id="detail-course-designation"
                        onChange={(event) =>
                          setCourseDesignation(
                            detailCourse,
                            event.target.value as CourseDesignation,
                          )
                        }
                        value={courseDesignation(detailCourse)}
                      >
                        <NativeSelectOption
                          disabled={
                            getCourseRoleEligibility(detailCourse, activePlan)
                              .status === 'ineligible'
                          }
                          value="unset"
                        >
                          未确定
                        </NativeSelectOption>
                        <NativeSelectOption
                          disabled={
                            getCourseRoleEligibility(detailCourse, activePlan)
                              .status === 'ineligible'
                          }
                          value="degree"
                        >
                          学位课
                        </NativeSelectOption>
                        <NativeSelectOption value="non-degree">
                          非学位课
                        </NativeSelectOption>
                      </NativeSelect>
                    </label>
                    {getCourseRoleEligibility(detailCourse, activePlan)
                      .status !== 'eligible' && (
                      <p className="mt-2 text-xs leading-5 text-amber-700">
                        {
                          getCourseRoleEligibility(detailCourse, activePlan)
                            .reason
                        }
                      </p>
                    )}
                  </div>
                )}
                <Button
                  className="h-11 w-full rounded-xl"
                  onClick={() => toggleCourse(detailCourse.id)}
                  variant={
                    selectedIds.includes(detailCourse.id)
                      ? 'outline'
                      : 'default'
                  }
                >
                  <Star
                    className={
                      selectedIds.includes(detailCourse.id)
                        ? 'fill-current'
                        : ''
                    }
                  />
                  {selectedIds.includes(detailCourse.id)
                    ? '从已选中移除'
                    : '加入我的课表'}
                </Button>
                <div className="flex gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  开课校区：国科大杭州高等研究院。
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
