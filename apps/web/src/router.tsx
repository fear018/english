import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { KnowledgePage } from './features/knowledge/KnowledgePage';
import { PracticePage } from './features/practice/PracticePage';
import { PracticeSessionPage } from './features/practice/PracticeSessionPage';
import { SessionReportPage } from './features/report/SessionReportPage';
import { ReviewPage } from './features/review/ReviewPage';
import { StoriesPage } from './features/stories/StoriesPage';
import { StoryReaderPage } from './features/stories/StoryReaderPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { VlogDetailPage } from './features/vlog/VlogDetailPage';
import { VlogOutlinePage } from './features/vlog/VlogOutlinePage';
import { VlogPage } from './features/vlog/VlogPage';
import { VlogPrepPage } from './features/vlog/VlogPrepPage';
import { VlogRecordPage } from './features/vlog/VlogRecordPage';
import { ProgressPage } from './features/progress/ProgressPage';
import { TodayPage } from './features/today/TodayPage';
import { NotFoundPage } from './pages/placeholders';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'practice/:sessionId', element: <PracticeSessionPage /> },
      { path: 'stories', element: <StoriesPage /> },
      { path: 'stories/:storyId', element: <StoryReaderPage /> },
      { path: 'sessions/:sessionId', element: <SessionReportPage /> },
      { path: 'vlog', element: <VlogPage /> },
      { path: 'vlog/prep/:sessionId', element: <VlogPrepPage /> },
      { path: 'vlog/outline/:prepSessionId', element: <VlogOutlinePage /> },
      { path: 'vlog/record/:sessionId', element: <VlogRecordPage /> },
      { path: 'vlog/:sessionId', element: <VlogDetailPage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'knowledge', element: <KnowledgePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
