import type { Preview } from '@storybook/react-vite';
import type { Decorator } from '@storybook/react-vite';
import '../src/renderer/src/index.css';
import { THEMES } from '../src/renderer/src/lib/themes';

const withTheme: Decorator = (Story, context) => {
  const themeId = (context.globals.theme as string) ?? THEMES[0].id;
  document.documentElement.dataset.theme = themeId;
  return <Story />;
};

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: 'todo',
    },
  },

  globalTypes: {
    theme: {
      description: 'Application color theme',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        items: THEMES.map((theme) => ({
          value: theme.id,
          title: theme.name,
        })),
        dynamicTitle: true,
      },
    },
  },

  initialGlobals: {
    theme: THEMES[0].id,
  },

  decorators: [withTheme],
};

export default preview;
