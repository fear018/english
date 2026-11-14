import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { SettingsPage } from './features/settings/SettingsPage';
import {
  NotFoundPage,
  PracticePage,
  ProgressPage,
  ReviewPage,
  TodayPage,
  VlogPage,
} from './pages/placeholders';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'vlog', element: <VlogPage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
