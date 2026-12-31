'use client';
import {coverage,gaps,targets,targetKeys,unit,windowRank,type WindowRow} from './course-window'
import {WindowResults} from './window-results'
import {
  withStorageLock,
  writeBatch,
  recoverWrite,
  hasPendingWrite,
  type Write,
} from './local-write';

import {
  isAttendanceRecord,
  lectureAcademicYear,
  lectureGroups,
  validHistoryExtensions,
} from './lecture-records';
import { doctoralProfessionalLevel } from './credit-model';
import {
  Menu,
  Moon,
  Sun,
  CircleHelp,
  LibraryBig,
  Database,
  BookOpenText,
} from 'lucide-react';
import { PlanStudio } from './plan-studio';
import {
  weekChange,
  PLAN_STORAGE_KEY,
  firstShelf,
  parseChoices,
  validBook,
  type PlanBook,
  type Draft,
} from './plan-book';
import { FamilyCard, SectionGroups } from './section-picker';
import {
  courseSearch,
  sectionFamilies,
  sectionKey,
  sectionNumber,
  courseTitle,
} from './section-groups';
import { Finder,Loading,Requirements,type Destination } from './journey'
import { Daily } from './daily';
import {
  campusTime,
  teachingWeek,
  dayIndex,
  DAILY_KEY,
  emptyDaily,
  validDaily,
  type DailyData,
} from './daily-model';
import { LakePlanner } from './lake-planner';
import { WeekBoard } from './week-board';
import { LakeMark, WeekMap } from './campus';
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
  ArrowDownUp,
  Columns2,
  LayoutGrid,
  List,
  ChevronRight,
  UserRound,
  MessageSquareText,
  ListChecks,
  ArrowLeftRight,
  Check,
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
  Presentation,
  Repeat2,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Minus,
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
  isCatalogEntry,
  createCatalogNavigation,
  catalogNavigationReducer,
  matchesPlanScope,
  previewWeek,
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

export type Course = {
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
const BACKUP_VERSION = 5;
const restoreKeys = [
  DAILY_KEY,
  PLAN_STORAGE_KEY,
  SELECTED_BY_TERM_STORAGE_KEY,
  DESIGNATIONS_BY_TERM_STORAGE_KEY,
  COURSE_DATASETS_STORAGE_KEY,
  ACTIVE_TERM_STORAGE_KEY,
  PROGRAM_PLANS_STORAGE_KEY,
  ACTIVE_PROGRAM_STORAGE_KEY,
  HISTORICAL_RECORDS_STORAGE_KEY,
  ENGLISH_EXEMPTION_STORAGE_KEY,
];
function readRestoreValues() {
  return new Map(restoreKeys.map((key) => [key, localStorage.getItem(key)]));
}
function planWrites(
  book: PlanBook,
  selections: BackupPayload['selectedByTerm'],
  marks: BackupPayload['designationsByTerm'],
): Write[] {
  return [
    [PLAN_STORAGE_KEY, JSON.stringify({ book, selections, marks })],
    [SELECTED_BY_TERM_STORAGE_KEY, JSON.stringify(selections)],
    [DESIGNATIONS_BY_TERM_STORAGE_KEY, JSON.stringify(marks)],
  ];
}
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

function validHistoryRecord(record: HistoricalRecord) {
  return (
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
    ['degree', 'non-degree', 'unknown'].includes(record.designation) &&
    ['regular', 'innovation', 'hias', 'unknown'].includes(record.module) &&
    (record.hours === undefined ||
      (typeof record.hours === 'number' &&
        Number.isFinite(record.hours) &&
        record.hours >= 0)) &&
    (record.attendanceCount === undefined ||
      (typeof record.attendanceCount === 'number' &&
        Number.isFinite(record.attendanceCount) &&
        record.attendanceCount >= 0)) &&
    (record.courseCount === null || typeof record.courseCount === 'number') &&
    (record.subject === undefined || typeof record.subject === 'string') &&
    (record.source === undefined || typeof record.source === 'string')
  );
}

type BackupPayload = {
  daily?: DailyData;
  planBook?: PlanBook;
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
  const start = new Date(termStart);
  if (Number.isNaN(start.getTime())) return 1;
  const diffDays = Math.floor(
    (Date.parse(campusTime(now).today) - start.getTime()) / 86400000,
  );
  return Math.min(20, Math.max(1, Math.floor(diffDays / 7) + 1));
}

function currentPeriodState(time: string) {
  const minutes = minutesOfTime(time);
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
    title: '2026 秋季选课时间与变更规则',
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

function hasKnownMeetings(course: Course) {
  return (
    !isPlannedCourse(course) &&
    course.schedules.length > 0 &&
    course.schedules.every(
      (s) =>
        s.dayIndex >= 0 &&
        s.dayIndex < 7 &&
        s.start > 0 &&
        s.start <= s.end &&
        s.end <= 13 &&
        s.weeks.length > 0,
    )
  );
}

// Replacing a section removes that course family from the collision check.
function pendingPeers(course: Course, selected: Course[]) {
  return selected.filter(
    (c) =>
      courseFamilyKey(c) !== courseFamilyKey(course) && !hasKnownMeetings(c),
  );
}
function availability(course: Course, selected: Course[]) {
  if (!hasKnownMeetings(course)) return '排课待定，暂不能判断冲突';
  const n = pendingPeers(course, selected).length;
  return n ? '无已知冲突，仍有 ' + n + ' 门排课待定' : '与当前已知课表无冲突';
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

// One course or section owns every meeting. Filtering and conflict checks
// can mark a meeting, but must never exclude its other scheduled times.
function CourseTimes({
  course,
  peers = [],
}: {
  course: Course;
  peers?: Course[];
}) {
  if (!course.schedules.length)
    return (
      <span className="time-pending">
        <Clock3 aria-hidden="true" />
        排课待定
      </span>
    );
  return (
    <ul className="course-times" aria-label={course.name + '的全部上课时间'}>
      {course.schedules.map((s, index) => {
        const conflict = peers.some((peer) =>
          peer.schedules.some((other) => schedulesConflict(s, other)),
        );
        return (
          <li
            className={'course-meeting' + (conflict ? ' overlaps' : '')}
            key={index}
          >
            <span className="meeting-when">
              {s.dayIndex < 0 || !s.start
                ? s.periodText || '时间待定'
                : s.day +
                  ' ' +
                  s.start +
                  (s.start === s.end ? '' : '–' + s.end) +
                  ' 节'}
              {conflict && <em>冲突</em>}
            </span>
            <span className="meeting-room">
              <MapPin aria-hidden="true" />
              {s.room || '地点待定'}
            </span>
            <span className="meeting-weeks">
              {s.weeksText || formatWeekRanges(s.weeks)}
            </span>
          </li>
        );
      })}
    </ul>
  );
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

function CourseComparison({
  courses,
  selected,
  plan,
}: {
  courses: Course[];
  selected: Course[];
  plan: ProgramPlan;
}) {
  const labels = {
    eligible: '可认定',
    approval_required: '需审批',
    verification: '需核对',
    ineligible: '不可认定',
  };
  const rows: [string, (course: Course) => React.ReactNode][] = [
    ['学分', (course) => formatCredits(course.credits)],
    ['上课时段', (course) => <ScheduleLines schedules={course.schedules} />],
    ['教师', (course) => course.teacher || '待公布'],
    ['类别', (course) => course.category || '待核对'],
    [
      '学位资格',
      (course) =>
        isCourseApplicable(course, plan)
          ? labels[getCourseRoleEligibility(course, plan).status]
          : '不适用于当前培养方案',
    ],
    [
      '与其他已选课冲突',
      (course) => {
        const hits = selected.filter(
          (other) =>
            courseFamilyKey(other) !== courseFamilyKey(course) &&
            coursesConflict(course, other),
        );
        const pending = pendingPeers(course, selected).length;
        return hits.length ? (
          <>
            {hits.map((c) => (
              <p key={c.id}>
                {c.name} ·{' '}
                {[
                  ...new Set(
                    getConflictSlots(c, course).map(formatConflictSlot),
                  ),
                ].join('、')}
              </p>
            ))}
            {pending > 0 && <p>另有 {pending} 门排课待定</p>}
          </>
        ) : (
          availability(course, selected)
        );
      },
    ],
    [
      '候选课互冲',
      (course) =>
        courses
          .filter((other) => other.id !== course.id)
          .map((other) => {
            const slots = getConflictSlots(course, other);
            const pending = [course, other].some(
              (item) => !hasKnownMeetings(item),
            );
            const detail =
              courseFamilyKey(course) === courseFamilyKey(other)
                ? '同课限选一个班'
                : slots.length
                  ? [...new Set(slots.map(formatConflictSlot))].join('；')
                  : pending
                    ? '排课待定'
                    : '无冲突';
            return (
              <p
                className={slots.length ? 'comparison-clash' : ''}
                key={other.id}
              >
                {courseFamilyKey(course) === courseFamilyKey(other)
                  ? detail
                  : other.name + ' · ' + detail}
              </p>
            );
          }),
    ],
  ];
  return (
    <section className="course-comparison-scroll" aria-label="课程对比表">
      <table data-size={courses.length}>
        <caption className="sr-only">候选课程逐项对比</caption>
        <thead>
          <tr>
            <th scope="col">项目</th>
            {courses.map((course) => (
              <th key={course.id} scope="col">
                {course.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, cell]) => (
            <tr key={label} data-diff={new Set(courses.map(c=>JSON.stringify(label==='上课时段'?c.schedules:label==='学分'?c.credits:label==='教师'?c.teacher:label==='类别'?c.category:label==='学位资格'?getCourseRoleEligibility(c,plan).status:null))).size>1}>
              <th scope="row">{label}</th>
              {courses.map((course) => (
                <td key={course.id}>{cell(course)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function CourseExplorer({
  initialCourses: defaultCourses,
}: {
  initialCourses: Course[];
}) {
  const [customDatasets, setCustomDatasets] = useState<CourseDataset[]>([]);
  const [activeTermId, setActiveTermId] = useState(DEFAULT_TERM_ID);
  const [remoteRevision, setRemoteRevision] = useState(0);
  const [planBook, setPlanBook] = useState<PlanBook>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const rolledBackPlan = useRef<ReturnType<typeof parseChoices>>(null);
  const [restoreError, setRestoreError] = useState('');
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
    exam = '',
    credits = '',
    sort = 'plan',
    slot, target, fullOnly, eligibleOnly,
    degreeGap,
    onlyNoConflict,
    additionsOnly = false,
    scope: planScope,
    multiOnly = false,
    visibleCount,
  } = catalogNavigation.current;
  const patchCatalog = (patch: Partial<CatalogBrowse>) =>
    dispatchCatalog({ type: 'patch', patch });
  function alignResults() {
    requestAnimationFrame(() => {
      const anchor = document.getElementById('results-start');
      if (anchor && anchor.getBoundingClientRect().top < 0)
        anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeTone, setThemeTone] = useState<'ink' | 'blue'>('ink');
  const [darkMode, setDarkMode] = useState(false);
  const [followSystem, setFollowSystem] = useState(true);
  const [sheetTrial, setSheetTrial] = useState(false);
  useEffect(() => {
    if (!sheetTrial) return;
    const narrow = window.matchMedia('(max-width:1024px)');
    const dismiss = () => {
      if (!narrow.matches) setSheetTrial(false);
    };
    narrow.addEventListener('change', dismiss);
    return () => narrow.removeEventListener('change', dismiss);
  }, [sheetTrial]);
  const [draftMode, setDraftMode] = useState<'manage' | 'compare' | null>(null);
  useEffect(() => {
    if (!followSystem) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setDarkMode(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [followSystem]);
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => {
    let tone: 'ink' | 'blue' = 'ink';
    let dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    let system = true;
    try {
      const storedTone = window.localStorage.getItem('hias-theme-v1');
      if (storedTone === 'blue' || storedTone === 'ink') tone = storedTone;
      const storedDark = window.localStorage.getItem('hias-dark-v1');
      system = storedDark !== 'dark' && storedDark !== 'light';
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
      setFollowSystem(system);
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
      if (!new URLSearchParams(window.location.search).get('theme')) {
        window.localStorage.setItem('hias-theme-v1', themeTone);
      }
      window.localStorage.setItem(
        'hias-dark-v1',
        followSystem ? 'system' : darkMode ? 'dark' : 'light',
      );
    } catch {
      // 写入失败不影响本次会话
    }
  }, [themeTone, darkMode, themeReady, followSystem]);
  const headerTheme = darkMode ? 'J' : 'H';
  const [setupDismissed, dismissSetup] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState<
    'loading' | 'saved' | 'synced' | 'error'
  >('loading');
  const [reading,setReading]=useState('')
  const readLock=useRef(false)
  async function readImport(file:File){
    if(readLock.current)throw new Error('已有文件正在读取，请稍后重试。')
    readLock.current=true
    setReading('正在读取 '+file.name)
    try{return await file.text()}finally{readLock.current=false;setReading('')}
  }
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
  const [daily, setDaily] = useState<DailyData>(emptyDaily);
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
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      setNowTick(new Date());
      timer = window.setTimeout(refresh, 60000 - (Date.now() % 60000) + 20);
    };
    timer = window.setTimeout(refresh, 60000 - (Date.now() % 60000) + 20);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const { today: campusDate, time: nowClockText } = campusTime(nowTick);
  const anchor =
    daily.calendars.find((c) => c.term === activeTermId)?.start ??
    (activeTermId === DEFAULT_TERM_ID ? termStartDate : '');
  const currentWeek = weekOfDate(anchor, nowTick);
  const todayIndex = dayIndex(campusDate);
  const periodState = currentPeriodState(nowClockText);
  const inTerm = teachingWeek(campusDate, anchor) > 0;
  useEffect(() => {
    if (!anchor) return;
    const t = window.setTimeout(
      () => setWeek(weekOfDate(anchor, new Date())),
      0,
    );
    return () => window.clearTimeout(t);
  }, [anchor, activeTermId]);
  const isCurrentWeek = inTerm && week === currentWeek;
  const [freeFirst, setFreeFirst] = useState(false);
  const [peekId, setPeekId] = useState('');
  function setQuery(query: string) {
    setHideBusy(false);
    setFreeFirst(false);
    setSelectionMessage('');
    setPeekId('');
    patchCatalog({ query });
    alignResults();
  }
  const [trialId, setTrialId] = useState('');
  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [historicalRecords, setHistoricalRecords] = useState<
    HistoricalRecord[]
  >([]);
  const [englishExemptionStatus, setEnglishExemptionStatus] =
    useState<ExemptionStatus>('normal');
  const [selectionMessage, setSelectionMessage] = useState('');
  const [undoBusy, setUndoBusy] = useState(false);
  // 选课操作提示（加入/移除/替换/清空等）5 秒后自动消失
  useEffect(() => {
    if (!selectionMessage || undoBusy) return;
    const timer = window.setTimeout(() => setSelectionMessage(''), 5000);
    return () => window.clearTimeout(timer);
  }, [selectionMessage, undoBusy]);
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
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [sportsLimitOpen, setSportsLimitOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);

  function openConflicts() {
    setMobilePlanOpen(false);
    setConflictsOpen(true);
    window.requestAnimationFrame(() => {
      const trigger = document.getElementById('conflict-trigger');
      trigger?.scrollIntoView({ block: 'start' });
      trigger?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (view !== 'courses' || workspaceMode !== 'catalog' || onlySelected)
      return;
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key !== '/' ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented ||
        document.querySelector('[role=dialog],[role=alertdialog]')
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return;
      e.preventDefault();
      const field = document.querySelector<HTMLInputElement>('#course-search');
      field?.focus();
      field?.select();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [view, workspaceMode, onlySelected]);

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
  const importFeedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view !== 'data' || reading || !(dataError || dataManagementError)) return;
    const frame = requestAnimationFrame(() => {
      importFeedback.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, reading, dataError, dataManagementError]);
  const [lectureConfirmation, setLectureConfirmation] = useState<{
    key: string;
    revoke: boolean;
  } | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    payload: BackupPayload;
    baseline: Map<string, string | null>;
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
  const storageReadFailed = useRef(false);
  // A storage event may still be queued when a second tab submits a form.
  const observed = useRef(new Map<string, string | null>());
  const damaged = useRef(new Set<string>());
  const [protectedData, setProtectedData] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingRecovery, setPendingRecovery] = useState(false);
  const generation = useRef(0);
  const persistStorage = useCallback(
    async (entries: Write[], basedOnPlan?: string) => {
      const epoch = generation.current;
      const expected = new Map(observed.current);
      try {
        return await withStorageLock(() => {
          if (storageReadFailed.current || epoch !== generation.current)
            return false;
          if (
            basedOnPlan !== undefined &&
            localStorage.getItem(PLAN_STORAGE_KEY) !== basedOnPlan
          )
            return false;
          for (const [key, value] of entries) {
            const raw = localStorage.getItem(key);
            if (
              damaged.current.has(key) ||
              (expected.has(key) &&
                raw !== value &&
                (raw !== observed.current.get(key) ||
                  (basedOnPlan === undefined && raw !== expected.get(key))))
            ) {
              queueMicrotask(() => setStorageStatus('error'));
              queueMicrotask(() => setProtectedData(true));
              return false;
            }
          }
          const result = writeBatch(entries);
          if (result === 'pending') {
            storageReadFailed.current = true;
            queueMicrotask(() => setPendingRecovery(true));
          }
          if (result !== 'saved') {
            queueMicrotask(() => setStorageStatus('error'));
            return false;
          }
          for (const [key, value] of entries)
            if (observed.current.has(key)) observed.current.set(key, value);
          queueMicrotask(() => setStorageStatus('saved'));
          return true;
        });
      } catch {
        queueMicrotask(() => setStorageStatus('error'));
        return false;
      }
    },
    [],
  );

  const [catalog, setCatalog] = useState(false);
  const [dailyError, setDailyError] = useState(false);
  const saveDaily = useCallback(
    async (next: DailyData) => {
      const ok =
        validDaily(next) &&
        (await persistStorage([[DAILY_KEY, JSON.stringify(next)]]));
      setDailyError(!ok);
      if (ok) setDaily(next);
      return ok;
    },
    [persistStorage],
  );
  useEffect(() => {
    function route(event: Event) {
      setCatalog(isCatalogEntry());
      if (event.type === 'hashchange' && location.hash !== '#workspace-content')
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    window.addEventListener('popstate', route);
    return () => {
      window.removeEventListener('hashchange', route);
      window.removeEventListener('popstate', route);
    };
  }, []);
  function navigate(toCatalog: boolean) {
    if (!toCatalog) {
      setMenuOpen(false);
      setSelectionMessage('');
      setPeekId('');
    }
    window.location.assign(toCatalog ? "#courses" : "#today");
  }
  const activeDataset =
    customDatasets.find((dataset) => dataset.id === activeTermId) ??
    createTermTemplateDataset(activeTermId, defaultCourses) ??
    createTermTemplateDataset(DEFAULT_TERM_ID, defaultCourses)!;
  const [comparison, setComparison] = useState({
    term: activeTermId,
    mode: false,
    open: false,
    ids: [] as string[],
  });
  if (comparison.term !== activeTermId) {
    setComparison({ term: activeTermId, mode: false, open: false, ids: [] });
  }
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
  const spring = activeDataset.id === '2027-spring';
  const scheduled = activeDataset.courses.filter(hasKnownMeetings).length;
  const undated = activeDataset.courses.length - scheduled;
  const heroDescription = isDefaultTerm
    ? '课程数据依据已整理的 2026 年秋季课表与培养方案材料，仅供参考，用于帮助大家模拟选课、查看冲突与规划学分；最终课程安排请以学校正式通知和选课系统为准。'
    : spring && undated
      ? (scheduled
          ? '春季已排课 ' + scheduled + ' 条，待排课 ' + undated + ' 条。'
          : '春季 ' + undated + ' 条计划课程均待排课。') +
        '计划课仅供学分规划，时间、班次和实际开设以研究生教务通知为准。'
      : activeDataset.courses.length
        ? `当前使用“${activeDataset.label}”课程数据，仅供参考，用于模拟选课、查看冲突与规划学分；适用年级、培养要求和最终课程安排请以对应学校通知及选课系统为准。`
        : `当前为“${activeDataset.label}”学期模板，尚未载入课程数据；可在“数据管理”中导入本学期课表。培养要求、选课规则和最终课程安排请以对应学校通知及选课系统为准。`;
  const initialCourses = useMemo(
    () => activeDataset.courses.map(normalizeCourseForApp),
    [activeDataset.courses],
  );
  const candidates = comparison.ids.flatMap(
    (id) => initialCourses.find((course) => course.id === id) ?? [],
  );
  function toggleCandidate(id: string) {
    setComparison((current) => {
      const valid = current.ids.filter((key) =>
        initialCourses.some((course) => course.id === key),
      );
      const ids = valid.includes(id)
        ? valid.filter((key) => key !== id)
        : [...valid, id].slice(0, 3);
      return { ...current, ids };
    });
  }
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
  const shelf = Object.hasOwn(planBook, activeTermId)
    ? planBook[activeTermId]
    : firstShelf;
  const activeDraft: Draft = {
    id: shelf.id,
    name: shelf.name,
    ids: selectedIds,
    marks: activeDesignations,
  };
  const drafts = [activeDraft, ...shelf.others];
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
    let cancelled = false;
    const restoration = window.setTimeout(() => {
      void withStorageLock(() => {
        if (cancelled) return;
        try {
          recoverWrite([...restoreKeys, INITIAL_SETTINGS_STORAGE_KEY]);
        } catch (error) {
          // Denied storage remains usable in memory; a pending write must be recovered first.
          try {
            if (hasPendingWrite()) setPendingRecovery(true);
          } catch {
            /* storage unavailable */
          }
          throw error;
        }
        observed.current = readRestoreValues();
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
        observed.current.set(COURSE_DATASETS_STORAGE_KEY, storedDatasets);
        if (storedDatasets !== null) {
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
            } else damaged.current.add(COURSE_DATASETS_STORAGE_KEY);
          } catch {
            damaged.current.add(COURSE_DATASETS_STORAGE_KEY);
          }
        }

        let parsedSelections: Record<string, string[]> = {};
        if (storedSelections !== null) {
          try {
            const parsed = JSON.parse(storedSelections);
            if (
              parsed &&
              typeof parsed === 'object' &&
              !Array.isArray(parsed)
            ) {
              parsedSelections = Object.fromEntries(
                Object.entries(parsed).filter(
                  ([, ids]) =>
                    Array.isArray(ids) &&
                    ids.every((id) => typeof id === 'string'),
                ),
              ) as Record<string, string[]>;
            }
          } catch {
            damaged.current.add(SELECTED_BY_TERM_STORAGE_KEY);
          }
        }

        let parsedDesignations: Record<
          string,
          Record<string, CourseDesignation>
        > = {};
        if (storedDesignations !== null) {
          try {
            const parsed = JSON.parse(storedDesignations);
            if (
              parsed &&
              typeof parsed === 'object' &&
              !Array.isArray(parsed)
            ) {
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
            damaged.current.add(DESIGNATIONS_BY_TERM_STORAGE_KEY);
          }
        }

        // Legacy mirrors may be individually malformed even with a valid shelf.
        if (
          storedSelections !== null &&
          !damaged.current.has(SELECTED_BY_TERM_STORAGE_KEY) &&
          JSON.stringify(JSON.parse(storedSelections)) !==
            JSON.stringify(parsedSelections)
        )
          damaged.current.add(SELECTED_BY_TERM_STORAGE_KEY);
        if (
          storedDesignations !== null &&
          !damaged.current.has(DESIGNATIONS_BY_TERM_STORAGE_KEY) &&
          JSON.stringify(JSON.parse(storedDesignations)) !==
            JSON.stringify(parsedDesignations)
        )
          damaged.current.add(DESIGNATIONS_BY_TERM_STORAGE_KEY);
        let parsedProgramPlans: ProgramPlan[] = [];
        observed.current.set(PROGRAM_PLANS_STORAGE_KEY, storedProgramPlans);
        if (storedProgramPlans !== null) {
          try {
            const parsed = JSON.parse(storedProgramPlans);
            if (
              Array.isArray(parsed) &&
              parsed.every(isProgramPlan) &&
              new Set(parsed.map((plan) => plan.id)).size === parsed.length
            ) {
              parsedProgramPlans = parsed;
            } else damaged.current.add(PROGRAM_PLANS_STORAGE_KEY);
          } catch {
            damaged.current.add(PROGRAM_PLANS_STORAGE_KEY);
          }
        }

        let parsedHistoricalRecords: HistoricalRecord[] = [];
        observed.current.set(
          HISTORICAL_RECORDS_STORAGE_KEY,
          storedHistoricalRecords,
        );
        if (storedHistoricalRecords !== null) {
          try {
            const parsed = JSON.parse(storedHistoricalRecords);
            if (Array.isArray(parsed) && parsed.every(validHistoryRecord)) {
              parsedHistoricalRecords = parsed;
            } else damaged.current.add(HISTORICAL_RECORDS_STORAGE_KEY);
          } catch {
            damaged.current.add(HISTORICAL_RECORDS_STORAGE_KEY);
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
            // Preserve unreadable legacy data for manual recovery.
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
        if (nextActiveTerm && nextActiveTerm !== DEFAULT_TERM_ID) setWeek(1);
        const rawBook = localStorage.getItem(PLAN_STORAGE_KEY);
        observed.current.set(PLAN_STORAGE_KEY, rawBook);
        const saved = parseChoices(rawBook);
        if (rawBook !== null && !saved) damaged.current.add(PLAN_STORAGE_KEY);
        setPlanBook(saved?.book ?? {});
        setSelectedByTerm(saved?.selections ?? parsedSelections);
        setDesignationsByTerm(saved?.marks ?? parsedDesignations);
        setHistoricalRecords(parsedHistoricalRecords);
        setEnglishExemptionStatus(parsedExemption);
        setCatalog(isCatalogEntry());
        try {
          const raw = window.localStorage.getItem(DAILY_KEY);
          observed.current.set(DAILY_KEY, raw);
          if (raw !== null) {
            const parsed: unknown = JSON.parse(raw);
            if (validDaily(parsed)) setDaily(parsed);
            else damaged.current.add(DAILY_KEY);
          }
        } catch {
          damaged.current.add(DAILY_KEY);
        }
        setProtectedData(damaged.current.size > 0);
        setStorageReady(true);
        setStorageStatus('saved');
        const needsInitialSetup =
          window.localStorage.getItem(INITIAL_SETTINGS_STORAGE_KEY) !== '1';
        setIsInitialSetup(needsInitialSetup);
      }).catch(() => {
        if (cancelled) return;
        storageReadFailed.current = true;
        setDailyError(true);
        setStorageStatus('error');
        setCatalog(isCatalogEntry());
        setStorageReady(true);
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(restoration);
    };
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    void persistStorage([
      [COURSE_DATASETS_STORAGE_KEY, JSON.stringify(customDatasets)],
      [ACTIVE_TERM_STORAGE_KEY, activeTermId],
    ]);
  }, [activeTermId, customDatasets, persistStorage, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    // Repainting the last committed plan must not retry the failed write
    // or clear the failure notice.
    const reverted = rolledBackPlan.current;
    rolledBackPlan.current = null;
    if (
      reverted &&
      reverted.book === planBook &&
      reverted.selections === selectedByTerm &&
      reverted.marks === designationsByTerm
    )
      return;
    let active = true;
    void persistStorage(
      planWrites(planBook, selectedByTerm, designationsByTerm),
    ).then((saved) => {
      if (!active) return;
      setSaveFailed(!saved);
      if (!saved) {
        setSelectionMessage('');
        setUndoSelection(null);
        if (storageReadFailed.current) return;
        const previous = parseChoices(
          observed.current.get(PLAN_STORAGE_KEY) ?? null,
        );
        if (previous) {
          rolledBackPlan.current = previous;
          setPlanBook(previous.book);
          setSelectedByTerm(previous.selections);
          setDesignationsByTerm(previous.marks);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [
    persistStorage,
    planBook,
    selectedByTerm,
    designationsByTerm,
    storageReady,
  ]);

  useEffect(() => {
    if (!storageReady) return;
    void persistStorage([
      [PROGRAM_PLANS_STORAGE_KEY, JSON.stringify(customProgramPlans)],
    ]);
  }, [customProgramPlans, persistStorage, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    void persistStorage([
      [HISTORICAL_RECORDS_STORAGE_KEY, JSON.stringify(historicalRecords)],
      [ENGLISH_EXEMPTION_STORAGE_KEY, englishExemptionStatus],
    ]);
  }, [englishExemptionStatus, historicalRecords, persistStorage, storageReady]);

  // 其他标签页写入后同步当前页面，避免旧页面把新选择覆盖掉。
  useEffect(() => {
    if (!storageReady) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      try {
        if (!event.key) {
          setRestorePreview(null);
          setProtectedData(true);
          // An external site reset invalidates every in-memory snapshot.
          // Don't repopulate the cleared origin through persistence effects.
          storageReadFailed.current = true;
          setDaily(emptyDaily);
          setPlanBook({});
          setSelectedByTerm({});
          setDesignationsByTerm({});
          setCustomDatasets([]);
          setCustomProgramPlans([]);
          setHistoricalRecords([]);
          setEnglishExemptionStatus('normal');
          setActiveTermId(DEFAULT_TERM_ID);
          setDraftMode(null);
          setTrialId('');
          setSheetTrial(false);
          setUndoSelection(null);
          setClearDialogOpen(false);
          return;
        }
        if (
          hasPendingWrite() ||
          localStorage.getItem(event.key) !== event.newValue
        )
          return;
        if (
          observed.current.has(event.key) &&
          observed.current.get(event.key) === event.newValue
        )
          return;
        if (
          event.key === SELECTED_BY_TERM_STORAGE_KEY ||
          event.key === DESIGNATIONS_BY_TERM_STORAGE_KEY
        ) {
          observed.current.set(event.key, event.newValue);
          setRestorePreview(null);
          return;
        }
        if (
          [
            DAILY_KEY,
            PLAN_STORAGE_KEY,
            ACTIVE_TERM_STORAGE_KEY,
            PROGRAM_PLANS_STORAGE_KEY,
            ACTIVE_PROGRAM_STORAGE_KEY,
            HISTORICAL_RECORDS_STORAGE_KEY,
            ENGLISH_EXEMPTION_STORAGE_KEY,
            COURSE_DATASETS_STORAGE_KEY,
          ].includes(event.key)
        )
          setRestorePreview(null);
        if (event.key === DAILY_KEY) {
          const parsed: unknown =
            event.newValue === null ? emptyDaily : JSON.parse(event.newValue);
          if (validDaily(parsed)) {
            observed.current.set(DAILY_KEY, event.newValue);
            damaged.current.delete(DAILY_KEY);
            setDaily(parsed);
            setDailyError(false);
          } else setProtectedData(true);
          return;
        }
        if (event.key === ACTIVE_TERM_STORAGE_KEY && event.newValue) {
          const valid =
            TERM_TEMPLATE_IDS.has(event.newValue) ||
            customDatasets.some((dataset) => dataset.id === event.newValue);
          if (valid) {
            observed.current.set(event.key, event.newValue);
            setSheetTrial(false);
            setDraftMode(null);
            setActiveTermId(event.newValue);
            setPeekId('');
            setWeek(
              event.newValue === DEFAULT_TERM_ID
                ? weekOfDate(DEFAULT_TERM_START, new Date())
                : 1,
            );
          }
        } else if (event.key === PLAN_STORAGE_KEY && event.newValue) {
          const saved = parseChoices(event.newValue);
          if (!saved) {
            setProtectedData(true);
            return;
          }
          observed.current.set(PLAN_STORAGE_KEY, event.newValue);
          for (const key of [
            SELECTED_BY_TERM_STORAGE_KEY,
            DESIGNATIONS_BY_TERM_STORAGE_KEY,
          ])
            observed.current.set(key, localStorage.getItem(key));
          damaged.current.delete(PLAN_STORAGE_KEY);
          setSheetTrial(false);
          setDraftMode(null);
          setRemoteRevision((n) => n + 1);
          setPlanBook(saved.book);
          setSelectedByTerm(saved.selections);
          setDesignationsByTerm(saved.marks);
          setUndoSelection(null);
          setTrialId('');
          setClearDialogOpen(false);
          setPendingRecommendation(null);
          setSelectionMessage('');
        } else if (event.key === PROGRAM_PLANS_STORAGE_KEY && event.newValue) {
          const parsed = JSON.parse(event.newValue);
          if (Array.isArray(parsed) && parsed.every(isProgramPlan)) {
            observed.current.set(PROGRAM_PLANS_STORAGE_KEY, event.newValue);
            damaged.current.delete(PROGRAM_PLANS_STORAGE_KEY);
            setCustomProgramPlans(parsed);
          }
        } else if (event.key === ACTIVE_PROGRAM_STORAGE_KEY && event.newValue) {
          if (
            availableProgramPlans.some((plan) => plan.id === event.newValue)
          ) {
            observed.current.set(event.key, event.newValue);
            setProgramPlanId(event.newValue);
          }
        } else if (
          event.key === HISTORICAL_RECORDS_STORAGE_KEY &&
          event.newValue
        ) {
          const parsed = JSON.parse(event.newValue);
          if (!Array.isArray(parsed) || !parsed.every(validHistoryRecord)) {
            setProtectedData(true);
            return;
          }
          observed.current.set(HISTORICAL_RECORDS_STORAGE_KEY, event.newValue);
          damaged.current.delete(HISTORICAL_RECORDS_STORAGE_KEY);
          setHistoricalRecords(parsed);
        } else if (
          event.key === ENGLISH_EXEMPTION_STORAGE_KEY &&
          event.newValue
        ) {
          if (
            event.newValue === 'normal' ||
            event.newValue === 'planned' ||
            event.newValue === 'approved'
          ) {
            observed.current.set(event.key, event.newValue);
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
            observed.current.set(COURSE_DATASETS_STORAGE_KEY, event.newValue);
            damaged.current.delete(COURSE_DATASETS_STORAGE_KEY);
            setCustomDatasets(parsed);
          }
        } else {
          return;
        }
        setStorageStatus('synced');
        setSelectionMessage('已从其他标签页同步最新数据。');
      } catch {
        setProtectedData(true);
        setStorageStatus('error');
      }
    };
    function sync(event: StorageEvent) {
      if (event.key && !restoreKeys.includes(event.key)) return;
      void withStorageLock(() => handleStorage(event)).catch(() =>
        setStorageStatus('error'),
      );
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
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
      const parsedDataset = parseCourseDataset(await readImport(file), file.name);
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
      const remapped = planBook[dataset.id]?.others.map((d) => {
        const result = reconcileCourseUpdate(
          previousDataset?.courses ?? [],
          dataset.courses,
          d.ids,
          d.marks,
        );
        return {
          draft: { ...d, ids: result.selectedIds, marks: result.designations },
          choices: result.sectionChoices.map((c) => d.name + ' · ' + c),
        };
      });
      const choices = [
        ...update.sectionChoices,
        ...(remapped?.flatMap((d) => d.choices) ?? []),
      ];
      if (
        choices.length &&
        !window.confirm(
          '以下原计划课程对应多个正式班次。若继续，将暂选以下班次，请导入后核对时间或使用换班：\n' +
            choices.join('\n') +
            '\n是否继续导入？',
        )
      )
        return;
      if (remapped)
        setPlanBook((current) => ({
          ...current,
          [dataset.id]: {
            ...current[dataset.id],
            others: remapped.map((d) => d.draft),
          },
        }));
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
      switchTerm(dataset.id);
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
      const plans = parseProgramPlans(await readImport(file));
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
      void persistStorage([[ACTIVE_PROGRAM_STORAGE_KEY, programPlanId]]);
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

  const gapContributions = useMemo(() => {
    const gains = new Map<string, number>();
    if (!degreeGap || !programGaps.professionalDegreeGap) return gains;
    for (const course of initialCourses) {
      if (
        !isCourseApplicable(course, activePlan) ||
        getCourseRoleEligibility(course, activePlan).status !== 'eligible' ||
        allSelectedCourses.some((c) => coursesShareIdentity(c, course)) ||
        !(isCoreDegreeType(course) || isProfessionalDegreeType(course)) ||
        getStoredCourseDesignation(course, activeDesignations) === 'non-degree'
      )
        continue;
      const next = calculateCreditSummary({
        selectedCourses: [...countedProgramCourses, course],
        designations: {
          ...allSelectedDesignations,
          [designationLookupKey(course)]: 'degree',
        },
        historicalRecords,
        exemptionStatus: englishExemptionStatus,
        plan: activePlan,
      });
      const delta = Math.min(
        programGaps.professionalDegreeGap,
        next.professionalDegreeCredits -
          programCreditSummary.professionalDegreeCredits,
      );
      if (delta > 0) gains.set(course.id, delta);
    }
    return gains;
  }, [
    degreeGap,
    initialCourses,
    activePlan,
    programGaps,
    programCreditSummary,
    activeDesignations,
    allSelectedCourses,
    allSelectedDesignations,
    countedProgramCourses,
    historicalRecords,
    englishExemptionStatus,
  ]);
  const creditOptions = useMemo(
    () =>
      [...new Set(initialCourses.map((c) => c.credits))].sort((a, b) => a - b),
    [initialCourses],
  );
  const families = useMemo(
    () => sectionFamilies(initialCourses),
    [initialCourses],
  );
  const [visit, setVisit] = useState<{
    key: string;
    y: number;
    term: string;
  } | null>(null);
  const [showAllSections, setShowAllSections] = useState(false);
  const [hideBusy, setHideBusy] = useState(false);
  const visiting =
    visit?.term === activeTermId &&
    view === 'courses' &&
    workspaceMode === 'catalog' &&
    !comparison.mode
      ? families.get(visit.key)
      : undefined;
  useEffect(() => {
    if (!visit) return;
    function back() {
      setHideBusy(false);
      setVisit(null);
      setPeekId('');
      setSheetTrial(false);
      setTrialId('');
      window.requestAnimationFrame(() =>
        window.scrollTo({ top: visit?.y ?? 0, behavior: 'instant' }),
      );
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [visit]);
  function leaveFamily(restore = true) {
    if (!visit) return;
    setHideBusy(false);
    setVisit(null);
    setPeekId('');
    setSheetTrial(false);
    if (history.state?.hiasSection) history.back();
    if (restore)
      requestAnimationFrame(() =>
        window.scrollTo({ top: visit.y, behavior: 'instant' }),
      );
  }
  function openFamily(course: Course, target?: Course) {
    setVisit({
      key: sectionKey(course),
      y: window.scrollY,
      term: activeTermId,
    });
    history.pushState({ ...history.state, hiasSection: true }, '');
    if (target) focusSection(target);
    else setPeekId('');
    setShowAllSections(false);
    setHideBusy(false);
    setFreeFirst(false);
    setSelectionMessage('');
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (target)
        document
          .querySelector('.slot-group:has([data-current="true"])')
          ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }
  const catalogMatches = useMemo(() => {
    const matchesSearch = courseSearch(query);
    const matches = initialCourses.filter((course) => {
      if (onlySelected) return selectedIds.includes(course.id);
      if (
        additionsOnly &&
        (!hasKnownMeetings(course) ||
          selectedCourses.some(
            (c) => courseFamilyKey(c) === courseFamilyKey(course),
          ))
      )
        return false;
      if (
        multiOnly &&
        (!sectionNumber(course) || !families.has(sectionKey(course)))
      )
        return false;
      if (degreeGap && !gapContributions.has(course.id)) return false;
      if (exam && getExamBucket(course.examMode) !== exam) return false;
      if (credits && course.credits !== Number(credits)) return false;
      if (
        slot &&
        !course.schedules.some(
          (s) =>
            s.dayIndex === slot.dayIndex &&
            s.weeks.includes(slot.week) &&
            s.start <= slot.end &&
            s.end >= slot.start,
        )
      )
        return false;
      const matchesQuery = matchesSearch(course);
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
    const sortKey = (course: Course) => {
      if (sort === 'high') return -course.credits;
      if (sort === 'low') return course.credits;
      if (sort === 'time')
        return Math.min(
          999,
          ...course.schedules
            .filter((s) => day === '全部星期' || day === s.day)
            .map((s) => s.dayIndex * 24 + s.start),
        );
      return 0;
    };
    return matches
      .map((course, sourceIndex) => ({
        course,
        sourceIndex,
        rank: sortKey(course),
      }))
      .sort((left, right) => {
        const [leftGroup, leftOrder] = priority(left.course);
        const [rightGroup, rightOrder] = priority(right.course);
        return (
          left.rank - right.rank ||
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
    exam,
    credits,
    sort,
    slot,
    degreeGap,
    gapContributions,
    college,
    subject,
    category,
    day,
    onlySelected,
    onlyNoConflict,
    additionsOnly,
    planScope,
    multiOnly,
    families,
    selectedIds,
    selectedCourses,
  ]);

  const matchedSections =
    visiting && !onlySelected
      ? visiting.filter((c) => catalogMatches.includes(c))
      : undefined;
  const limited =
    matchedSections &&
    visiting &&
    matchedSections.length > 0 &&
    matchedSections.length < visiting.length;
  const filteredCourses =
    limited && !showAllSections
      ? matchedSections
      : (visiting ?? catalogMatches);
  // Same local plan and same accounting rules as the programme summary.
  // A replacement displaces only the existing section in the active term.
  function proposedChoice(course:Course, previous?:Course) {
    const ids = [...selectedIds.filter(id => id !== previous?.id), course.id]
    const marks = {...activeDesignations}
    const key = designationLookupKey(course)
    const role = previous
      ? getCourseRoleEligibility(course,activePlan).status==='ineligible'?'non-degree':courseDesignation(previous)
      : courseDesignation(course)
    if (previous || (role!=='unset' && !getStoredCourseDesignation(course,marks))) {
      for (const item of initialCourses)
        if(courseFamilyKey(item)===courseFamilyKey(course)) delete marks[item.code]
      marks[key]=role
    }
    return {ids,marks}
  }

  const windowMode = !!(slot || target) && !onlySelected && !comparison.mode && !visiting
  const windowRows:WindowRow[] = []
  if (windowMode && view==='courses' && workspaceMode==='catalog') {
    const open = gaps(programGaps)
    for (const course of catalogMatches) {
      if(selectedIds.includes(course.id) || isPlannedCourse(course) || !isCourseApplicable(course,activePlan) && !!target) continue
      const role=getCourseRoleEligibility(course,activePlan).status
      if(eligibleOnly && role!=='eligible') continue
      const hit=slot?coverage(course,slot):'full'
      if(hit==='none'||(fullOnly&&hit!=='full'))continue
      const previous=selectedCourses.find(other=>courseFamilyKey(other)===courseFamilyKey(course))
      const rest=selectedCourses.filter(other=>other!==previous)
      const clashLines=rest.flatMap(other=>getConflictSlots(course,other).map(s=>
        '与'+other.name+'冲突 · '+formatConflictSlot(s)))
      const pending=pendingPeers(course,selectedCourses).length
      const known=hasKnownMeetings(course)
      const blocked=course.subject==='体育学' && selectedSportsCourses.some(c=>c!==previous)
      const {marks}=proposedChoice(course,previous)
      const semesterCourses=initialCourses.filter(item=>item===course||rest.includes(item))
      const combined:Course[]=[]
      const designations:Record<string,CourseDesignation>={}
      for(const dataset of availableDatasets) {
        const current=dataset.id===activeTermId
        const list=current?semesterCourses:dataset.courses.filter(c=>selectedByTerm[dataset.id]?.includes(c.id))
        for(const item of list){
          if(combined.some(c=>coursesShareIdentity(c,item)))continue
          combined.push(item)
          const stored=getStoredCourseDesignation(item,current?marks:designationsByTerm[dataset.id]??{})
          if(stored!==undefined)designations[designationLookupKey(item)]=stored
        }
      }
      const next=calculateProgramGaps({
        selectedCourses:combined,semesterCourses,designations,historicalRecords,
        exemptionStatus:englishExemptionStatus,plan:activePlan,termLabel:activeDataset.label,
        futureCourses:futureSpringCourses,
      })
      const after=gaps(next)
      const gains=targetKeys.filter(k=>open[k]>after[k])
      if(target && (!gains.includes(target)||blocked))continue
      const delta=(n:number)=>(n>0?'+':'')+formatCredits(n)
      const changes=[
        '学期有效 '+delta(next.semesterCredits-programGaps.semesterCredits)+' 分',
        '累计 '+delta(next.totalCredits-programGaps.totalCredits)+' 分',
        ...gains.filter(k=>k!=='semester').map(k=>targets[k]+'缺口 −'+formatCredits(open[k]-after[k])+unit(k)),
      ]
      if(!gains.some(k=>k!=='semester'))changes.push('分类及门数缺口未减少')
      for(const k of targetKeys)if(open[k]<after[k])changes.push(targets[k]+'缺口增加 '+formatCredits(after[k]-open[k])+unit(k))
      if(!isCourseApplicable(course,activePlan))changes.push('适用范围需核对')
      const status=[
        blocked?'体育课限选一门，请先核对原课':'',
        !known?'本班排课不完整':clashLines.length?'整班有冲突':pending?'无已知冲突':'全部课次与已选课无冲突',
        pending?'仍有 '+pending+' 门排课待定':''
      ].filter(Boolean).join(' · ')
      windowRows.push({course,previous,full:hit==='full',pending:pending+Number(!known),
        clashes:[...new Set(clashLines)],blocked,benefit:gains.length>0,
        role:({eligible:'学位可认定',approval_required:'学位需审批',verification:'学位待核验',ineligible:'不可认定学位'})[role],
        changes:changes.join(' · '),status})
    }
    if(sort==='plan') windowRows.sort((a,b)=>windowRank(a)-windowRank(b))
  }
  async function saveWindow(row:WindowRow) {
    if(row.blocked||selectedIds.includes(row.course.id)||!windowRows.some(r=>r.course.id===row.course.id&&!r.blocked))return false
    const {ids,marks}=proposedChoice(row.course,row.previous)
    if(!await commitSelection(ids,marks))return false
    rememberSelection()
    setSaveFailed(false)
    setPeekId('')
    setSelectionMessage((row.previous?'已换班至':'已加入')+'「'+row.course.name+'」 · '+shelf.name)
    return true
  }
  function backToWindow() {
    const { origin } = catalogNavigation.current;
    if (catalogNavigation.termId !== activeTermId) return;
    dispatchCatalog({ type: 'return' });
    if (!origin || origin.termId !== activeTermId ||
        Boolean(slot) !== Boolean(origin.slot) ||
        (origin.source === 'guide' ? !target : !origin.slot)) return;

    // Navigation never restores a previous selection or changes the active plan.
    const cell = origin.slot;
    if (cell) {
      setWeek(cell.week);
      setPeekId('');
      setWorkspaceMode(origin.mode);
      setTimetableOpen(origin.expanded);
      setMobilePlanOpen(origin.source === 'map');
    } else {
      setView('guide');
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const visible = (selector: string) =>
        Array.from(document.querySelectorAll<HTMLElement>(selector))
          .find(e => e.offsetWidth && !e.closest('[inert]'));
      const root = origin.source === 'map' ? '.mobile-plan-sheet .week-map'
        : origin.source === 'planner' ? '.hs-week'
        : origin.expanded ? '[role="dialog"] .week-board' : '.inline-timetable .week-board';
      const anchor = cell
        ? visible(root + ' [data-window-cell="' + cell.dayIndex + '-' + cell.start + '"]:not(:disabled)')
          ?? visible(root + ' select[aria-label$="周次"], ' + root + ' .side-title')
          ?? visible('select[aria-label$="周次"]')
        : visible('[data-goal="' + target + '"]') ?? visible('.guide-draft button');
      window.scrollTo({ top: origin.y, behavior: 'instant' });
      anchor?.focus({ preventScroll: true });
      anchor?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }));
  }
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

  function toggleCourse(id: string, confirmed = false) {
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
    if (!removing && !confirmed && (sameCourse || peers.length)) {
      setTrialId(id);
      return;
    }
    setSheetTrial(false);
    if (visiting) leaveFamily();
    if (sameCourse && !removing) {
      if (workspaceMode === 'timetable') setPeekId('');
      commitReplacement(sameCourse.id, id);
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
    if (!removing && workspaceMode === 'timetable') setPeekId('');
    setSelectionMessage(
      removing
        ? '已移除「' + course.name + '」'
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

  const [clearError, setClearError] = useState('');
  const [clearing, setClearing] = useState(false);
  async function commitSelection(ids: typeof selectedIds, attributes: typeof activeDesignations) {
    const selections = { ...selectedByTerm, [activeTermId]: ids };
    const marks = { ...designationsByTerm, [activeTermId]: attributes };
    const source = planWrites(planBook, selectedByTerm, designationsByTerm)[0][1];
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    try {
      const ok = await persistStorage(planWrites(planBook, selections, marks), source);
      if (ok) {
        setSelectedByTerm(current => current === selectedByTerm ? selections : current);
        setDesignationsByTerm(current => current === designationsByTerm ? marks : current);
      }
      return ok;
    } finally {
      window.removeEventListener('beforeunload', warn);
    }
  }

  async function undoLastSelection() {
    if (undoBusy || !undoSelection || undoSelection.termId !== activeTermId)
      return;
    setUndoBusy(true);
    const ok = await commitSelection(undoSelection.ids, undoSelection.designations);
    setUndoBusy(false);
    if (!ok) {
      setSelectionMessage('撤销未保存，请检查存储空间或刷新核对当前方案。');
      return;
    }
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
    leaveFamily(false);
    setSheetTrial(false);
    setSelectionMessage('');
    if (
      view === 'courses' &&
      workspaceMode === 'catalog' &&
      !onlySelected &&
      nextView !== 'courses'
    )
      patchCatalog({ scrollY: window.scrollY });
    setMobilePlanOpen(false);
    setMenuOpen(false);
    setViewState(nextView);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function commitReplacement(sourceId: string, replacementId: string) {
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
    const family = courseFamilyKey(source);
    // A pending replacement displaces the existing section, never a different course.
    const others = selectedCourses.filter((c) => courseFamilyKey(c) !== family);
    return initialCourses
      .filter(
        (candidate) =>
          candidate.id !== source.id &&
          !selectedIds.includes(candidate.id) &&
          courseFamilyKey(candidate) === family &&
          hasKnownMeetings(candidate) &&
          !others.some((c) => coursesConflict(candidate, c)),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  }

  function clearFilters() {
    dispatchCatalog({ type: 'reset' });
  }
  function currentCatalogScroll() {
    return view === 'courses' && workspaceMode === 'catalog' && !onlySelected
      ? (visit?.y ?? window.scrollY)
      : catalogNavigation.current.scrollY;
  }
  function showCatalog() {
    leaveFamily(false);
    setSheetTrial(false);
    setSelectionMessage('');
    setMenuOpen(false);
    setMobilePlanOpen(false);
    if (view !== 'courses' || workspaceMode !== 'catalog' || onlySelected)
      dispatchCatalog({ type: 'browse' });
    setWorkspaceMode('catalog');
    setViewState('courses');
  }
  function focusSection(course: Course) {
    setSelectionMessage('');
    const otherClasses = selectedCourses.filter(
      (c) => courseFamilyKey(c) !== courseFamilyKey(course),
    );
    const conflicts = otherClasses.flatMap((c) =>
      getConflictSlots(course, c).flatMap((slot) => slot.weeks),
    );
    setPeekId(course.id);
    setWeek(previewWeek(week, course.schedules, conflicts));
  }
  function tryCourse(course: Course) {
    focusSection(course);
    if (window.matchMedia('(max-width:1024px)').matches) {
      setMobilePlanOpen(false);
      setSheetTrial(true);
    } else {
      setMobilePlanOpen(false);
      document.querySelector('.hs-week')?.scrollIntoView({ block: 'nearest' });
    }
  }

  function showTimetable() {
    setMenuOpen(false);
    setMobilePlanOpen(false);
    if (view === 'courses' && workspaceMode === 'timetable') return;
    patchCatalog({ scrollY: currentCatalogScroll() });
    setWorkspaceMode('timetable');
    setView('courses');
  }

  function switchTerm(termId: string) {
    leaveFamily(false);
    setSheetTrial(false);
    setDraftMode(null);
    dispatchCatalog({ type: 'term', termId, scrollY: currentCatalogScroll() });
    setConflictsOpen(false);
    setTrialId('');
    setPeekId('');
    setActiveTermId(termId);
    setWeek(termId === DEFAULT_TERM_ID ? currentWeek : 1);
    setWorkspaceMode('catalog');
    setSelectionMessage('');
    setUndoSelection(null);
    setClearDialogOpen(false);
    setDetailCourse(null);
    setDataError('');
    setDataMessage('');
  }

  async function clearSelectedCourses() {
    if (!selectedCourses.length || clearing) return;
    setClearing(true);
    setClearError('');
    const ok = await commitSelection([], {});
    setClearing(false);
    if (!ok) {
      setClearError('清空未保存。请检查本机空间后重试，或刷新核对其他页面的更改。');
      return;
    }
    rememberSelection();
    setClearDialogOpen(false);
    setSelectionMessage('已清空「' + shelf.name + '」的已选课程');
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
    setExportReminderOpen(false);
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
      daily,
      version: BACKUP_VERSION,
      planBook,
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
      '备份已导出，包含各学期全部选课方案、属性、培养方案、历史记录、免修状态和工作台数据。',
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
        value.version !== 4 &&
        value.version !== BACKUP_VERSION)
    ) {
      throw new Error(
        `仅支持 HIAS-CSA v2、v3、v4 或 v${BACKUP_VERSION} 备份文件。`,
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
      !value.historicalRecords.every(validHistoryRecord) ||
      !['normal', 'planned', 'approved'].includes(
        value.englishExemptionStatus || '',
      )
    ) {
      throw new Error('备份中的选课、培养方案或历史记录格式不完整。');
    }
    if (
      (value.version === BACKUP_VERSION || value.planBook !== undefined) &&
      !validBook(value.planBook)
    )
      throw new Error('备份中的多套选课方案不完整或重名。');
    if (value.daily !== undefined && !validDaily(value.daily))
      throw new Error('工作台日程、待办或校历格式有误。');
    return value as BackupPayload;
  }

  async function handleBackupImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setRestoreError('');
    setDataManagementError('');
    setDataManagementMessage('');
    try {
      const payload = parseBackupPayload(JSON.parse(await readImport(file)));
      const currentCourseIds = new Set(
        [...availableDatasets, ...payload.customDatasets].flatMap((dataset) =>
          dataset.courses.map((course) => course.id),
        ),
      );
      const archived = Object.values(payload.planBook ?? {}).flatMap(
        (s) => s.others,
      );
      const importedSelected = [
        ...Object.values(payload.selectedByTerm).flat(),
        ...archived.flatMap((d) => d.ids),
      ];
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
      const baseline = await withStorageLock(readRestoreValues);
      setRestorePreview({
        baseline,
        payload,
        summary: [
          payload.daily
            ? `备份含 ${payload.daily.items.length} 条日程和待办、${(payload.daily.changes?.length ?? 0) + (payload.daily.stops?.length ?? 0)} 条调课记录，将覆盖本机工作台数据。`
            : '旧版备份不包含工作台数据，保留本机日程与待办。',
          `将覆盖本机全部选课方案，备份含 ${archived.length} 套非当前方案。请先导出本机备份。`,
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

  async function applyRestore() {
    if (!restorePreview || restoring) return;
    const { payload, baseline } = restorePreview;
    const term =
      TERM_TEMPLATE_IDS.has(payload.activeTermId) ||
      payload.customDatasets.some(
        (dataset) => dataset.id === payload.activeTermId,
      )
        ? payload.activeTermId
        : DEFAULT_TERM_ID;
    const plans = [...PROGRAM_PLANS, ...payload.programPlans];
    const program =
      plans.find((plan) => plan.id === payload.programPlanId)?.id ??
      plans.find((plan) => plan.id === programPlanId)?.id ??
      plans[0].id;
    const entries: Write[] = [];
    if (payload.daily) entries.push([DAILY_KEY, JSON.stringify(payload.daily)]);
    entries.push(
      ...planWrites(
        payload.planBook ?? {},
        payload.selectedByTerm,
        payload.designationsByTerm,
      ),
      [COURSE_DATASETS_STORAGE_KEY, JSON.stringify(payload.customDatasets)],
      [ACTIVE_TERM_STORAGE_KEY, term],
      [PROGRAM_PLANS_STORAGE_KEY, JSON.stringify(payload.programPlans)],
      [ACTIVE_PROGRAM_STORAGE_KEY, program],
      [
        HISTORICAL_RECORDS_STORAGE_KEY,
        JSON.stringify(payload.historicalRecords),
      ],
      [ENGLISH_EXEMPTION_STORAGE_KEY, payload.englishExemptionStatus],
    );
    setRestoring(true);
    setRestoreError('');
    setDataManagementError('');
    setDataManagementMessage('');
    try {
      await withStorageLock(() => {
        if (
          storageReadFailed.current ||
          restoreKeys.some(
            (key) =>
              baseline.get(key) !== localStorage.getItem(key) ||
              baseline.get(key) !== observed.current.get(key),
          )
        ) {
          setRestorePreview(null);
          setRestoreError(
            '恢复失败。本机记录已变化或不可读，请刷新后重新选择备份。',
          );
          return;
        }
        const result = writeBatch(entries);
        if (result === 'pending') {
          storageReadFailed.current = true;
          setPendingRecovery(true);
          return;
        }
        if (result !== 'saved') {
          setStorageStatus('error');
          setRestoreError(
            '恢复失败。原记录已保留，请检查浏览器存储空间后重试。',
          );
          return;
        }
        // Publish only after every value, including legacy mirrors, was verified.
        generation.current++;
        for (const [key, value] of entries) {
          damaged.current.delete(key);
          observed.current.set(key, value);
        }
        setUndoSelection(null);
        setSelectionMessage('');
        if (payload.daily) {
          setDaily(payload.daily);
          setDailyError(false);
        }
        setProtectedData(damaged.current.size > 0);
        setCustomDatasets(payload.customDatasets);
        setActiveTermId(term);
        setPlanBook(payload.planBook ?? {});
        setPeekId('');
        setSelectedByTerm(payload.selectedByTerm);
        setDesignationsByTerm(payload.designationsByTerm);
        setCustomProgramPlans(payload.programPlans);
        setProgramPlanId(program);
        setHistoricalRecords(payload.historicalRecords);
        setEnglishExemptionStatus(payload.englishExemptionStatus);
        setSaveFailed(false);
        setStorageStatus('saved');
        setRestorePreview(null);
        setDataManagementMessage(
          '备份已恢复；原有内置课程数据仍保留，无法匹配的记录未被删除。',
        );
      });
    } catch {
      setRestoreError('恢复失败。无法访问本机存储，请刷新后核对。');
    } finally {
      setRestoring(false);
    }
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

  async function completeSettings() {
    const saved = await persistStorage([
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

  function jumpToCourses(
    patch: Partial<CatalogBrowse>,
    source: NonNullable<CatalogBrowse['origin']>['source'] = 'guide',
  ) {
    if(patch.slot||patch.target){
      patch = { ...patch, origin: {
        termId: activeTermId, slot: patch.slot, source,
        mode: workspaceMode, expanded: timetableOpen, y: window.scrollY,
      }};
      setMobilePlanOpen(false);
      setComparison(c=>({...c,mode:false,open:false}))
      setPeekId('')
      setFiltersOpen(false)
      setSheetTrial(false)
    }
    dispatchCatalog({
      type: 'focus',
      scope: patch.scope ?? 'all',
      scrollY: currentCatalogScroll(),
    });
    patchCatalog(patch);
    setTimetableOpen(false);
    setWorkspaceMode('catalog');
    setView('courses');
  }
  const trial = trialId
    ? initialCourses.find((c) => c.id === trialId)
    : undefined;
  const previous =
    trial &&
    selectedCourses.find((c) => courseFamilyKey(c) === courseFamilyKey(trial));
  const trialConflicts = trial
    ? selectedCourses.filter((c) => c !== previous && coursesConflict(c, trial))
    : [];
  const trialAlternatives =
    trial && trialConflicts.length ? getConflictAlternatives(trial) : [];
  const nominalCredits = selectedCourses.reduce((sum, c) => sum + c.credits, 0);
  const required = programChecks.filter((c) =>
    c.id.startsWith('fall-required-'),
  );
  const widerMatches =
    !onlySelected && !visiting && query.trim() && !catalogMatches.length
      ? initialCourses.filter(courseSearch(query))
      : [];
  const sections =
    !!visiting ||
    (!comparison.mode &&
      !onlySelected &&
      catalogLayout === 'list' &&
      filteredCourses.length > 1 &&
      families.get(sectionKey(filteredCourses[0]))?.length ===
        filteredCourses.length &&
      filteredCourses.every(
        (c) =>
          sectionNumber(c) && sectionKey(c) === sectionKey(filteredCourses[0]),
      ));
  const results = useMemo(() => {
    if (comparison.mode || onlySelected || sections)
      return new Map<string, Course[]>();
    return sectionFamilies(catalogMatches);
  }, [catalogMatches, comparison.mode, onlySelected, sections]);
  const directory = filteredCourses.filter(
    (c) =>
      !sectionNumber(c) ||
      !results.has(sectionKey(c)) ||
      results.get(sectionKey(c))?.[0] === c,
  );
  const matchCount = new Set((windowMode?windowRows.map(r=>r.course):filteredCourses).map(courseFamilyKey)).size;
  const activeFilterChips = [
    ...(sort === 'plan'
      ? []
      : [
          {
            label: {
              high: '学分从高到低',
              low: '学分从低到高',
              time: '上课时间',
            }[sort],
            clear: () => patchCatalog({ sort: 'plan' }),
          },
        ]),
    ...(credits
      ? [
          {
            label: credits + ' 学分',
            clear: () => patchCatalog({ credits: '' }),
          },
        ]
      : []),
    ...(exam
      ? [
          {
            label: EXAM_BUCKETS.find((b) => b.id === exam)?.label || exam,
            clear: () => patchCatalog({ exam: '' }),
          },
        ]
      : []),
    ...(slot && !windowMode
      ? [
          {
            label: `第${slot.week}周 ${DAYS[slot.dayIndex]} ${slot.start===slot.end?slot.start:slot.start+'–'+slot.end}节`,
            clear: () => patchCatalog({ slot: undefined }),
          },
        ]
      : []),
    ...(degreeGap
      ? [
          {
            label: '可补专业学位学分',
            clear: () => patchCatalog({ degreeGap: false }),
          },
        ]
      : []),
    ...(!windowMode && !sections && query.trim()
      ? [{ label: '搜索：' + query.trim(), clear: () => setQuery('') }]
      : []),
    ...(college !== '全部院系'
      ? [
          {
            label: college,
            clear: () =>
              patchCatalog({ college: '全部院系', subject: '全部学科/专业' }),
          },
        ]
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
    ...(additionsOnly
      ? [
          {
            label: '已排课且未选',
            clear: () => patchCatalog({ additionsOnly: false }),
          },
        ]
      : []),
    ...(onlyNoConflict
      ? [{ label: '隐藏已知冲突', clear: () => setOnlyNoConflict(false) }]
      : []),
  ];
  const navigation = [
    { value: 'courses', label: '课程目录', icon: LibraryBig },
    { value: 'timetable', label: '我的课表', icon: CalendarDays },
    { value: 'guide', label: '培养进度', icon: GraduationCap },
    { value: 'exams', label: '考核分布', icon: BarChart3 },
    { value: 'notice', label: '选课须知', icon: BookOpenText },
    { value: 'data', label: '数据管理', icon: Database },
  ] as const;

  const sharedWeeks =
    sections &&
    filteredCourses.every(
      (c) =>
        c.schedules.length === 1 &&
        c.schedules[0].weeksText === filteredCourses[0].schedules[0]?.weeksText,
    )
      ? filteredCourses[0].schedules[0].weeksText
      : '';
  const focusCourse =
    filteredCourses.find((c) => c.id === peekId) ??
    (sections
      ? filteredCourses.find((c) => selectedIds.includes(c.id))
      : undefined);
  const preview =
    (!onlySelected || !!visiting) &&
    !comparison.mode &&
    focusCourse &&
    !selectedIds.includes(focusCourse.id)
      ? focusCourse
      : undefined;
  const replacing =
    preview &&
    selectedCourses.find(
      (c) => courseFamilyKey(c) === courseFamilyKey(preview),
    );
  const freedDays =
    sections && preview && replacing
      ? weekChange(selectedCourses, preview, replacing.id, week).freed
      : [];
  const clashes = (course: Course) =>
    selectedCourses.filter(
      (c) =>
        courseFamilyKey(c) !== courseFamilyKey(course) &&
        coursesConflict(c, course),
    );
  const sectionRows = sections
    ? filteredCourses.map((course) => {
        const peers = clashes(course);
        return {
          course,
          peers,
          rank: peers.length ? 2 : hasKnownMeetings(course) ? 0 : 1,
        };
      })
    : [];
  const availableSections = sectionRows.filter(
    (row) => row.rank === 0 && !selectedIds.includes(row.course.id),
  ).length;
  if (freeFirst) sectionRows.sort((a, b) => a.rank - b.rank);
  const visibleSections = sectionRows
    .filter(
      ({ course, peers }) =>
        !hideBusy || !peers.length || selectedIds.includes(course.id),
    )
    .map((r) => r.course);
  function projected(course: Course) {
    const role = getCourseRoleEligibility(course, activePlan).status;
    const designation = replacing
      ? role === 'ineligible'
        ? 'non-degree'
        : courseDesignation(replacing)
      : (getStoredCourseDesignation(course, activeDesignations) ??
        ((isCoreDegreeType(course) || isProfessionalDegreeType(course)) &&
        role === 'eligible'
          ? 'degree'
          : courseDesignation(course)));
    const counted = countedProgramCourses.filter(
      (c) => !replacing || !coursesShareIdentity(c, replacing),
    );
    if (
      !(englishExemptionStatus === 'approved' && isEnglishCourse(course)) &&
      !counted.some((c) => coursesShareIdentity(c, course))
    )
      counted.push(course);
    return calculateCreditSummary({
      selectedCourses: counted,
      designations: {
        ...allSelectedDesignations,
        [designationLookupKey(course)]: designation,
      },
      historicalRecords,
      exemptionStatus: englishExemptionStatus,
      plan: activePlan,
    });
  }
  const after = preview ? projected(preview) : programCreditSummary;
  const previewConflicts = preview
    ? clashes(preview).map((c) => ({
        name: c.name,
        slots: getConflictSlots(preview, c),
      }))
    : [];
  const trialPool = sections
    ? visibleSections
    : preview
      ? (results.get(sectionKey(preview)) ?? [])
      : [];
  const pendingCount = (course: Course) =>
    pendingPeers(course, selectedCourses).length;
  const planner = (inSheet = false) => (
    <LakePlanner
      switcher={
        inSheet && trialPool.length && preview
          ? {
              items: trialPool
                .filter((c) => !selectedIds.includes(c.id))
                .map((c) => ({ course: c, conflict: clashes(c).length > 0 })),
              select: focusSection,
            }
          : undefined
      }
      availability={preview ? availability(preview, selectedCourses) : ''}
      pending={preview ? pendingCount(preview) : 0}
      current={inTerm ? currentWeek : null}
      openDrafts={() => setDraftMode(drafts.length > 1 ? 'compare' : 'manage')}
      canCompare={drafts.length > 1}
      uncertain={
        selectedCourses.some((c) => !hasKnownMeetings(c)) ||
        Boolean(preview && !hasKnownMeetings(preview))
      }
      cancelPreview={() => setPeekId('')}
      pendingTotal={selectedCourses.filter(c=>!hasKnownMeetings(c)).length}
      backup={exportBackup}
      effective={semesterEligibleCredits}
      minimum={programGaps.semesterMinimumTarget}
      missingRequired={required.length}
      conflictCount={conflictPairs.length}
      week={week}
      move={setWeek}
      preview={preview}
      courses={selectedCourses}
      replacing={replacing?.id}
      clash={
        previewConflicts.length
          ? previewConflicts
              .map(
                ({ name, slots }) =>
                  '与' +
                  name +
                  '冲突 · ' +
                  [...new Set(slots.map(formatConflictSlot))].join('、'),
              )
              .join(' / ')
          : ''
      }
      back={inSheet ? () => setSheetTrial(false) : showCatalog}
      suggestedWeek={
        preview
          ? previewWeek(
              week,
              preview.schedules,
              previewConflicts.flatMap(({ slots }) =>
                slots.flatMap((slot) => slot.weeks),
              ),
            )
          : week
      }
      detail={setDetailCourse}
      find={(dayIndex, n) => {
        setSheetTrial(false);
        jumpToCourses({ slot: { week, dayIndex, start: n, end: n } }, 'planner');
      }}
      open={() => setTimetableOpen(true)}
      guide={() => setView('guide')}
      plan={() => setMobilePlanOpen(true)}
      add={() => preview && toggleCourse(preview.id)}
      credits={nominalCredits}
      total={programCreditSummary.estimatedCredits}
      target={activePlan.totalCredits}
      next={after.estimatedCredits}
      impact={
        programGaps.professionalDegreeGap > 0 &&
        after.professionalDegreeCredits >= activePlan.degreeCourseCredits
          ? '专业学位将达标（' +
            after.professionalDegreeCredits +
            ' / ' +
            activePlan.degreeCourseCredits +
            ' 分）'
          : ''
      }
      goals={[
        [
          '核心课',
          programGaps.coreCount,
          programGaps.coreTarget,
          () => jumpToCourses({ scope: 'core' }),
        ],
        [
          '专业课',
          programGaps.professionalCount,
          programGaps.professionalTarget,
          () => jumpToCourses({ scope: 'professional' }),
        ],
        [
          '专业学位',
          programGaps.professionalDegreeCredits,
          activePlan.degreeCourseCredits,
          () =>
            programGaps.professionalDegreeGap
              ? jumpToCourses({ degreeGap: true })
              : setView('guide'),
        ],
      ]}
    />
  );
  function changeDrafts(next: Draft[]) {
    const [active, ...others] = next;
    setPlanBook((current) => ({
      ...current,
      [activeTermId]: { id: active.id, name: active.name, others },
    }));
    if (active.id === shelf.id) return;
    setSelectedByTerm((current) => ({
      ...current,
      [activeTermId]: active.ids,
    }));
    setDesignationsByTerm((current) => ({
      ...current,
      [activeTermId]: active.marks,
    }));
    setPeekId('');
    setTrialId('');
    setUndoSelection(null);
    setPendingRecommendation(null);
    setConflictsOpen(false);
    if (onlySelected && !active.ids.length) clearFilters();
    setSelectionMessage('已切换到「' + active.name + '」');
  }
  function inspectDraft(d: Draft) {
    const courses = initialCourses.filter((c) => d.ids.includes(c.id));
    const conflicts = courses.flatMap((c, i) =>
      courses
        .slice(i + 1)
        .filter((other) => coursesConflict(c, other))
        .map(
          (other) =>
            c.name +
            ' 与 ' +
            other.name +
            ' 冲突 · ' +
            getConflictSlots(c, other).map(formatConflictSlot).join('、'),
        ),
    );
    const combined = availableDatasets.flatMap((dataset) =>
      dataset.id === activeTermId
        ? courses
        : dataset.courses
            .filter((c) => selectedByTerm[dataset.id]?.includes(c.id))
            .map(normalizeCourseForApp),
    );
    const gaps = calculateProgramGaps({
      selectedCourses: combined,
      semesterCourses: courses,
      designations: { ...allSelectedDesignations, ...d.marks },
      historicalRecords,
      exemptionStatus: englishExemptionStatus,
      plan: activePlan,
      termLabel: activeDataset.label,
      futureCourses: futureSpringCourses,
    });
    const requiredCount = getProgramChecks({
      selectedCourses: courses,
      designations: d.marks,
      historicalRecords,
      plan: activePlan,
      gaps,
      termId: activeTermId,
      conflictCount: conflicts.length,
    }).filter((c) => c.id.startsWith('fall-required-')).length;
    return {
      effective: gaps.semesterCredits,
      required: requiredCount,
      conflicts,
      exams: courses.map((c) => getExamBucket(c.examMode)),
      items: courses.map((course) => ({
        course,
        label: designationLabel(
          getCourseDesignation(course, d.marks, activePlan),
        ),
      })),
    };
  }
  const selectionPanel = (
    <aside className="selection-sidebar" aria-label="本学期选课方案">
      <div className="plan-sky">
        <LakeMark />
        <div className="side-line">
          {view === 'courses' ? (
            <button
              className="plan-choose"
              onClick={() => {
                setMobilePlanOpen(false);
                setDraftMode('manage');
              }}
            >
              <span>{shelf.name}</span>
              <ChevronDown size={16} />
            </button>
          ) : (
            <h2>{shelf.name}</h2>
          )}
          <span className="save-dot">
            {!storageReady
              ? '正在恢复'
              : storageStatus === 'error'
                ? '保存失败'
                : storageStatus === 'synced'
                  ? '已同步'
                  : '本机已保存'}
          </span>
        </div>
        <div className="plan-stats">
          <button onClick={showSelectedCourses}>
            已选课程
            <strong>
              {selectedCourses.length}
              <small> 门</small>
            </strong>
          </button>
          <button onClick={showSelectedCourses}>
            课程学分<strong>{formatCredits(nominalCredits)}</strong>
          </button>
          <button onClick={() => setView('guide')}>
            学期有效
            <strong>
              {formatCredits(semesterEligibleCredits)}
              {programGaps.semesterMinimumTarget !== null && (
                <small> / {programGaps.semesterMinimumTarget}</small>
              )}
            </strong>
          </button>
        </div>
      </div>
      {isInitialSetup && (
        <button
          className="setup-note"
          onClick={() => {
            setMobilePlanOpen(false);
            setSettingsOpen(true);
          }}
        >
          确认培养方向与英语免修资格 <ChevronRight />
        </button>
      )}
      <div className="plan-quick">
        <button
          onClick={() => {
            setMobilePlanOpen(false);
            setRecommendationDialogOpen(true);
          }}
        >
          <Sparkles />
          智能补全
        </button>
        <button disabled={!selectedCourses.length} onClick={exportSelected}>
          <Download />
          导出 CSV
        </button>
      </div>
      {programGaps.semesterExemptionCredits > 0 && (
        <p className="setup-note">
          学期有效学分含英语免修 +{programGaps.semesterExemptionCredits}
        </p>
      )}
      {workspaceMode === 'catalog' && (
        <WeekMap
          week={week}
          move={setWeek}
          courses={selectedCourses}
          preview={preview ?? null}
          family={(c) => courseFamilyKey(c)}
          open={() =>
            preview && window.matchMedia('(max-width:1024px)').matches
              ? tryCourse(preview)
              : showTimetable()
          }
          find={(slot) => jumpToCourses({ slot }, 'map')}
          inspect={(id) =>
            setDetailCourse(selectedCourses.find((c) => c.id === id) ?? null)
          }
        />
      )}
      <section className="progress-map">
        <div className="side-line">
          <button className="side-title" onClick={() => setView('guide')}>
            <ListChecks />
            培养进度
            <ChevronRight />
          </button>
          <span>
            预计累计{' '}
            <b>{formatCredits(programCreditSummary.estimatedCredits)}</b>
            {activePlan.totalCredits !== null &&
              ' / ' + activePlan.totalCredits}{' '}
            分
          </span>
        </div>
        {conflictPairs.length > 0 && (
          <button className="conflict-jump" onClick={openConflicts}>
            <TriangleAlert />
            {conflictPairs.length} 组时间冲突，查看详情
          </button>
        )}
        {selectedCourses.some((c) => !c.schedules.length) && (
          <p className="plan-warning">有课程排课待定</p>
        )}
        {(
          [
            [
              '核心课',
              programGaps.coreCount,
              programGaps.coreTarget,
              '门',
              () => jumpToCourses({ scope: 'core' }),
            ],
            [
              '专业课',
              programGaps.professionalCount,
              programGaps.professionalTarget,
              '门',
              () => jumpToCourses({ scope: 'professional' }),
            ],
            [
              '专业学位',
              programGaps.professionalDegreeCredits,
              activePlan.degreeCourseCredits,
              '分',
              () =>
                programGaps.professionalDegreeGap
                  ? jumpToCourses({ degreeGap: true })
                  : setView('guide'),
            ],
          ] as const
        ).map(([label, n, total, unit, go]) => (
          <button className="goal-line" key={label} onClick={go}>
            <span>{label}</span>
            <span className="meter">
              <i
                style={{
                  width: total ? Math.min(100, (n / total) * 100) + '%' : '0%',
                }}
              />
            </span>
            <span>
              {total === null
                ? '待核对'
                : n >= total
                  ? '已满足'
                  : `还差 ${formatCredits(total - n)} ${unit}`}
            </span>
            <ChevronRight />
          </button>
        ))}
        {required.length > 0 && (
          <div className="must-take">
            <h3>秋季必修待选</h3>
            {required.map((check) => {
              const name = check.id.slice('fall-required-'.length);
              return (
                <button
                  key={check.id}
                  onClick={() => jumpToCourses({ query: name })}
                >
                  {name}
                  <ChevronRight />
                </button>
              );
            })}
          </div>
        )}
        {programChecks.some((c) => c.severity === 'verification') && (
          <button className="verify-more" onClick={() => setView('guide')}>
            查看待核对项 <ChevronRight />
          </button>
        )}
      </section>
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
                    {formatCredits(course.credits)} 学分
                    {course.schedules.length > 1 && ' · 全部时段均需上课'}
                  </span>
                </button>
                <CourseTimes
                  course={course}
                  peers={conflictPeers.get(course.id)}
                />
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
      ) : null}
      <p className="export-hint">CSV 可导入 WakeUp 课程表</p>
      <button
        type="button"
        className="clear-selection"
        disabled={!selectedCourses.length}
        onClick={() => {setClearError('');setClearDialogOpen(true)}}
      >
        <Trash2 />
        清空当前方案
      </button>
    </aside>
  );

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
  const timetableContent = (
    <WeekBoard
      current={inTerm ? currentWeek : null}
      today={isCurrentWeek ? todayIndex : -1}
      period={
        isCurrentWeek && periodState.phase === 'during' ? periodState.period : 0
      }
      progress={periodState.progress}
      clock={nowClockText}
      gaps={todayGaps.map((g) => periodRangeText(g.start, g.end))}
      courses={selectedCourses}
      week={week}
      move={setWeek}
      color={courseColor}
      enlarge={timetableOpen ? undefined : () => setTimetableOpen(true)}
      inspect={(id) =>
        setDetailCourse(selectedCourses.find((c) => c.id === id) ?? null)
      }
      find={(slot) => jumpToCourses({ slot }, 'board')}
    />
  );

  const brand = (
    <svg viewBox="0 0 44 42" width="44" height="42">
      <circle cx="29" cy="9" r="6" fill="#d59b58" />
      <path
        d="M1 15Q11 15 22 27Q33 15 43 15L42 29Q32 28 22 39Q12 28 2 29Z"
        fill="#146251"
      />
      <path
        d="M3 22Q13 22 22 33Q31 22 41 22M22 28V39"
        stroke="#fbfaf6"
        strokeWidth="1.6"
        fill="none"
      />
      <path d="M5 13 13 3 23 19 18 16 13 10 10 14Z" fill="#1a5d50" />
    </svg>
  );
  if (pendingRecovery)
    return (
      <main className="p-6" role="alert">
        <h1>保存失败，原记录尚未完全恢复</h1>
        <p>
          已暂停写入。请释放存储空间并允许本站保存数据，再刷新重试。请勿清除本站数据。
        </p>
        <button onClick={() => location.reload()}>刷新并恢复原记录</button>
      </main>
    );
  if (!storageReady) return <main><Loading message="正在读取本机课表…"/></main>
  function jumpPage(dest:Destination,search?:string){
    if(dest==='today'){
      if(catalog) navigate(false)
      else document.querySelector<HTMLButtonElement>('.daily-shell nav button[aria-label="今日"]')?.click()
      return
    }
    if(dest==='courses'){
      showCatalog()
      if(search!==undefined){clearFilters();setQuery(search);setFiltersOpen(false);setComparison(v=>({...v,mode:false}))}
      requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('#course-search')?.focus())
    }else if(dest==='timetable')showTimetable()
    else setView(dest)
    if(!catalog)navigate(true)
  }
  const saved=!dailyError&&!protectedData&&storageStatus!=='error'
  const finder=<Finder run={jumpPage} courses={initialCourses}/>
  const pendingTotal=selectedCourses.filter(c=>!hasKnownMeetings(c)).length
  const goals:[string,number,number|null|undefined,string][]=[
   ['核心学位课',programGaps.coreCount,programGaps.coreTarget,'门'],
   ['专业学位课',programGaps.professionalCount,programGaps.professionalTarget,'门'],
   ['专业学位学分',programCreditSummary.professionalDegreeCredits,activePlan.degreeCourseCredits,'分'],
   ['普通公共选修',programCreditSummary.ordinaryPublicElectiveCredits,publicElectiveTarget,'分']]
  function eligibility(c:Course){
    const state=getCourseRoleEligibility(c,activePlan).status
    return <small className="j-role" data-status={state}>学位 · {{eligible:'可认定',approval_required:'需审批',verification:'待核验',ineligible:'不可认定'}[state]}</small>
  }
  if (!catalog)
    return (
      <Daily
        key={activeTermId}
        now={nowTick}
        periods={PERIOD_STARTS}
        duration={LESSON_MINUTES}
        term={activeTermId}
        termLabel={activeTermDisplayLabel}
        start={isDefaultTerm ? termStartDate : ''}
        all={initialCourses}
        selected={selectedCourses}
        plan={shelf.name}
        data={daily}
        save={saveDaily}
        dark={darkMode}
        theme={() => {
          setFollowSystem(false);
          setDarkMode(!darkMode);
        }}
        catalog={() => navigate(true)}
        finder={finder}
        guide={()=>jumpPage('guide')}
        dataPage={()=>jumpPage('data')}
        backup={exportBackup}
        credit={formatCredits(programCreditSummary.estimatedCredits)+(activePlan.totalCredits?' / '+activePlan.totalCredits:' 分')}
        saved={saved}
        status={!saved?'保存需核对':storageStatus==='loading'?'读取中':'本机已保存'}
        brand={brand}
        error={dailyError}
        protectedData={protectedData}
      />
    );
  return (
    <main
      className="course-app workspace-redesigned campus lake-ui"
      data-visit={!!visiting}
      data-art={headerTheme}
      data-sections={
        sections && workspaceMode === 'catalog' && view === 'courses'
      }
      data-window={windowMode&&view==='courses'&&workspaceMode==='catalog'?'results':undefined}
      data-mode={view === 'courses' ? workspaceMode : view}
      data-layout={catalogLayout}
    >
      <a className="skip-link" href="#workspace-content">
        跳到主要内容
      </a>
      {reading&&<Loading message={reading}/>}
      {!saved&&<output className="j-notice">本机保存异常，请先核对记录。<button onClick={()=>setView('data')}>打开备份与恢复</button></output>}
      <div className="app-shell">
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
          orientation="horizontal"
          value={
            view === 'courses' && workspaceMode === 'timetable'
              ? 'timetable'
              : view
          }
          onValueChange={(value) => {
            if (value === 'timetable') {
              setPeekId('');
              showTimetable();
            } else if (value === 'courses') showCatalog();
            else setView(value as typeof view);
          }}
        >
          <div className="workspace-nav" data-open={menuOpen}>
            {visiting ? (
              <button className="family-back" onClick={() => leaveFamily()}>
                ‹ 返回目录
              </button>
            ) : (
              <button
                className="hs-brand"
                aria-label="返回今日工作台"
                onClick={() => navigate(false)}
              >
                {brand} HIAS <b>‹ 今日</b>
              </button>
            )}
            {(view === 'courses' || view === 'guide') && (
              <PlanStudio
                key={activeTermId + ':' + remoteRevision}
                plans={drafts}
                mode={draftMode}
                setMode={setDraftMode}
                term={activeTermDisplayLabel}
                ready={storageReady}
                week={week}
                inspect={inspectDraft}
                commit={changeDrafts}
              />
            )}
            {finder}
            <label
              className="mode-picker"
              title={followSystem ? '界面主题 · 跟随系统' : '界面主题'}
            >
              {darkMode ? <Moon /> : <Sun />}
              <select
                className="art-switch"
                aria-label="界面主题"
                value={
                  followSystem
                    ? 'system'
                    : themeTone + (darkMode ? '-dark' : '')
                }
                onChange={(e) => {
                  const system = e.target.value === 'system';
                  setFollowSystem(system);
                  setDarkMode(
                    system
                      ? window.matchMedia('(prefers-color-scheme: dark)')
                          .matches
                      : e.target.value.endsWith('-dark'),
                  );
                  if (system) {
                    setThemeTone('ink');
                    return;
                  }
                  setThemeTone(
                    e.target.value.startsWith('ink') ? 'ink' : 'blue',
                  );
                }}
              >
                <option value="system">跟随系统</option>
                <option value="ink">湖山晨曦</option>
                <option value="blue">学院蓝</option>
                <option value="ink-dark">星夜研学</option>
                <option value="blue-dark">深蓝夜色</option>
              </select>
            </label>
            <button
              className="hs-menu"
              aria-label="导航菜单"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X /> : <Menu />}
            </button>
            <TabsList className="workspace-tab-list" aria-label="选课助手导航">
              {navigation.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="workspace-tab"
                  aria-label={label}
                >
                  <Icon />
                  <span className="tab-full">{label}</span>
                  <span className="tab-short">
                    {
                      {
                        courses: '课程',
                        timetable: '课表',
                        guide: '培养',
                        exams: '考核',
                        notice: '须知',
                        data: '数据',
                      }[value]
                    }
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="hs-tools">
              <button
                className="hs-desktop-plan"
                title="我的预选方案与导出"
                aria-label="我的预选方案与导出"
                onClick={() => setMobilePlanOpen(true)}
              >
                <ClipboardList />
              </button>
              <button
                title={'意见反馈 · 非官方模拟选课 · ' + audienceLabel}
                aria-label="意见反馈"
                onClick={() =>
                  setFeedbackContext({ term: activeDataset.label })
                }
              >
                <MessageSquareText />
              </button>
              <button title="选课须知" onClick={() => setView('notice')}>
                <CircleHelp />
              </button>
              <button title="培养设置" onClick={() => setSettingsOpen(true)}>
                <Settings2 />
              </button>
            </div>
          </div>
          <div className="hs-lake">
            <div className="art-kicker">中国科学院大学　 杭州高等研究院</div>
            <div className="art-motto">博学笃志　格物明德</div>
            <h1>
              {visiting ? (
                <>
                  {courseTitle(visiting[0])}
                  <span className="family-limit">
                    {visiting.length} 个班 · 限选 1 个
                  </span>
                </>
              ) : view === 'courses' ? (
                workspaceMode === 'timetable' ? (
                  preview ? (
                    '试排课表'
                  ) : (
                    '我的课表'
                  )
                ) : onlySelected ? (
                  '已选课程'
                ) : (
                  '课程目录'
                )
              ) : (
                navigation.find((item) => item.value === view)?.label
              )}
            </h1>
            {visiting && (
              <div className="family-meta">
                {visiting[0].category}　·　{visiting[0].credits} 学分　·　
                {visiting[0].examMode}
              </div>
            )}
            <div className="campus-context">
              <label>
                <CalendarDays />
                <select
                  id="term-select"
                  aria-label="切换课程数据学期"
                  value={activeTermId}
                  onChange={(e) => switchTerm(e.target.value)}
                >
                  {availableDatasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.id === '2026-fall'
                        ? '2026 秋季'
                        : dataset.id === '2027-spring'
                          ? '2027 春季'
                          : dataset.id === '2027-summer'
                            ? '2027 夏季'
                            : dataset.shortLabel || dataset.label}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
              <button
                data-setup={isInitialSetup}
                title={englishStatusLabel(englishExemptionStatus)}
                aria-label={'培养设置，' + activePlan.label}
                onClick={() => setSettingsOpen(true)}
              >
                <GraduationCap />
                <span>{activePlan.label}</span>
                <ChevronDown />
              </button>
            </div>
          </div>
          {protectedData && (
            <p role="alert" className="workspace-feedback is-error">
              本机记录异常或已变化，部分修改无法保存。请先刷新核对，必要时从有效备份恢复。
            </p>
          )}
          {saveFailed && !protectedData && view === 'courses' && (
            <p className="workspace-feedback is-error" role="alert">
              保存失败，本次更改未保存。请检查存储空间并重试。
            </p>
          )}
          {(dataError || dataMessage) && view !== 'data' && (
            <div
              className={'workspace-feedback ' + (dataError ? 'is-error' : '')}
              role={dataError ? 'alert' : 'status'}
            >
              {!dataError && spring && dataMessage.startsWith('已加载“') ? (
                <details>
                  <summary>春季导入结果 · 查看保留记录与待核对项</summary>
                  {dataMessage}
                </details>
              ) : (
                dataError || dataMessage
              )}
            </div>
          )}
          {conflictPairs.length > 0 && (
            <Collapsible
              open={conflictsOpen}
              onOpenChange={setConflictsOpen}
              className="conflict-panel workspace-conflicts"
            >
              <CollapsibleTrigger
                id="conflict-trigger"
                className="conflict-disclosure"
              >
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
                                  {courses.map((candidate) => (
                                    <button
                                      key={candidate.id}
                                      onClick={() => toggleCourse(candidate.id)}
                                      type="button"
                                    >
                                      换成 {candidate.name}
                                      <small>
                                        {candidate.schedules
                                          .map((s) =>
                                            [s.periodText, s.weeksText, s.room]
                                              .filter(Boolean)
                                              .join(' '),
                                          )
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
              value={
                view === 'courses' && workspaceMode === 'timetable'
                  ? 'timetable'
                  : view
              }
              id="workspace-content"
              className="workspace-content"
              tabIndex={0}
            >
              {view === 'courses' ? (
                <section className="catalog-page py-6">
                  {workspaceMode === 'timetable' ? (
                    <div className="inline-timetable">
                      <div className="catalog-title">
                        <h2>
                          我的课表
                          <small>已选 {selectedCourses.length} 门</small>
                        </h2>
                        <button className="compare-start" onClick={showCatalog}>
                          <Plus size={16} />
                          继续选课
                        </button>
                      </div>
                      {timetableContent}
                    </div>
                  ) : (
                    <>
                      {onlySelected && (
                        <div className="catalog-tools">
                          <button
                            className="compare-start"
                            aria-label={
                              comparison.mode ? '退出对比' : '课程对比'
                            }
                            aria-pressed={comparison.mode}
                            onClick={() =>
                              setComparison((current) => ({
                                ...current,
                                mode: !current.mode,
                                open: false,
                              }))
                            }
                          >
                            <Columns2 />
                            <span>
                              {comparison.mode ? '退出对比' : '课程对比'}
                              {!comparison.mode && candidates.length > 0
                                ? ' (' + candidates.length + ')'
                                : ''}
                            </span>
                          </button>
                          <div className="view-pair">
                            <button
                              aria-pressed={catalogLayout === 'list'}
                              aria-label="列表"
                              title="列表"
                              onClick={() => setCatalogLayout('list')}
                            >
                              <List />
                            </button>
                            <button
                              aria-pressed={catalogLayout === 'cards'}
                              aria-label="卡片"
                              title="卡片"
                              onClick={() => setCatalogLayout('cards')}
                            >
                              <LayoutGrid />
                            </button>
                          </div>
                        </div>
                      )}
                      {isInitialSetup && !setupDismissed && (
                        <div className="start-notice">
                          <button onClick={() => setSettingsOpen(true)}>
                            确认培养方向与英语免修资格{' '}
                            <ChevronRight size={15} />
                          </button>
                          <button onClick={() => dismissSetup(true)}>
                            稍后
                          </button>
                        </div>
                      )}
                      {!isDefaultTerm && (
                        <p className="term-hint">{heroDescription}</p>
                      )}
                      {comparison.mode && (
                        <div className="candidate-toolbar">
                          <span aria-live="polite">
                            {candidates.length
                              ? `已勾选 ${candidates.length} / 3 门`
                              : '请选择 2–3 门课程'}
                          </span>
                          {candidates.map((course) => (
                            <Button
                              key={course.id}
                              variant="outline"
                              size="sm"
                              aria-label={`移出对比：${course.name}`}
                              onClick={() => toggleCandidate(course.id)}
                            >
                              {course.name} ×
                            </Button>
                          ))}
                          <Button
                            disabled={candidates.length < 2}
                            onClick={() =>
                              setComparison((current) => ({
                                ...current,
                                open: true,
                              }))
                            }
                          >
                            查看对比
                          </Button>
                        </div>
                      )}
                      <div id="results-start" aria-hidden="true" />
                      <div
                        className="catalog-filters"
                        data-expanded={filtersOpen}
                        hidden={onlySelected}
                      >
                        <div className="search-row">
                          <div className="search-field">
                            <Search aria-hidden="true" />
                            <Input
                              id="course-search"
                              aria-label="搜索课程"
                              aria-keyshortcuts="/"
                              onKeyDown={(e) => {
                                if (
                                  e.key === 'Enter' &&
                                  !e.nativeEvent.isComposing
                                ) {
                                  e.currentTarget.blur();
                                  document
                                    .getElementById('results-start')
                                    ?.scrollIntoView({
                                      block: 'start',
                                    });
                                }
                                if (
                                  e.key === 'Escape' &&
                                  !e.nativeEvent.isComposing
                                ) {
                                  if (query) setQuery('');
                                  else e.currentTarget.blur();
                                }
                              }}
                              placeholder="课名、教师、星期"
                              title="可用空格组合搜索，例如 英语 杨莉 周四"
                              value={query}
                              onChange={(event) => setQuery(event.target.value)}
                              enterKeyHint="search"
                            />
                            {!query && (
                              <kbd className="search-key" aria-hidden="true">
                                /
                              </kbd>
                            )}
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
                          <button
                            className="compare-start"
                            aria-label={
                              comparison.mode ? '退出对比' : '课程对比'
                            }
                            aria-pressed={comparison.mode}
                            onClick={() =>
                              setComparison((current) => ({
                                ...current,
                                mode: !current.mode,
                                open: false,
                              }))
                            }
                          >
                            <Columns2 />
                            <span>
                              {comparison.mode ? '退出对比' : '课程对比'}
                              {!comparison.mode && candidates.length > 0
                                ? ' (' + candidates.length + ')'
                                : ''}
                            </span>
                          </button>
                        </div>
                        <Collapsible
                          open={filtersOpen}
                          onOpenChange={setFiltersOpen}
                        >
                          <CollapsibleContent id="advanced-filters" onKeyDown={e=>{
                            if(e.key==='Escape'&&!e.nativeEvent.isComposing){
                              setFiltersOpen(false)
                              document.querySelector<HTMLButtonElement>('.filter-toggle')?.focus()
                            }
                          }}>
                            <div className="filter-reveal-inner">
                              <div className="j-drawer-head"><strong aria-live="polite">匹配 {matchCount} 门</strong>
                                <button onClick={()=>{setFiltersOpen(false);document.querySelector<HTMLButtonElement>('.filter-toggle')?.focus()}}>完成</button>
                              </div>
                              <div className="catalog-tools">
                                <label className="order-select">
                                  <ArrowDownUp size={16} />
                                  <select
                                    aria-label="课程排序"
                                    value={sort}
                                    onChange={(e) =>
                                      patchCatalog({
                                        sort: e.target
                                          .value as CatalogBrowse['sort'],
                                      })
                                    }
                                  >
                                    <option value="plan">方案优先</option>
                                    <option value="high">学分从高到低</option>
                                    <option value="low">学分从低到高</option>
                                    <option value="time">上课时间</option>
                                  </select>
                                  <ChevronDown size={14} />
                                </label>
                                <div className="view-pair">
                                  <button
                                    aria-pressed={catalogLayout === 'list'}
                                    aria-label="列表"
                                    title="列表"
                                    onClick={() => setCatalogLayout('list')}
                                  >
                                    <List />
                                  </button>
                                  <button
                                    aria-pressed={catalogLayout === 'cards'}
                                    aria-label="卡片"
                                    title="卡片"
                                    onClick={() => setCatalogLayout('cards')}
                                  >
                                    <LayoutGrid />
                                  </button>
                                </div>
                              </div>
                              <div className="advanced-filters">
                                <NativeSelect
                                  aria-label="按考核方式筛选"
                                  value={exam}
                                  onChange={(e) =>
                                    patchCatalog({ exam: e.target.value })
                                  }
                                  className="w-full [&>select]:h-11"
                                >
                                  <NativeSelectOption value="">
                                    全部考核方式
                                  </NativeSelectOption>
                                  {EXAM_BUCKETS.map((b) => (
                                    <NativeSelectOption key={b.id} value={b.id}>
                                      {b.label}
                                    </NativeSelectOption>
                                  ))}
                                </NativeSelect>
                                <NativeSelect
                                  aria-label="按学分筛选"
                                  value={credits}
                                  onChange={(e) =>
                                    patchCatalog({ credits: e.target.value })
                                  }
                                  className="w-full [&>select]:h-11"
                                >
                                  <NativeSelectOption value="">
                                    全部学分
                                  </NativeSelectOption>
                                  {creditOptions.map((n) => (
                                    <NativeSelectOption
                                      key={n}
                                      value={String(n)}
                                    >
                                      {formatCredits(n)} 学分
                                    </NativeSelectOption>
                                  ))}
                                </NativeSelect>{' '}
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
                        <div
                          className="filter-bottom-row"
                          hidden={
                            sections && planScope === 'all' && !onlyNoConflict
                          }
                        >
                          <div className="catalog-scope" aria-label="课程范围">
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected &&
                                !multiOnly &&
                                planScope === 'all'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'all',
                                  multiOnly: false,
                                  onlySelected: false,
                                })
                              }
                            >
                              全部课程
                            </button>
                            {families.size > 0 && (
                              <button
                                type="button"
                                aria-pressed={multiOnly && !onlySelected}
                                onClick={() =>
                                  patchCatalog({
                                    multiOnly: true,
                                    scope: 'all',
                                    onlySelected: false,
                                  })
                                }
                              >
                                多班课程
                              </button>
                            )}
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected && planScope === 'core'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'core',
                                  multiOnly: false,
                                  onlySelected: false,
                                })
                              }
                            >
                              核心课
                            </button>
                            <button
                              type="button"
                              aria-pressed={
                                !onlySelected && planScope === 'professional'
                              }
                              onClick={() =>
                                patchCatalog({
                                  scope: 'professional',
                                  multiOnly: false,
                                  onlySelected: false,
                                })
                              }
                            >
                              专业课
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
                            隐藏冲突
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

                      {!visiting &&
                        !onlySelected && (!windowMode || filtersOpen) &&
                        activeFilterChips.length > 0 && (
                          <div
                            aria-live="polite"
                            className="filter-result-count"
                          >
                            <strong>匹配 {matchCount} 门</strong>
                            {!windowMode && filteredCourses.length > matchCount && (
                              <span>{filteredCourses.length} 条匹配记录</span>
                            )}
                            {filtersOpen && (
                              <button onClick={() => setFiltersOpen(false)}>
                                收起筛选
                              </button>
                            )}
                          </div>
                        )}
                      {catalogNavigation.returnBrowse && !onlySelected && !windowMode && (
                        <p className="browse-return-note">
                          {slot
                            ? '显示与时段相交的课程。'
                            : degreeGap
                              ? '按当前方案估算可补的专业学位学分。'
                              : additionsOnly
                                ? '已排课且未选的课程。' +
                                  (onlyNoConflict
                                    ? '已排除已知时段冲突。'
                                    : '') +
                                  (selectedCourses.some(
                                    (c) => !hasKnownMeetings(c),
                                  )
                                    ? '仍有已选课程排课待定。'
                                    : '') +
                                  '学分归属需按培养要求核对。'
                                : '已按培养要求筛选。'}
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
                      {onlyNoConflict &&
                        !onlySelected &&
                        filteredCourses.some((c) => !c.schedules.length) && (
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
                            onClick={() => {setClearError('');setClearDialogOpen(true)}}
                          >
                            <Trash2 />
                            清空当前方案
                          </Button>
                        </div>
                      )}
                      {windowMode ? (
                        <WindowResults key={JSON.stringify([activeTermId,shelf.id,remoteRevision])}
                          rows={windowRows} selected={selectedIds} browse={catalogNavigation.current} patch={patchCatalog}
                          exit={()=>{
                            dispatchCatalog({type:'return'})
                            requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('#course-search')?.focus({preventScroll:true}))
                          }} back={backToWindow} plan={activeTermDisplayLabel+' · '+shelf.name} save={saveWindow}/>
                      ) : sections ? (
                        <div className="hs-classes" data-common={!!sharedWeeks}>
                          {!visiting && (
                            <h2>
                              {courseTitle(filteredCourses[0])}
                              <span>
                                {filteredCourses.length} 个班次，限选 1 个
                              </span>
                            </h2>
                          )}
                          {!visiting && (
                            <p>
                              {filteredCourses[0].category}　·　
                              {filteredCourses[0].credits} 学分　·　
                              {filteredCourses[0].examMode}
                            </p>
                          )}
                          {limited && (
                            <div className="matched-sections">
                              <span>
                                {matchedSections.length} / {visiting.length}{' '}
                                个班符合筛选
                              </span>
                              <button
                                onClick={() => {
                                  if (
                                    showAllSections &&
                                    focusCourse &&
                                    !matchedSections.includes(focusCourse)
                                  )
                                    setPeekId('');
                                  setHideBusy(false);
                                  setShowAllSections(!showAllSections);
                                }}
                              >
                                {showAllSections
                                  ? '只看匹配班次'
                                  : '查看全部班次'}
                              </button>
                            </div>
                          )}
                          <div className="slot-heading">
                            <div>
                              <strong>按上课时间选班</strong>
                              <div>
                                {sharedWeeks
                                  ? '共同上课周次　' + sharedWeeks
                                  : '每班所列时段均须参加'}
                              </div>
                            </div>
                            {(hideBusy ||
                              sectionRows.some((r) => r.peers.length)) && (
                              <label>
                                <input
                                  type="checkbox"
                                  checked={hideBusy}
                                  onChange={(e) => {
                                    setHideBusy(e.target.checked);
                                    if (
                                      e.target.checked &&
                                      preview &&
                                      clashes(preview).length
                                    )
                                      setPeekId('');
                                  }}
                                />
                                隐藏冲突
                              </label>
                            )}
                          </div>
                          {sectionRows.some((row) => row.rank !== 0) &&
                            !hideBusy && (
                              <div className="section-sort">
                                <span>
                                  {availableSections} 个候选班次无已知冲突
                                </span>
                                {availableSections > 0 && (
                                  <button
                                    type="button"
                                    aria-pressed={freeFirst}
                                    onClick={() => setFreeFirst(!freeFirst)}
                                  >
                                    <ArrowDownUp size={14} />
                                    无冲突优先
                                  </button>
                                )}
                              </div>
                            )}
                          {hideBusy &&
                            sectionRows.every(
                              (r) =>
                                r.peers.length &&
                                !selectedIds.includes(r.course.id),
                            ) && (
                              <button
                                className="family-back"
                                onClick={() => setHideBusy(false)}
                              >
                                所有班次都有冲突，查看全部
                              </button>
                            )}
                          {sectionRows.length > 0 &&
                            pendingCount(sectionRows[0].course) > 0 && (
                              <p className="pending-classes">
                                已选课中有 {pendingCount(sectionRows[0].course)}{' '}
                                门排课待定，以下仅核对已知时段。
                              </p>
                            )}
                          <SectionGroups
                            courses={visibleSections}
                            pending={pendingCount}
                            focus={focusCourse}
                            picked={selectedIds}
                            clashes={clashes}
                            known={hasKnownMeetings}
                            shared={sharedWeeks}
                            select={focusSection}
                            detail={setDetailCourse}
                          />
                          <div className="hs-confirm">
                            <span>
                              {focusCourse
                                ? replacing
                                  ? sectionNumber(replacing) +
                                    ' → ' +
                                    sectionNumber(focusCourse)
                                  : sectionNumber(focusCourse) +
                                    ' · ' +
                                    focusCourse.teacher
                                : '请选择一个班次'}
                              {freedDays.length > 0 && (
                                <small>
                                  第 {week} 周 · 腾出
                                  {freedDays
                                    .map((d) => '周' + '一二三四五六日'[d])
                                    .join('、')}
                                </small>
                              )}
                            </span>
                            {focusCourse &&
                              selectedIds.includes(focusCourse.id) && (
                                <button
                                  aria-label="移出所选班次"
                                  className="section-remove"
                                  onClick={() => toggleCourse(focusCourse.id)}
                                >
                                  移出
                                </button>
                              )}
                            {preview && (
                              <button
                                className="section-preview"
                                onClick={() => tryCourse(preview)}
                              >
                                {visiting ? '查看课表' : '试排'}
                              </button>
                            )}
                            <button
                              className="section-submit"
                              disabled={!storageReady || !focusCourse}
                              onClick={() => {
                                if (!focusCourse) return;
                                if (!selectedIds.includes(focusCourse.id)) {
                                  toggleCourse(focusCourse.id);
                                  return;
                                }
                                if (visiting) {
                                  leaveFamily();
                                  return;
                                }
                                if (query && !slot && !degreeGap) setQuery('');
                                else clearFilters();
                              }}
                            >
                              {focusCourse &&
                              selectedIds.includes(focusCourse.id)
                                ? '继续选课'
                                : previewConflicts.length
                                  ? '查看冲突'
                                  : replacing
                                    ? '确认换班'
                                    : '确认加入'}{' '}
                              →
                            </button>
                          </div>
                        </div>
                      ) : directory.length ? (
                        <div
                          className={
                            catalogLayout === 'list'
                              ? 'ledger'
                              : 'catalog-grid catalog-compact catalog-cards'
                          }
                        >
                          {catalogLayout === 'list' &&
                            !(
                              directory.length === 1 &&
                              query.trim() &&
                              results.has(sectionKey(directory[0]))
                            ) && (
                              <div className="ledger-line ledger-head">
                                <span>
                                  课程信息{' '}
                                  <small>
                                    · {directory.length}{' '}
                                    {comparison.mode ? '条' : '门'}
                                  </small>
                                </span>
                                <span>
                                  上课安排　<small>所列时段均须上课</small>
                                </span>
                                <span className="exam-column">考核方式</span>
                                <span>学分</span>
                                <span>操作</span>
                              </div>
                            )}
                          {directory.slice(0, visibleCount).map((course) => {
                            const family = sectionNumber(course)
                              ? families.get(sectionKey(course))
                              : undefined;
                            if (family && !comparison.mode && !onlySelected)
                              return (
                                <FamilyCard
                                  key={sectionKey(course)}
                                  courses={
                                    results.get(sectionKey(course)) ?? [course]
                                  }
                                  eligibility={eligibility(course)} total={family}
                                  pending={pendingCount}
                                  quick={
                                    directory.length === 1 && !!query.trim()
                                      ? {
                                          preview,
                                          tryCourse,
                                          toggle: toggleCourse,
                                        }
                                      : undefined
                                  }
                                  picked={selectedIds}
                                  clashes={clashes}
                                  known={hasKnownMeetings}
                                  open={(target) => openFamily(course, target)}
                                />
                              );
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
                            if (catalogLayout === 'list') {
                              const same =
                                !selected &&
                                selectedCourses.some(
                                  (c) =>
                                    courseFamilyKey(c) ===
                                    courseFamilyKey(course),
                                );
                              const core = activePlan.coreCourses.includes(
                                course.name,
                              );
                              const pro =
                                activePlan.professionalCourses.includes(
                                  course.name,
                                );
                              return (
                                <article
                                  key={course.id}
                                  className={`ledger-line entry ${selected ? 'chosen hs-c' + (selectedCourses.indexOf(course) % 6) : ''} ${course === preview ? 'hs-active' : ''}`}

                                  onPointerEnter={(e) => {
                                    if (
                                      !selected &&
                                      e.pointerType === 'mouse' &&
                                      window.matchMedia('(min-width:1025px)')
                                        .matches
                                    )
                                      setPeekId(course.id);
                                  }}
                                >
                                  <div className="entry-info">
                                    <h3>
                                      <button
                                        onFocus={() => {
                                          if (
                                            window.matchMedia(
                                              '(min-width:1025px)',
                                            ).matches
                                          )
                                            setPeekId(course.id);
                                        }}

                                        onClick={() => setDetailCourse(course)}
                                      >
                                        {course.name}
                                      </button>
                                      {course === preview && (
                                        <button
                                          className="hs-badge"
                                          onClick={() => {
                                            tryCourse(course);
                                          }}
                                        >
                                          试排中
                                        </button>
                                      )}
                                    </h3>
                                    {family && !comparison.mode && (
                                      <button
                                        className="family-back"
                                        onClick={() => openFamily(course)}
                                      >
                                        更换班次 <ChevronRight size={13} />
                                      </button>
                                    )}
                                    {eligibility(course)}
                                    {!spring&&!hasKnownMeetings(course)&&<small className="j-pending">排课待定</small>}
                                    {spring && (
                                      <small
                                        className="spring-status"
                                        data-pending={!hasKnownMeetings(course)}
                                      >
                                        {hasKnownMeetings(course)
                                          ? '已排课'
                                          : isPlannedCourse(course)
                                            ? '计划课 · 待排课'
                                            : '待排课'}
                                      </small>
                                    )}
                                    <div className="entry-sub">
                                      <span
                                        className={
                                          core ? 'core' : pro ? 'pro' : ''
                                        }
                                      >
                                        {core
                                          ? '核心课'
                                          : pro
                                            ? '专业课'
                                            : course.category}
                                      </span>
                                      <span>
                                        <UserRound />
                                        {course.teacher || '教师待定'}
                                      </span>
                                      <span className="exam-compact">
                                        {course.examMode || '考核待定'}
                                      </span>
                                      {selected && (
                                        <span>
                                          {designationLabel(
                                            courseDesignation(course),
                                          )}
                                        </span>
                                      )}
                                      {course.schedules.length > 1 && (
                                        <span className="linked-times">
                                          {course.schedules.length}{' '}
                                          个时段均需上课
                                        </span>
                                      )}
                                    </div>
                                    {!isCourseApplicableToPlan(
                                      course,
                                      activePlan,
                                    ) && <small>当前培养类型不适用</small>}
                                    {degreeGap && !onlySelected && (
                                      <small>
                                        可补 {gapContributions.get(course.id)}{' '}
                                        学分
                                      </small>
                                    )}
                                  </div>
                                  <div
                                    className="hs-time-cell"
                                    data-multiple={course.schedules.length > 1}
                                  >
                                    <CourseTimes
                                      course={course}
                                      peers={peers}
                                    />
                                    {!selected && !comparison.mode && (
                                      <button
                                        aria-label={'试排' + course.name}
                                        title="试排到课表"
                                        onClick={() => tryCourse(course)}
                                      />
                                    )}
                                  </div>
                                  <span className="exam-column">
                                    {course.examMode || '待公布'}
                                  </span>
                                  <strong className="entry-credit">
                                    {formatCredits(course.credits)}
                                    <small> 学分</small>
                                  </strong>
                                  <div className="entry-action">
                                    {course.schedules.length > 1 && (
                                      <small className="meeting-count">
                                        {course.schedules.length} 个时段均须上课
                                      </small>
                                    )}
                                    {!comparison.mode && !selected && (
                                      <button
                                        className="phone-preview"
                                        onClick={() => {
                                          tryCourse(course);
                                        }}
                                      >
                                        试排
                                      </button>
                                    )}
                                    {comparison.mode ? (
                                      <label>
                                        <input
                                          type="checkbox"
                                          checked={comparison.ids.includes(
                                            course.id,
                                          )}
                                          disabled={
                                            candidates.length >= 3 &&
                                            !comparison.ids.includes(course.id)
                                          }
                                          aria-label={'对比：' + course.name}
                                          onChange={() =>
                                            toggleCandidate(course.id)
                                          }
                                        />
                                        对比
                                      </label>
                                    ) : (
                                      <button
                                        disabled={!storageReady}
                                        aria-pressed={selected}
                                        aria-label={
                                          (selected ? '移除' : '选择') +
                                          course.name
                                        }
                                        onClick={() => toggleCourse(course.id)}
                                        title={
                                          selected
                                            ? '移出课表'
                                            : same
                                              ? '查看换班影响'
                                              : '加入课表'
                                        }
                                      >
                                        {selected ? (
                                          <Check />
                                        ) : same ? (
                                          <ArrowLeftRight />
                                        ) : (
                                          <Plus />
                                        )}
                                        {selected
                                          ? '已选'
                                          : same
                                            ? '换班'
                                            : '加入'}
                                      </button>
                                    )}
                                  </div>
                                  {peers.length > 0 && (
                                    <div className="row-clash">
                                      <TriangleAlert />
                                      {peers
                                        .map(
                                          (peer) =>
                                            '与' +
                                            peer.name +
                                            '冲突，' +
                                            [
                                              ...new Set(
                                                getConflictSlots(
                                                  course,
                                                  peer,
                                                ).map(formatConflictSlot),
                                              ),
                                            ].join('、'),
                                        )
                                        .join('；')}
                                    </div>
                                  )}
                                </article>
                              );
                            }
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
                                {family && !comparison.mode && (
                                  <button
                                    className="family-back"
                                    onClick={() => openFamily(course)}
                                  >
                                    更换班次
                                  </button>
                                )}
                                <div className="course-tags">
                                  {eligibility(course)}
                                  <Badge variant="secondary">
                                    {course.category}
                                  </Badge>
                                  {spring && !isPlannedCourse(course) && (
                                    <Badge variant="secondary">
                                      {hasKnownMeetings(course)
                                        ? '已排课'
                                        : '待排课'}
                                    </Badge>
                                  )}
                                  {course.scheduleStatus === 'planned' && (
                                    <Badge
                                      className="bg-amber-50 text-amber-700"
                                      variant="secondary"
                                    >
                                      计划课 · 待排课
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
                                      className="bg-indigo-50 text-indigo-700"
                                      variant="secondary"
                                    >
                                      方案核心课
                                    </Badge>
                                  ) : activePlan.professionalCourses.includes(
                                      course.name,
                                    ) ? (
                                    <Badge
                                      className="bg-indigo-50 text-indigo-700"
                                      variant="secondary"
                                    >
                                      方案专业课
                                    </Badge>
                                  ) : null}
                                  {isInnovationCourse(course) && (
                                    <Badge variant="secondary">创新创业</Badge>
                                  )}
                                  {selected && (
                                    <Badge variant="secondary">
                                      {designationLabel(
                                        courseDesignation(course),
                                      )}
                                    </Badge>
                                  )}
                                  {selected &&
                                    courseDesignation(course) === 'degree' && (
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
                                    {course.schedules.length > 1 &&
                                      '（全部时段均需上课）'}
                                  </div>
                                  <CourseTimes course={course} peers={peers} />
                                </div>
                                <div className="course-enrollment">
                                  {formatEnrollment(course)}
                                </div>
                                <div className="course-card-footer">
                                  {!comparison.mode && !selected && (
                                    <button
                                      className="card-trial"
                                      type="button"
                                      onClick={() => tryCourse(course)}
                                    >
                                      试排
                                    </button>
                                  )}
                                  {comparison.mode && (
                                    <label className="candidate-check">
                                      <input
                                        type="checkbox"
                                        checked={comparison.ids.includes(
                                          course.id,
                                        )}
                                        disabled={
                                          candidates.length >= 3 &&
                                          !comparison.ids.includes(course.id)
                                        }
                                        aria-label={`对比：${course.name}`}
                                        onChange={() =>
                                          toggleCandidate(course.id)
                                        }
                                      />{' '}
                                      对比
                                    </label>
                                  )}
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
                                      (selected ? '移除' : '选择') + course.name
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
                                : widerMatches.length
                                  ? '当前筛选范围内没有这门课，可保留关键词扩大搜索范围。'
                                  : '试试用空格分开课名、教师或星期，例如「英语 杨莉 周四」。'
                              : '请在“数据管理”中导入本学期课程 JSON；当前学期的选课记录会独立保存。'}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            {widerMatches.length > 0 && (
                              <Button
                                onClick={() => {
                                  clearFilters();
                                  setQuery(query);
                                  setFiltersOpen(false);
                                }}
                              >
                                在全部课程中搜索
                              </Button>
                            )}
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

                      {!windowMode && !sections && visibleCount < directory.length && (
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
                            <ChevronDown /> 显示更多课程（已显示 {visibleCount}{' '}
                            / {directory.length}）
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
                      ref={importFeedback}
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
                        disabled={!!reading} onClick={() => programPlanFileRef.current?.click()}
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
                        disabled={!!reading} onClick={() => dataFileRef.current?.click()}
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
                            包含学期课程、选课、属性、培养方案、历史记录、免修状态、个人日程、待办和固定课表。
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
                          disabled={restoring||!!reading}
                          onClick={() => backupFileRef.current?.click()}
                          variant="outline"
                        >
                          <RefreshCw /> 选择备份恢复
                        </Button>
                      </div>
                      {restoreError && !restorePreview && (
                        <p
                          role="alert"
                          className="mt-3 text-sm text-rose-700 dark:text-rose-300"
                        >
                          {restoreError}
                        </p>
                      )}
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
                          {restoreError && (
                            <p
                              role="alert"
                              className="mb-2 text-sm text-rose-800"
                            >
                              {restoreError}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <Button
                              className="h-9 rounded-lg"
                              disabled={restoring}
                              onClick={applyRestore}
                            >
                              {restoring ? '正在核对并保存…' : '确认应用恢复'}
                            </Button>
                            <Button
                              className="h-9 rounded-lg"
                              disabled={restoring}
                              onClick={() => {
                                setRestorePreview(null);
                                setRestoreError('');
                              }}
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
                                      className="font-medium text-blue-800 underline"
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
                    <h2>选课须知</h2>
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
                      依据《国科大杭州高等研究院课程学习与选课须知（2026-2027
                      学年）》整理。若学院要求更高学分或有特殊规定，应以学院要求为准。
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
                    <div className="guide-draft">
                      <span>
                        {activeTermDisplayLabel} · <strong>{shelf.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftMode(drafts.length > 1 ? 'compare' : 'manage')
                        }
                      >
                        {drafts.length > 1 ? '对比方案' : '管理方案'}{' '}
                        <ChevronRight size={15} />
                      </button>
                    </div>
                    {semesterCreditGap <= 0 && programChecks.some(check => check.severity === 'must_handle') && (
                      <div className="gap-now">
                        <strong>{programChecks.find(check => check.severity === 'must_handle')?.label}</strong>
                        <button onClick={() => {
                          const group = document.querySelector<HTMLDetailsElement>('.audit-block.must_handle');
                          if (group) {
                            group.open = true;
                            group.querySelector('summary')?.focus();
                            group.scrollIntoView({block:'center'});
                          }
                        }}>查看待处理</button>
                      </div>
                    )}
                    {semesterCreditGap > 0 && (
                      <div className="gap-now">
                        <div>
                          <strong>学期有效学分还差 {formatCredits(semesterCreditGap)} 分</strong>
                          {required.length ? '必修待选 '+required.length+' 门 · ' : ''}
                          {conflictPairs.length ? conflictPairs.length+' 组冲突 · ' : ''}
                          {pendingTotal ? pendingTotal+' 门待排' : '按当前方案估算'}
                        </div>
                        <button data-goal="semester" onClick={() => jumpToCourses({
                          target:scheduled?'semester':undefined,
                          onlyNoConflict: scheduled > 0,
                          additionsOnly: scheduled > 0,
                        })}>{scheduled ? '找可加课程' : '查看计划课'}</button>
                      </div>
                    )}
                    {scheduled>0 && targetKeys.some(k=>k!=='semester'&&gaps(programGaps)[k]>0) && (
                      <div className="window-goals" aria-label="按培养缺口找课">
                        <strong>按缺口找课</strong>
                        {targetKeys.filter(k=>k!=='semester'&&gaps(programGaps)[k]>0).map(k=>
                          <button key={k} data-goal={k} onClick={()=>jumpToCourses({target:k})}>
                            {targets[k]}差 {formatCredits(gaps(programGaps)[k])}{unit(k)} ›
                          </button>)}
                      </div>
                    )}
                    <div className="program-credit-overview">
                      <div className="j-credit-top">
                      <div className="j-circle" aria-hidden="true" style={{background:'conic-gradient(var(--j-teal) '+(activePlan.totalCredits?Math.min(100,programCreditSummary.estimatedCredits*100/activePlan.totalCredits):0)+'%, var(--j-line) 0)'}}><span>{activePlan.totalCredits?Math.floor(programCreditSummary.estimatedCredits*100/activePlan.totalCredits)+'%':'待核验'}</span></div>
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
                      </div>
                      <Requirements goals={goals}/>
                      {activePlan.totalCredits !== null &&
                        activePlan.totalCredits > 0 && (
                          <progress
                            className="credit-track"
                            aria-label="预计累计学分进度"
                            max={activePlan.totalCredits}
                            value={Math.min(
                              activePlan.totalCredits,
                              programCreditSummary.estimatedCredits,
                            )}
                          />
                        )}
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
                          免修计入{' '}
                          {formatCredits(
                            programCreditSummary.approvedExemptionCredits,
                          )}
                        </span>
                        <span className="current-share">
                          本学期有效 {formatCredits(semesterEligibleCredits)}
                          {programGaps.semesterMinimumTarget !== null &&
                            ' / ' + programGaps.semesterMinimumTarget}{' '}
                          分，单独检查
                        </span>
                      </p>
                      <section className="j-terms"><h3>各学期有效学分</h3>
                      {availableDatasets.map(dataset=>{
                        const list=selectedTermSummaries.find(s=>s.dataset.id===dataset.id)?.courses??[]
                        const gaps=calculateProgramGaps({selectedCourses:allSelectedCourses,semesterCourses:list,designations:allSelectedDesignations,historicalRecords,exemptionStatus:englishExemptionStatus,plan:activePlan,termLabel:dataset.label})
                        const pending=list.filter(c=>!hasKnownMeetings(c)).length
                        return <div key={dataset.id}><span>{dataset.shortLabel||dataset.label}{dataset.id===activeTermId?' · 当前方案':''}</span><small>{pending?pending+' 门待排':list.length?list.length+' 门已排课':'未选课'}</small><b>{formatCredits(gaps.semesterCredits)}{gaps.semesterMinimumTarget?' / '+gaps.semesterMinimumTarget:' 分 · 无学期下限'}</b></div>
                      })}
                      <p>学期有效量与培养累计分别计算。总量、分类学分和学位课门数需逐项核对。计划课不代表实际开设。</p></section>
                      {englishExemptionStatus === 'approved' && (
                        <p className="px-6 pb-3 text-xs leading-5 text-slate-600">
                          获准的硕士英语免修计入秋季与培养累计，春季及已计入的历史英语不重复加分。博士学位英语仍须单独核对。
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
                        className="audit-groups"
                        aria-label="培养方案体检结果"
                      >
                        {(
                          ['must_handle', 'verification', 'progress'] as const
                        ).map((level) => {
                          const checks = programChecks.filter(
                            (c) => c.severity === level,
                          );
                          if (!checks.length) return null;
                          return (
                            <details
                              className={'audit-block ' + level}
                              key={level}
                              open={level === 'must_handle'}
                            >
                              <summary>
                                <span>
                                  {
                                    {
                                      must_handle: '本学期待处理',
                                      verification: '待核对',
                                      progress: '累计进度提示',
                                    }[level]
                                  }
                                  <b>{checks.length}</b>
                                </span>
                                <ChevronDown />
                              </summary>
                              {checks.map((check) => {
                                const action = check.id.startsWith(
                                  'fall-required-',
                                )
                                  ? () =>
                                      jumpToCourses({
                                        query: check.id.slice(
                                          'fall-required-'.length,
                                        ),
                                      })
                                  : check.id === 'schedule-conflicts'
                                    ? openConflicts
                                    : check.id === 'semester-minimum'
                                      ? () =>
                                          jumpToCourses({
                                            onlyNoConflict: scheduled > 0,
                                            additionsOnly: scheduled > 0,
                                          })
                                      : check.id === 'core-progress'
                                        ? () => jumpToCourses({ scope: 'core' })
                                        : check.id === 'professional-progress'
                                          ? () =>
                                              jumpToCourses({
                                                scope: 'professional',
                                              })
                                          : null;
                                return (
                                  <div key={check.id} className="audit-issue">
                                    <div>
                                      <strong>{check.label}</strong>
                                      {check.relatedCourseGroups?.map(
                                        (group) => (
                                          <div
                                            className="mt-2"
                                            key={group.label}
                                          >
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
                                        ),
                                      )}
                                      <p>{check.detail}</p>
                                    </div>
                                    {action && (
                                      <button onClick={action}>
                                        {check.id === 'schedule-conflicts'
                                          ? '查看冲突'
                                          : check.id === 'semester-minimum'
                                            ? scheduled
                                              ? '查看可加班次'
                                              : '浏览计划课'
                                            : check.id === 'core-progress'
                                              ? '找核心课'
                                              : check.id ===
                                                  'professional-progress'
                                                ? '找专业课'
                                                : '查看班次'}
                                        <ChevronRight />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </details>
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
                            {label === '专业学位课' &&
                              programGaps.professionalDegreeGap > 0 && (
                                <button
                                  className="degree-link"
                                  onClick={() =>
                                    jumpToCourses({ degreeGap: true })
                                  }
                                >
                                  查找可补课程 <ChevronRight size={14} />
                                </button>
                              )}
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
                                {dataset.id === '2026-fall'
                                  ? '2026 秋季'
                                  : dataset.id === '2027-spring'
                                    ? '2027 春季'
                                    : dataset.id === '2027-summer'
                                      ? '2027 夏季'
                                      : dataset.shortLabel || dataset.label}
                              </strong>
                              <span className="text-slate-600">
                                {courses
                                  .map((course) => course.name)
                                  .join('、')}
                              </span>
                              {dataset.id !== activeTermId && (
                                <button
                                  className="text-blue-700 underline underline-offset-2"
                                  onClick={() => switchTerm(dataset.id)}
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
                                        {formatCredits(course.credits)} 学分
                                        {course.schedules.length > 1 &&
                                          ' · 全部时段均需上课'}
                                        {course.schedules.length
                                          ? course.schedules.map(
                                              (item, index) => (
                                                <span
                                                  className="program-meeting"
                                                  key={index}
                                                >
                                                  {item.periodText} ·{' '}
                                                  {item.weeksText ||
                                                    formatWeekRanges(
                                                      item.weeks,
                                                    )}{' '}
                                                  · {item.room || '地点待定'}
                                                </span>
                                              ),
                                            )
                                          : ' · 上课时间待定'}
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
            {view === 'courses' &&
              (sheetTrial && preview ? (
                <Sheet
                  open
                  onOpenChange={(open) => {
                    if (!open) setSheetTrial(false);
                  }}
                >
                  <SheetContent
                    side="bottom"
                    className="trial-sheet"
                    finalFocus={() => {
                      const active = document.querySelector<HTMLInputElement>(
                        '.slot-group input:checked',
                      );
                      if (!active)
                        return (
                          document.querySelector<HTMLButtonElement>(
                            '.quick-section[data-preview="true"] .quick-try',
                          ) ?? true
                        );
                      requestAnimationFrame(() => {
                        active.closest('.slot-group')?.scrollIntoView({
                          block: 'nearest',
                          behavior: 'instant',
                        });
                      });
                      return active;
                    }}
                    showCloseButton={false}
                  >
                    <SheetTitle className="sr-only">试排课表</SheetTitle>
                    <SheetDescription className="sr-only">
                      查看全部时段及冲突，返回选课保留原位置
                    </SheetDescription>
                    <div
                      className="course-app workspace-redesigned campus lake-ui"
                      data-art={headerTheme}
                      data-mode="timetable"
                    >
                      {planner(true)}
                    </div>
                  </SheetContent>
                </Sheet>
              ) : (
                planner()
              ))}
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
          <button
            onClick={() => setFeedbackContext({ term: activeDataset.label })}
          >
            意见反馈
          </button>
        </footer>
      </div>

      <div className="mobile-selection-bar" aria-label="选课快捷操作">
        <button
          aria-pressed={view === 'courses' && workspaceMode === 'catalog'}
          onClick={showCatalog}
        >
          <BookOpen />
          课程
        </button>
        <button
          aria-pressed={view === 'courses' && workspaceMode === 'timetable'}
          onClick={() => {
            setPeekId('');
            showTimetable();
          }}
        >
          <CalendarDays />
          课表
        </button>
        <button onClick={() => setMobilePlanOpen(true)}>
          <b>
            已选 {selectedCourses.length} 门 · {formatCredits(nominalCredits)}{' '}
            学分
          </b>
          <small className="semester-next">
            {pendingTotal?pendingTotal+' 待排 · ':''}
            {conflictPairs.length
              ? conflictPairs.length + ' 组冲突'
              : required.length
                ? '必修待选 ' + required.length + ' 门'
                : '有效 ' + semesterEligibleCredits + ' 学分'}
            　›
          </small>
        </button>
        <button onClick={() => setView('guide')}>
          <GraduationCap />
          培养
        </button>
        <button
          onClick={() => {
            setMenuOpen(!menuOpen);
            window.scrollTo(0, 0);
          }}
        >
          <Menu />
          更多
        </button>
      </div>
      <Sheet open={mobilePlanOpen} onOpenChange={setMobilePlanOpen}>
        <SheetContent
          className="mobile-plan-sheet w-full sm:max-w-md overflow-y-auto"
          side="right"
        >
          <SheetHeader>
            <SheetTitle>方案与课表</SheetTitle>
            <SheetDescription className="sr-only">
              当前学期课程、有效学分与培养检查
            </SheetDescription>
          </SheetHeader>
          <div className="course-app workspace-redesigned campus">
            {selectionPanel}
          </div>
        </SheetContent>
      </Sheet>
      {selectionMessage &&
        !mobilePlanOpen &&
        !settingsOpen &&
        !trial &&
        !comparison.open &&
        !detailCourse &&
        !timetableOpen &&
        !recommendationDialogOpen && (
          <div className="selection-toast" key={selectionMessage}>
            <output>{!saved?'保存异常，请核对本机数据':selectionMessage}</output>
            {undoSelection && undoSelection.termId === activeTermId && (
              <button
                type="button"
                disabled={undoBusy}
                onClick={undoLastSelection}
              >
                <Undo2 />
                {undoBusy ? '正在撤销…' : '撤销'}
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
      <Dialog
        open={Boolean(trial)}
        onOpenChange={(open) => {
          if (!open) setTrialId('');
        }}
      >
        <DialogContent className="trial-box">
          <DialogHeader>
            <DialogTitle>{previous ? '确认换班' : '加入前检查'}</DialogTitle>
            <DialogDescription>
              课程学分 {formatCredits(nominalCredits)} →{' '}
              {formatCredits(
                nominalCredits +
                  (trial?.credits ?? 0) -
                  (previous?.credits ?? 0),
              )}{' '}
              分，确认后更新模拟课表。
            </DialogDescription>
          </DialogHeader>
          {previous && (
            <div>
              <h3>
                原班 · {previous.name}　{previous.teacher}
              </h3>
              <ScheduleLines schedules={previous.schedules} />
            </div>
          )}
          {trial && (
            <div>
              <h3 tabIndex={-1} data-proposed>
                拟加入 · {trial.name}　{trial.teacher}
              </h3>
              <ScheduleLines schedules={trial.schedules} />
            </div>
          )}
          {trial &&
            trialConflicts.map((c) => (
              <div key={c.id} className="trial-alert">
                <strong>与{c.name}冲突</strong>
                {[
                  ...new Set(
                    getConflictSlots(trial, c).map(formatConflictSlot),
                  ),
                ].map((label) => (
                  <p key={label}>{label}</p>
                ))}
              </div>
            ))}
          {trial && pendingCount(trial) > 0 && (
            <p className="text-sm">
              {trialConflicts.length > 0
                ? '另有 ' + pendingCount(trial) + ' 门排课待定。'
                : ''}
              待核对课程 ·{' '}
              {pendingPeers(trial, selectedCourses).map(courseTitle).join('、')}
            </p>
          )}
          {trialAlternatives.length > 0 && (
            <details className="switch-options">
              <summary>
                同课另有 {trialAlternatives.length} 个无已知冲突的班次
              </summary>
              <p>点选后先核对时间，确认后再更新课表。</p>
              {trialAlternatives.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  onClick={(e) => {
                    const dialog = e.currentTarget.closest('[role="dialog"]');
                    setTrialId(candidate.id);
                    requestAnimationFrame(() => {
                      dialog?.scrollTo({ top: 0 });
                      dialog
                        ?.querySelector<HTMLElement>('h3[data-proposed]')
                        ?.focus({ preventScroll: true });
                    });
                  }}
                >
                  <strong>
                    {candidate.name}　{candidate.teacher}
                    <ChevronRight size={16} />
                  </strong>
                  {candidate.schedules.map((s, i) => (
                    <span key={i} className="option-meeting">
                      <span>
                        {s.day} {s.start}
                        {s.end === s.start ? '' : '–' + s.end} 节
                      </span>
                      <span>{s.weeksText || formatWeekRanges(s.weeks)}</span>
                      <span>{s.room || '地点待定'}</span>
                    </span>
                  ))}
                </button>
              ))}
            </details>
          )}
          {!trialConflicts.length && (
            <p>{trial && availability(trial, selectedCourses)}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTrialId('')}>
              取消
            </Button>
            <Button
              variant={trialConflicts.length ? 'outline' : 'default'}
              className={trialConflicts.length ? 'accept-clash' : ''}
              onClick={() => {
                if (workspaceMode === 'catalog') setPeekId(trialId);
                else if (trial && trial.id !== peekId)
                  setWeek(previewWeek(week, trial.schedules, []));
                toggleCourse(trialId, true);
                setTrialId('');
              }}
            >
              {trialConflicts.length
                ? '保留冲突并' + (previous ? '换班' : '加入')
                : previous
                  ? '确认换班'
                  : '确认加入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={comparison.open && candidates.length >= 2}
        onOpenChange={(open) =>
          setComparison((current) => ({ ...current, open }))
        }
      >
        <DialogContent className="course-comparison-dialog">
          <DialogHeader>
            <DialogTitle>课程对比</DialogTitle>
            <DialogDescription>
              {activeTermDisplayLabel} · {activePlan.label}
              {candidates.length === 3 && (
                <span className="slide-tip">，左右滑动查看三门课程</span>
              )}
            </DialogDescription>
          </DialogHeader>
          <CourseComparison
            courses={candidates}
            selected={selectedCourses}
            plan={activePlan}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                setComparison((current) => ({ ...current, open: false }))
              }
            >
              返回调整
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
      <AlertDialog open={clearDialogOpen} onOpenChange={open=>{if(!clearing)setClearDialogOpen(open)}}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空「{shelf.name}」的选课？</AlertDialogTitle>
            <AlertDialogDescription>
              将移除「{activeDataset.label}」的 {selectedCourses.length}{' '}
              门预选课程及其学位属性。其他方案、其他学期和历史已修记录会保留。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {clearError && <p role="alert">{clearError}</p>}
            <AlertDialogCancel disabled={clearing}>保留课程</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={clearing} onClick={event=>{event.preventDefault();void clearSelectedCourses()}}
            >
              {clearing ? '正在清空…' : '清空 '+selectedCourses.length+' 门课程'}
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
              已选 {selectedCourses.length} 门，课程学分{' '}
              {formatCredits(nominalCredits)}，学期有效{' '}
              {formatCredits(semesterEligibleCredits)} 分
              {programGaps.semesterExemptionCredits > 0 &&
                `（含英语免修 ${programGaps.semesterExemptionCredits} 分）`}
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
        <SheetContent className="course-drawer w-full max-w-xl overflow-y-auto border-l-slate-200 bg-white p-0 sm:max-w-xl">
          {detailCourse && (
            <>
              <SheetHeader className="border-b border-slate-100 p-6 pr-14">
                <div className="mb-2 flex flex-wrap gap-2">
                  <Badge
                    className="bg-blue-50 text-blue-700"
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
              <div className="drawer-body">
                <div className="drawer-facts">
                  <span>
                    <UserRound />
                    {detailCourse.teacher || '教师待定'}
                  </span>
                  <span>
                    <GraduationCap />
                    {formatCredits(detailCourse.credits)} 学分
                  </span>
                  <span>
                    <ClipboardCheck />
                    {detailCourse.examMode || '考核待定'}
                  </span>
                </div>
                <div>
                  <h3 className="mb-3 flex items-center gap-2 font-bold">
                    <Clock3 className="size-4 text-blue-600" /> 上课安排
                    {detailCourse.schedules.length > 1 && (
                      <span className="drawer-all-times">全部时段均需上课</span>
                    )}
                  </h3>
                  <div className="space-y-2">
                    {detailCourse.schedules.length ? (
                      detailCourse.schedules.map((schedule, index) => (
                        <div
                          className="schedule-detail"
                          key={`${schedule.periodText}-${index}`}
                        >
                          <div>
                            <strong>{schedule.periodText || '时间待定'}</strong>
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
                <section className="drawer-data">
                  <h3>课程信息</h3>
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
                        [
                          '开课校区',
                          detailCourse.campus || '国科大杭州高等研究院',
                        ],
                        ['助教', detailCourse.assistant],
                      ] as [string, string | undefined][]
                    ).map(([label, value]) => (
                      <div className="detail-field" key={label}>
                        <span>{label}</span>
                        <strong>{value || '—'}</strong>
                      </div>
                    ))}
                  </div>
                </section>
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
              </div>
              <div className="drawer-action">
                <Button
                  variant="outline"
                  aria-pressed={comparison.ids.includes(detailCourse.id)}
                  disabled={
                    candidates.length >= 3 &&
                    !comparison.ids.includes(detailCourse.id)
                  }
                  onClick={() => {
                    toggleCandidate(detailCourse.id);
                    setComparison((current) => ({ ...current, mode: true }));
                  }}
                >
                  <Columns2 />
                  {comparison.ids.includes(detailCourse.id)
                    ? '移出对比'
                    : candidates.length >= 3
                      ? '对比已满'
                      : '加入对比'}
                </Button>
                <Button
                  disabled={!storageReady}
                  variant={
                    selectedIds.includes(detailCourse.id)
                      ? 'outline'
                      : 'default'
                  }
                  onClick={() => {
                    toggleCourse(detailCourse.id);
                    setDetailCourse(null);
                  }}
                >
                  {selectedIds.includes(detailCourse.id) ? (
                    <>
                      <Minus />
                      移出课表
                    </>
                  ) : selectedCourses.some(
                      (c) =>
                        courseFamilyKey(c) === courseFamilyKey(detailCourse),
                    ) ? (
                    <>
                      <ArrowLeftRight />
                      查看换班
                    </>
                  ) : (
                    <>
                      <Plus />
                      加入我的课表
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
