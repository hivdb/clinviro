import fs from 'node:fs';
import path from 'node:path';

const THEME_DIR = path.join(import.meta.dirname, 'src/theme');
const STYLE = /\/@hivdb\/([^/]+)\/dist\/(?:(.+)\/)?style\.module\.scss$/;

/** The style of ClinViro for a component of `@hivdb`, if there is one. */
function findStyle(source, importer) {
  const match = path.posix.join(
    path.posix.dirname(importer.replace(/\\/g, '/')), source
  ).match(STYLE);
  if (match) {
    const file = path.join(
      THEME_DIR, match[1], `${match[2] || 'index'}.module.scss`
    );
    return fs.existsSync(file) ? file : null;
  }
  return null;
}

/** The file of ClinViro that a file of `@hivdb` gets for an import. */
function findReplacement(source, importer) {
  if (!importer?.includes('/@hivdb/')) {
    return null;
  }
  if (source.endsWith('/style.module.scss')) {
    return findStyle(source, importer);
  }
  if (source === 'react-datepicker/dist/react-datepicker.css') {
    return path.join(THEME_DIR, 'react-datepicker.scss');
  }
  if (source.startsWith('@react-icons/all-files/')) {
    return path.join(THEME_DIR, 'icons.jsx');
  }
  return null;
}

/**
 * ClinViro has its own look. The components of the `@hivdb` packages are used
 * as they are, but get the styles in `src/theme` in place of their own:
 *
 * - `theme/ui/button.module.scss` replaces the style of `@hivdb/ui/button`,
 * - `theme/forms/index.module.scss` the one of `@hivdb/forms`,
 * - `theme/react-datepicker.scss` the one of the calendar,
 * - `theme/icons.jsx` has the icons.
 */
export default function theme() {
  return {
    name: 'clinviro-theme',
    enforce: 'pre',
    config: () => ({
      // The development server bundles the packages first, without the plugins
      optimizeDeps: {
        rolldownOptions: {
          plugins: [{
            name: 'clinviro-theme-deps',
            resolveId(source, importer) {
              const id = findReplacement(source, importer);
              return id && {id, external: 'absolute'};
            }
          }]
        }
      }
    }),
    resolveId: findReplacement
  };
}
