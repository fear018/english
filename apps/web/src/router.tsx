import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { GrammarPage } from './features/grammar/GrammarPage';
import { StoriesPage } from './features/stories/StoriesPage';
import { StoryReaderPage } from './features/stories/StoryReaderPage';
import { VerbsPage } from './features/verbs/VerbsPage';
import { WordsPage } from './features/words/WordsPage';
import { NotFoundPage } from './pages/placeholders';

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Navigate to="/stories" replace /> },
        { path: 'stories', element: <StoriesPage key="everyday" collection="everyday" /> },
        { path: 'stories/:storyId', element: <StoryReaderPage /> },
        {
          path: 'storytelling',
          element: <StoriesPage key="storytelling" collection="storytelling" />,
        },
        { path: 'storytelling/:storyId', element: <StoryReaderPage /> },
        { path: 'it-stories', element: <StoriesPage key="it" collection="it" /> },
        { path: 'it-stories/:storyId', element: <StoryReaderPage /> },
        { path: 'words', element: <WordsPage /> },
        { path: 'verbs', element: <VerbsPage /> },
        { path: 'grammar', element: <GrammarPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
);
