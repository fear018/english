import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { GrammarPage } from './features/grammar/GrammarPage';
import { PracticeSessionPage } from './features/practice/PracticeSessionPage';
import { SessionReportPage } from './features/report/SessionReportPage';
import { StoriesPage } from './features/stories/StoriesPage';
import { StoryReaderPage } from './features/stories/StoryReaderPage';
import { WordsPage } from './features/words/WordsPage';
import { NotFoundPage } from './pages/placeholders';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/stories" replace /> },
      { path: 'stories', element: <StoriesPage /> },
      { path: 'stories/:storyId', element: <StoryReaderPage /> },
      { path: 'words', element: <WordsPage /> },
      { path: 'grammar', element: <GrammarPage /> },
      /* Story retelling: the live session and its report. */
      { path: 'practice/:sessionId', element: <PracticeSessionPage /> },
      { path: 'sessions/:sessionId', element: <SessionReportPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
