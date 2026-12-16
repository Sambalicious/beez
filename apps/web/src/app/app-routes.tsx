import { Link, Route, Routes } from 'react-router-dom';
import { copy } from '../shared/copy/copy';
import { Button } from '../shared/ui/button';
import { EmptyState, PageHeading } from '../shared/ui/states';
import { HubPage } from '../features/workspaces/ui/hub-page';
import { TodayPage } from '../features/today/ui/today-page';
import { QuizPage } from '../features/quiz/ui/quiz-page';
import { LessonsPage } from '../features/lessons/ui/lessons-page';
import { LessonReaderPage } from '../features/lessons/ui/lesson-reader-page';
import { ReferencePage } from '../features/lessons/ui/reference-page';
import { ProgressPage } from '../features/dashboard/ui/progress-page';
import { FilesPage } from '../features/files/ui/files-page';
import { SettingsPage } from '../features/ai/ui/settings-page';
import { AppShell } from './shell/app-shell';

function NotFoundPage() {
  return (
    <div>
      <PageHeading>{copy('dashboard.header.title')}</PageHeading>
      <EmptyState
        heading="Page not found"
        body="That route does not exist. Return to Workspaces to keep going."
        actions={
          <Button render={<Link to="/" />}>{copy('shell.nav.workspaces')}</Button>
        }
      />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HubPage />} />
        <Route path="/w/:workspaceId/today" element={<TodayPage />} />
        <Route path="/w/:workspaceId/lessons" element={<LessonsPage />} />
        <Route path="/w/:workspaceId/lessons/:lessonId" element={<LessonReaderPage />} />
        <Route path="/w/:workspaceId/progress" element={<ProgressPage />} />
        <Route path="/w/:workspaceId/files" element={<FilesPage />} />
        <Route path="/w/:workspaceId/reference/*" element={<ReferencePage />} />
        <Route path="/w/:workspaceId/quiz/:quizId" element={<QuizPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
