import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { groupLessonsByCourse, type LessonSummary } from '@beez/contracts';
import { ArrowUpRight, BookOpen, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { formatDate } from '../../../shared/format';
import { Button } from '../../../shared/ui/button';
import { SelectField, TextField } from '../../../shared/ui/field';
import { EmptyState, SectionHeading } from '../../../shared/ui/states';
import { StatusChip } from '../../../shared/ui/status-chip';
import {
  DEFAULT_LESSON_FILTERS,
  filterAndSortLessons,
  lessonTopics,
  unquizzedTimeSummary,
  type LessonSort,
  type LessonStatusFilter,
} from '../domain/lesson-library';

const BUDGET_OPTIONS = [
  { value: 'any', labelKey: 'lessons.library.budgetAny' },
  { value: '15', labelKey: 'lessons.library.budget15' },
  { value: '30', labelKey: 'lessons.library.budget30' },
  { value: '60', labelKey: 'lessons.library.budget60' },
] as const;

interface LessonLibraryProps {
  workspaceId: string;
  lessons: LessonSummary[];
  onDelete: (lesson: LessonSummary) => void;
}

export function LessonLibrary({ workspaceId, lessons, onDelete }: LessonLibraryProps) {
  const [keyword, setKeyword] = useState(DEFAULT_LESSON_FILTERS.keyword);
  const [status, setStatus] = useState<LessonStatusFilter>(DEFAULT_LESSON_FILTERS.status);
  const [topic, setTopic] = useState(DEFAULT_LESSON_FILTERS.topic);
  const [budget, setBudget] = useState('any');
  const [sort, setSort] = useState<LessonSort>(DEFAULT_LESSON_FILTERS.sort);

  const topics = useMemo(() => lessonTopics(lessons), [lessons]);
  const effectiveTopic = topic !== 'all' && !topics.includes(topic) ? 'all' : topic;
  const budgetMinutes = budget === 'any' ? null : Number.parseInt(budget, 10);
  const filtered = useMemo(
    () =>
      filterAndSortLessons(lessons, {
        keyword,
        status,
        topic: effectiveTopic,
        budgetMinutes,
        sort,
      }),
    [budgetMinutes, effectiveTopic, keyword, lessons, sort, status],
  );
  const grouped = useMemo(() => {
    if (sort !== 'number') return null;
    const result = groupLessonsByCourse(filtered);
    return result && result.sections.length > 0 ? result : null;
  }, [filtered, sort]);
  const timeSummary = useMemo(() => unquizzedTimeSummary(lessons), [lessons]);
  const hasFilters = keyword.trim().length > 0 || status !== 'all' || effectiveTopic !== 'all' || budget !== 'any';

  const clearFilters = () => {
    setKeyword(DEFAULT_LESSON_FILTERS.keyword);
    setStatus(DEFAULT_LESSON_FILTERS.status);
    setTopic(DEFAULT_LESSON_FILTERS.topic);
    setBudget('any');
    setSort(DEFAULT_LESSON_FILTERS.sort);
  };


  return (
    <section className="flex flex-col gap-4" aria-labelledby="lesson-library-heading">
      <div className="card flex flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeading>
            <span id="lesson-library-heading">{copy('lessons.library.heading')}</span>
          </SectionHeading>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 type-label text-muted" aria-live="polite">
            <span className="font-semibold text-ink">
              {copy('lessons.library.remaining', { minutes: timeSummary.minutes })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular">{copy('lessons.library.remainingCount', { count: timeSummary.count })}</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            label={copy('lessons.library.keywordLabel')}
            value={keyword}
            placeholder={copy('lessons.library.keywordPlaceholder')}
            maxLength={100}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <SelectField
            label={copy('lessons.library.statusLabel')}
            value={status}
            entries={[
              { value: 'all', label: copy('lessons.library.statusAll') },
              { value: 'saved', label: copy('lessons.library.statusSaved') },
              { value: 'quizzed', label: copy('lessons.library.statusQuizzed') },
            ]}
            onValueChange={(next) => setStatus(next as LessonStatusFilter)}
          />
          <SelectField
            label={copy('lessons.library.topicLabel')}
            value={effectiveTopic}
            entries={[
              { value: 'all', label: copy('lessons.library.topicAll') },
              ...topics.map((item) => ({ value: item, label: item })),
            ]}
            onValueChange={setTopic}
          />
          <SelectField
            label={copy('lessons.library.budgetLabel')}
            value={budget}
            entries={BUDGET_OPTIONS.map((option) => ({ value: option.value, label: copy(option.labelKey) }))}
            onValueChange={setBudget}
          />
          <SelectField
            label={copy('lessons.library.sortLabel')}
            value={sort}
            entries={[
              { value: 'number', label: copy('lessons.library.sortNumber') },
              { value: 'shortest', label: copy('lessons.library.sortShortest') },
              { value: 'longest', label: copy('lessons.library.sortLongest') },
            ]}
            onValueChange={(next) => setSort(next as LessonSort)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="type-label m-0 text-muted tabular">
            {copy('lessons.library.showing', { shown: filtered.length, total: lessons.length })}
          </p>
          {hasFilters && filtered.length > 0 ? (
            <Button variant="link" onClick={clearFilters}>
              {copy('lessons.library.clear')}
            </Button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          heading={copy('lessons.library.noneHeading')}
          body={copy('lessons.library.noneBody')}
          actions={
            <Button variant="secondary" onClick={clearFilters}>
              {copy('lessons.library.clear')}
            </Button>
          }
        />
      ) : grouped ? (
        <div className="flex flex-col gap-8">
          {grouped.sections.map((section, index) => {
            const headingId = `course-section-${index}`;
            return (
              <section
                key={section.key}
                aria-labelledby={headingId}
                className="flex flex-col gap-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="type-label m-0 text-muted">
                    {copy('lessons.library.sectionHeading', { number: section.sectionNumber })}
                  </p>
                  <h3 id={headingId} className="type-h1 m-0 break-words text-[22px]">
                    {section.sectionTitle}
                  </h3>
                </div>
                {section.overview ? (
                  <LessonRow
                    workspaceId={workspaceId}
                    lesson={section.overview}
                    onDelete={onDelete}
                    variant="overview"
                  />
                ) : null}
                {section.subsections.length > 0 ? (
                  <div className="flex flex-col gap-4 border-l-2 border-line pl-3 md:pl-4">
                    {section.subsections.map((lesson) => (
                      <LessonRow
                        key={lesson.id}
                        workspaceId={workspaceId}
                        lesson={lesson}
                        onDelete={onDelete}
                      />
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}
          {grouped.other.length > 0 ? (
            <section aria-labelledby="other-lessons-heading" className="flex flex-col gap-3">
              <h3 id="other-lessons-heading" className="type-h1 m-0 text-[22px]">
                {copy('lessons.library.otherHeading')}
              </h3>
              <div className="grid gap-5 md:grid-cols-2">
                {grouped.other.map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    workspaceId={workspaceId}
                    lesson={lesson}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((lesson) => (
            <LessonRow key={lesson.id} workspaceId={workspaceId} lesson={lesson} onDelete={onDelete} />
          ))}
        </div>
      )}
    </section>
  );
}

function LessonRow({
  workspaceId,
  lesson,
  onDelete,
  variant = 'default',
}: {
  workspaceId: string;
  lesson: LessonSummary;
  onDelete: (lesson: LessonSummary) => void;
  variant?: 'default' | 'overview';
}) {
  const quizzed = lesson.status === 'quizzed';
  const course = lesson.course;
  const udemyTitle =
    course?.role === 'subsection' && course.subsectionNumber !== null && course.subsectionTitle
      ? course.subsectionTitle
      : null;
  const displayTitle = udemyTitle ?? lesson.title;
  const generatedTitle =
    udemyTitle && udemyTitle !== lesson.title ? lesson.title : null;
  return (
    <article
      className={
        variant === 'overview'
          ? 'card card-interactive group relative flex min-w-0 flex-col gap-3 border-accent/35 p-5'
          : 'card card-interactive group relative flex min-w-0 flex-col gap-3 p-5'
      }
    >
      <Link
        to={`/w/${workspaceId}/lessons/${lesson.id}`}
        className="flex min-w-0 flex-col gap-3 after:absolute after:inset-0 after:rounded-[var(--radius-md)] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
        aria-label={`${lesson.numberPadded} ${displayTitle}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="type-mono inline-flex items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-ink">
            {lesson.numberPadded}
          </span>
          <div className="flex items-center gap-2">
            <StatusChip
              tone={quizzed ? 'success' : 'info'}
              icon={quizzed ? CheckCircle2 : BookOpen}
              label={quizzed ? LABEL.quizzedStatus : LABEL.savedStatus}
            />
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-fill text-muted transition-colors group-hover:bg-accent-soft group-hover:text-ink">
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </div>
        {course?.role === 'overview' ? (
          <p className="type-label m-0 text-muted">
            {copy('lessons.library.sectionOverview', { number: course.sectionNumber })}
          </p>
        ) : null}
        {course?.role === 'subsection' && course.subsectionNumber !== null ? (
          <p className="type-label m-0 break-words text-muted">
            {copy('lessons.library.subsectionLabel', {
              section: course.sectionNumber,
              number: course.subsectionNumber,
            })}
          </p>
        ) : null}
        <h2 className="type-h1 m-0 line-clamp-2 text-[20px] [overflow-wrap:anywhere]">{displayTitle}</h2>
        {generatedTitle ? (
          <p className="type-label m-0 break-words text-muted">
            {copy('lessons.library.generatedTitle', { title: generatedTitle })}
          </p>
        ) : null}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 type-label text-muted">
          {lesson.topicTag ? <span className="break-words">{lesson.topicTag}</span> : null}
          {lesson.topicTag ? <span aria-hidden="true">·</span> : null}
          <span className="inline-flex items-center gap-1 tabular">
            <Clock size={13} strokeWidth={2} aria-hidden="true" />
            {copy('lessons.estimatedTime', { minutes: lesson.estimatedMinutes })}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular">{formatDate(lesson.mtimeIso)}</span>
        </div>
        <Button
          variant="subtle-danger"
          onClick={() => onDelete(lesson)}
          aria-label={copy('lessons.action.deleteNamed', {
            numberPadded: lesson.numberPadded,
            title: lesson.title,
          })}
          className="relative z-10 min-h-[32px] shrink-0 px-2.5 py-1 text-[13px]"
        >
          <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
          {copy('lessons.action.delete')}
        </Button>
      </div>
    </article>
  );
}
