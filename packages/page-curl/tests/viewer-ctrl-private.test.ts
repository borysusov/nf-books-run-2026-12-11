import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const here = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(/\/$/, '');
const probe = `${here}/__ctrl_probe__.ts`;

// Type-checks a probe that touches `Viewer.ctrl` from outside the class and returns the TS messages.
function diagnosticsFor(source: string): string[] {
  const configPath = `${here}/../tsconfig.json`;
  const cfg = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, `${here}/..`);
  const host = ts.createCompilerHost(parsed.options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, lang, ...rest) =>
    name === probe ? ts.createSourceFile(name, source, lang) : read(name, lang, ...rest);
  const program = ts.createProgram([probe], { ...parsed.options, noEmit: true }, host);
  return ts
    .getPreEmitDiagnostics(program, program.getSourceFile(probe))
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

describe('Viewer.ctrl is private (#10)', () => {
  it('outside code cannot read or write the TurnController', () => {
    const messages = diagnosticsFor(
      [
        "import type { Viewer } from '../src/core/viewer';",
        'declare const v: Viewer;',
        'export const read = v.ctrl;',
        'export const write = () => { v.ctrl.onVertical = undefined; };',
      ].join('\n'),
    );
    expect(messages.filter((m) => /'ctrl' is private/.test(m))).toHaveLength(2);
  });

  it('the bracket access the Turn test (#285) uses still compiles', () => {
    const messages = diagnosticsFor(
      [
        "import type { Viewer } from '../src/core/viewer';",
        'declare const v: Viewer;',
        "export const c = v['ctrl'];",
      ].join('\n'),
    );
    expect(messages).toEqual([]);
  });
});
