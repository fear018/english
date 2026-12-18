import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { GrammarPage } from './features/grammar/GrammarPage';
import { StoriesPage } from './features/stories/StoriesPage';
import { StoryReaderPage } from './features/stories/StoryReaderPage';
import { VerbsPage } from './features/verbs/VerbsPage';
import { NotFoundPage } from './pages/placeholders';

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Navigate to="/storytelling" replace /> },
        { path: 'stories', element: <StoriesPage key="everyday" collection="everyday" /> },
        { path: 'stories/:storyId', element: <StoryReaderPage /> },
        {
          path: 'storytelling',
          element: <StoriesPage key="storytelling" collection="storytelling" />,
        },
        { path: 'storytelling/:storyId', element: <StoryReaderPage /> },
        // Old links: the IT stories are part of Stories now.
        { path: 'it-stories', element: <Navigate to="/stories" replace /> },
        { path: 'it-stories/:storyId', element: <StoryReaderPage /> },
        { path: 'verbs', element: <VerbsPage /> },
        { path: 'grammar', element: <GrammarPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
);
