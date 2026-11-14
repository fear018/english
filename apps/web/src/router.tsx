import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { PracticePage } from './features/practice/PracticePage';
import { PracticeSessionPage } from './features/practice/PracticeSessionPage';
import { SessionReportPage } from './features/report/SessionReportPage';
import { ReviewPage } from './features/review/ReviewPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { NotFoundPage, ProgressPage, TodayPage, VlogPage } from './pages/placeholders';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'practice/:sessionId', element: <PracticeSessionPage /> },
      { path: 'sessions/:sessionId', element: <SessionReportPage /> },
      { path: 'vlog', element: <VlogPage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
