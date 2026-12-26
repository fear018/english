import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/*
 * Vite loads vite.config.ts without the `source` condition, so a value import of @engt/shared
 * (directly or through a module the config imports) needs packages/shared/dist, which a clean
 * checkout and the Pages workflow do not have: the build then fails only in CI. Type imports are
 * fine, they are erased. `pnpm check:clean-build` runs the real build on a clean checkout.
 */

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Module specifiers a file imports or re-exports at run time (type-only ones left out). */
function valueImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  const specifiers: string[] = [];
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const onlyTypes =
        clause !== undefined &&
        (clause.isTypeOnly ||
          (clause.name === undefined &&
            bindings !== undefined &&
            ts.isNamedImports(bindings) &&
            bindings.elements.length > 0 &&
            bindings.elements.every((e) => e.isTypeOnly)));
      if (!onlyTypes) specifiers.push(node.moduleSpecifier.text);
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.exportClause;
      const onlyTypes =
        node.isTypeOnly ||
        (clause !== undefined &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((e) => e.isTypeOnly));
      if (!onlyTypes) specifiers.push(node.moduleSpecifier.text);
    }
  }
  return specifiers;
}

function resolveRelative(from: string, specifier: string): string {
  const base = join(dirname(from), specifier);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')];
  const found = candidates.find((c) => existsSync(c) && c.match(/\.tsx?$/));
  if (!found) throw new Error(`cannot resolve ${specifier} from ${from}`);
  return found;
}

/** Every workspace package (@engt/…) reached at run time from a file, with the path to it. */
function workspaceValueImports(entry: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const visit = (file: string, chain: string[]): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const specifier of valueImports(file)) {
      if (specifier.startsWith('.')) {
        visit(resolveRelative(file, specifier), [...chain, specifier]);
      } else if (specifier.startsWith('@engt/')) {
        found.push([...chain, specifier].join(' → '));
      }
    }
  };
  visit(entry, ['vite.config.ts']);
  return found;
}

describe('vite.config.ts', () => {
  it('reaches no workspace package at run time, so a clean checkout can load it', () => {
    expect(workspaceValueImports(join(WEB_ROOT, 'vite.config.ts'))).toEqual([]);
  });

  it('would catch a value import of @engt/shared in a module it uses', () => {
    expect(valueImports(join(WEB_ROOT, 'src/features/stories/path.ts'))).toContain('@engt/shared');
    expect(valueImports(join(WEB_ROOT, 'src/features/stories/collection.ts'))).toEqual([]);
  });
});
