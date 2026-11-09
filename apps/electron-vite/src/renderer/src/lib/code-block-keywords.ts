import {
  snippetCompletion,
  type Completion,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

import { fencedCodeAt } from './code-block-completion';
import { resolveCodeLanguage } from './code-language';

interface SnippetSpec {
  label: string;
  template: string;
  detail?: string;
}

interface LanguageSpec {
  trigger?: RegExp;
  keywords?: readonly string[];
  types?: readonly string[];
  constants?: readonly string[];
  snippets?: readonly SnippetSpec[];
}

interface CompiledSpec {
  trigger: RegExp;
  options: Completion[];
}

const DEFAULT_TRIGGER = /[A-Za-z_$][\w$]*$/;
const NON_CODE_NODE = /comment|string|regexp/i;

const JAVA_KEYWORDS = [
  'abstract',
  'assert',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'else',
  'enum',
  'extends',
  'final',
  'finally',
  'for',
  'goto',
  'if',
  'implements',
  'import',
  'instanceof',
  'interface',
  'native',
  'new',
  'package',
  'private',
  'protected',
  'public',
  'record',
  'return',
  'sealed',
  'static',
  'strictfp',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'try',
  'var',
  'volatile',
  'while',
  'yield',
];

const JAVA_TYPES = [
  'boolean',
  'byte',
  'char',
  'double',
  'float',
  'int',
  'long',
  'short',
  'void',
  'String',
  'Object',
  'Integer',
  'Long',
  'Double',
  'Boolean',
  'List',
  'Map',
  'Set',
  'Optional',
  'Stream',
];

const RUST_KEYWORDS = [
  'as',
  'async',
  'await',
  'break',
  'const',
  'continue',
  'crate',
  'dyn',
  'else',
  'enum',
  'extern',
  'false',
  'fn',
  'for',
  'if',
  'impl',
  'in',
  'let',
  'loop',
  'match',
  'mod',
  'move',
  'mut',
  'pub',
  'ref',
  'return',
  'self',
  'Self',
  'static',
  'struct',
  'super',
  'trait',
  'true',
  'type',
  'unsafe',
  'use',
  'where',
  'while',
  'yield',
];

const RUST_TYPES = [
  'bool',
  'char',
  'str',
  'String',
  'i8',
  'i16',
  'i32',
  'i64',
  'i128',
  'isize',
  'u8',
  'u16',
  'u32',
  'u64',
  'u128',
  'usize',
  'f32',
  'f64',
  'Vec',
  'Option',
  'Result',
  'Box',
  'Rc',
  'Arc',
  'HashMap',
  'HashSet',
];

const C_KEYWORDS = [
  'auto',
  'break',
  'case',
  'char',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extern',
  'float',
  'for',
  'goto',
  'if',
  'inline',
  'int',
  'long',
  'register',
  'restrict',
  'return',
  'short',
  'signed',
  'sizeof',
  'static',
  'struct',
  'switch',
  'typedef',
  'union',
  'unsigned',
  'void',
  'volatile',
  'while',
];

const C_TYPES = [
  'bool',
  'size_t',
  'ssize_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'int64_t',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'uint64_t',
  'FILE',
];

const CPP_KEYWORDS = [
  ...C_KEYWORDS,
  'alignas',
  'alignof',
  'and',
  'and_eq',
  'asm',
  'bitand',
  'bitor',
  'bool',
  'catch',
  'class',
  'compl',
  'concept',
  'constexpr',
  'const_cast',
  'co_await',
  'co_return',
  'co_yield',
  'decltype',
  'delete',
  'dynamic_cast',
  'explicit',
  'export',
  'false',
  'final',
  'friend',
  'mutable',
  'namespace',
  'new',
  'noexcept',
  'not',
  'not_eq',
  'nullptr',
  'operator',
  'or',
  'or_eq',
  'override',
  'private',
  'protected',
  'public',
  'reinterpret_cast',
  'requires',
  'static_assert',
  'static_cast',
  'template',
  'this',
  'throw',
  'true',
  'try',
  'typeid',
  'typename',
  'using',
  'virtual',
  'wchar_t',
  'xor',
  'xor_eq',
];

const CPP_TYPES = [
  'std::string',
  'std::vector',
  'std::map',
  'std::set',
  'std::unique_ptr',
  'std::shared_ptr',
  'size_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'int64_t',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'uint64_t',
];

const PHP_KEYWORDS = [
  'abstract',
  'and',
  'array',
  'as',
  'break',
  'callable',
  'case',
  'catch',
  'class',
  'clone',
  'const',
  'continue',
  'declare',
  'default',
  'do',
  'echo',
  'else',
  'elseif',
  'empty',
  'enddeclare',
  'endfor',
  'endforeach',
  'endif',
  'endswitch',
  'endwhile',
  'enum',
  'eval',
  'exit',
  'extends',
  'final',
  'finally',
  'fn',
  'for',
  'foreach',
  'function',
  'global',
  'goto',
  'if',
  'implements',
  'include',
  'include_once',
  'instanceof',
  'insteadof',
  'interface',
  'isset',
  'list',
  'match',
  'namespace',
  'new',
  'or',
  'print',
  'private',
  'protected',
  'public',
  'readonly',
  'require',
  'require_once',
  'return',
  'static',
  'switch',
  'throw',
  'trait',
  'try',
  'unset',
  'use',
  'var',
  'while',
  'xor',
  'yield',
];

const PHP_TYPES = [
  'bool',
  'int',
  'float',
  'string',
  'array',
  'object',
  'mixed',
  'void',
  'never',
  'self',
  'parent',
  'iterable',
  'callable',
];

const SWIFT_KEYWORDS = [
  'actor',
  'any',
  'as',
  'associatedtype',
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'continue',
  'default',
  'defer',
  'deinit',
  'do',
  'else',
  'enum',
  'extension',
  'fallthrough',
  'false',
  'fileprivate',
  'for',
  'func',
  'guard',
  'if',
  'import',
  'in',
  'init',
  'inout',
  'internal',
  'is',
  'let',
  'nil',
  'open',
  'operator',
  'private',
  'protocol',
  'public',
  'repeat',
  'rethrows',
  'return',
  'self',
  'Self',
  'some',
  'static',
  'struct',
  'subscript',
  'super',
  'switch',
  'throw',
  'throws',
  'true',
  'try',
  'typealias',
  'var',
  'where',
  'while',
];

const SWIFT_TYPES = [
  'Any',
  'AnyObject',
  'Array',
  'Bool',
  'Dictionary',
  'Double',
  'Float',
  'Int',
  'Optional',
  'Result',
  'Set',
  'String',
  'Void',
];

const GRAPHQL_KEYWORDS = [
  'query',
  'mutation',
  'subscription',
  'fragment',
  'on',
  'type',
  'interface',
  'union',
  'enum',
  'input',
  'scalar',
  'schema',
  'extend',
  'directive',
  'implements',
  'repeatable',
  'true',
  'false',
  'null',
];

const MERMAID_KEYWORDS = [
  'graph',
  'flowchart',
  'sequenceDiagram',
  'classDiagram',
  'stateDiagram-v2',
  'erDiagram',
  'gantt',
  'pie',
  'journey',
  'gitGraph',
  'mindmap',
  'timeline',
  'quadrantChart',
  'participant',
  'actor',
  'subgraph',
  'end',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'note',
  'click',
  'style',
  'classDef',
  'linkStyle',
];

const DOCKER_KEYWORDS = [
  'ADD',
  'ARG',
  'AS',
  'CMD',
  'COPY',
  'ENTRYPOINT',
  'ENV',
  'EXPOSE',
  'FROM',
  'HEALTHCHECK',
  'LABEL',
  'MAINTAINER',
  'ONBUILD',
  'RUN',
  'SHELL',
  'STOPSIGNAL',
  'USER',
  'VOLUME',
  'WORKDIR',
];

const LATEX_KEYWORDS = [
  '\\begin',
  '\\end',
  '\\section',
  '\\subsection',
  '\\subsubsection',
  '\\paragraph',
  '\\label',
  '\\ref',
  '\\eqref',
  '\\cite',
  '\\footnote',
  '\\textbf',
  '\\textit',
  '\\emph',
  '\\item',
  '\\includegraphics',
  '\\caption',
  '\\centering',
  '\\maketitle',
  '\\tableofcontents',
  '\\newpage',
  '\\clearpage',
  '\\frac',
  '\\sqrt',
  '\\sum',
  '\\int',
  '\\alpha',
  '\\beta',
  '\\gamma',
  '\\delta',
  '\\pi',
  '\\infty',
];

const JSON_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: '{...}',
    template: '{\n\t"${key}": ${value}\n}',
    detail: 'object',
  },
  {
    label: '[...]',
    template: '[\n\t${value}\n]',
    detail: 'array',
  },
];

const YAML_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'key: value',
    template: '${key}: ${value}',
    detail: 'mapping',
  },
  {
    label: '- item',
    template: '- ${item}',
    detail: 'sequence',
  },
  {
    label: 'key: list',
    template: '${key}:\n  - ${item}',
    detail: 'nested sequence',
  },
  {
    label: '---',
    template: '---\n${}',
    detail: 'document start',
  },
];

const TOML_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'key = value',
    template: '${key} = ${value}',
    detail: 'key/value',
  },
  {
    label: '[table]',
    template: '[${table}]',
    detail: 'table',
  },
  {
    label: '[[array]]',
    template: '[[${array}]]',
    detail: 'array of tables',
  },
];

const JAVA_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'public class',
    template: 'public class ${Name} {\n\t${}\n}',
    detail: 'class declaration',
  },
  {
    label: 'public static void main',
    template: 'public static void main(String[] args) {\n\t${}\n}',
    detail: 'main method',
  },
  {
    label: 'for',
    template: 'for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n\t${}\n}',
    detail: 'for loop',
  },
  {
    label: 'if',
    template: 'if (${condition}) {\n\t${}\n}',
    detail: 'if statement',
  },
  {
    label: 'try',
    template: 'try {\n\t${}\n} catch (${Exception} e) {\n\t${}\n}',
    detail: 'try / catch',
  },
  {
    label: 'interface',
    template: 'interface ${Name} {\n\t${}\n}',
    detail: 'interface declaration',
  },
];

const RUST_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'fn',
    template: 'fn ${name}(${}) {\n\t${}\n}',
    detail: 'function',
  },
  {
    label: 'struct',
    template: 'struct ${Name} {\n\t${}\n}',
    detail: 'struct',
  },
  {
    label: 'enum',
    template: 'enum ${Name} {\n\t${}\n}',
    detail: 'enum',
  },
  {
    label: 'impl',
    template: 'impl ${Name} {\n\t${}\n}',
    detail: 'implementation',
  },
  {
    label: 'match',
    template: 'match ${value} {\n\t${pattern} => ${},\n}',
    detail: 'match expression',
  },
  {
    label: 'for',
    template: 'for ${item} in ${iter} {\n\t${}\n}',
    detail: 'for loop',
  },
  {
    label: 'println!',
    template: 'println!("${}");',
    detail: 'print to stdout',
  },
];

const C_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: '#include <stdio.h>',
    template: '#include <stdio.h>\n${}',
    detail: 'standard I/O',
  },
  {
    label: '#include <stdlib.h>',
    template: '#include <stdlib.h>\n${}',
    detail: 'standard library',
  },
  {
    label: 'int main',
    template: 'int main(void) {\n\t${}\n\treturn 0;\n}',
    detail: 'main function',
  },
  {
    label: 'for',
    template: 'for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n\t${}\n}',
    detail: 'for loop',
  },
  {
    label: 'if',
    template: 'if (${condition}) {\n\t${}\n}',
    detail: 'if statement',
  },
  {
    label: 'struct',
    template: 'struct ${Name} {\n\t${}\n};',
    detail: 'struct declaration',
  },
];

const CPP_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: '#include <iostream>',
    template: '#include <iostream>\n${}',
    detail: 'I/O streams',
  },
  {
    label: 'int main',
    template: 'int main() {\n\t${}\n\treturn 0;\n}',
    detail: 'main function',
  },
  {
    label: 'class',
    template: 'class ${Name} {\npublic:\n\t${}\n};',
    detail: 'class declaration',
  },
  {
    label: 'template',
    template: 'template <typename ${T}>\n${}',
    detail: 'template',
  },
  {
    label: 'std::cout',
    template: 'std::cout << ${} << std::endl;',
    detail: 'print to stdout',
  },
];

const PHP_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: '<?php',
    template: '<?php\n\n${}',
    detail: 'PHP block',
  },
  {
    label: 'function',
    template: 'function ${name}(${}) {\n\t${}\n}',
    detail: 'function',
  },
  {
    label: 'class',
    template: 'class ${Name} {\n\t${}\n}',
    detail: 'class declaration',
  },
  {
    label: 'foreach',
    template: 'foreach (${items} as ${item}) {\n\t${}\n}',
    detail: 'foreach loop',
  },
  {
    label: 'try',
    template: 'try {\n\t${}\n} catch (${Exception} $e) {\n\t${}\n}',
    detail: 'try / catch',
  },
];

const SWIFT_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'func',
    template: 'func ${name}(${}) -> ${ReturnType} {\n\t${}\n}',
    detail: 'function',
  },
  {
    label: 'struct',
    template: 'struct ${Name} {\n\t${}\n}',
    detail: 'struct',
  },
  {
    label: 'class',
    template: 'class ${Name} {\n\t${}\n}',
    detail: 'class',
  },
  {
    label: 'guard let',
    template: 'guard let ${name} = ${value} else {\n\treturn\n}',
    detail: 'guard binding',
  },
  {
    label: 'if let',
    template: 'if let ${name} = ${value} {\n\t${}\n}',
    detail: 'optional binding',
  },
  {
    label: 'switch',
    template: 'switch ${value} {\ncase ${pattern}:\n\t${}\n}',
    detail: 'switch statement',
  },
];

const GRAPHQL_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'query',
    template: 'query ${Name} {\n\t${}\n}',
    detail: 'query operation',
  },
  {
    label: 'mutation',
    template: 'mutation ${Name} {\n\t${}\n}',
    detail: 'mutation operation',
  },
  {
    label: 'fragment',
    template: 'fragment ${Name} on ${Type} {\n\t${}\n}',
    detail: 'fragment',
  },
  {
    label: 'type',
    template: 'type ${Name} {\n\t${}\n}',
    detail: 'object type',
  },
  {
    label: 'input',
    template: 'input ${Name} {\n\t${}\n}',
    detail: 'input type',
  },
  {
    label: 'enum',
    template: 'enum ${Name} {\n\t${}\n}',
    detail: 'enum type',
  },
];

const LATEX_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: '\\begin',
    template: '\\begin{${env}}\n\t${}\n\\end{${env}}',
    detail: 'environment',
  },
  {
    label: '\\section',
    template: '\\section{${title}}',
    detail: 'section',
  },
  {
    label: '\\label',
    template: '\\label{${label}}',
    detail: 'label',
  },
  {
    label: '\\ref',
    template: '\\ref{${label}}',
    detail: 'reference',
  },
  {
    label: '\\frac',
    template: '\\frac{${numerator}}{${denominator}}',
    detail: 'fraction',
  },
];

const MERMAID_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'graph TD',
    template: 'graph TD\n\t${}',
    detail: 'top-down graph',
  },
  {
    label: 'flowchart LR',
    template: 'flowchart LR\n\t${}',
    detail: 'left-to-right flowchart',
  },
  {
    label: 'sequenceDiagram',
    template: 'sequenceDiagram\n\t${}',
    detail: 'sequence diagram',
  },
  {
    label: 'classDiagram',
    template: 'classDiagram\n\t${}',
    detail: 'class diagram',
  },
  {
    label: 'erDiagram',
    template: 'erDiagram\n\t${}',
    detail: 'entity relationship diagram',
  },
  {
    label: 'gantt',
    template: 'gantt\n\t${}',
    detail: 'gantt chart',
  },
  {
    label: 'gitGraph',
    template: 'gitGraph\n\t${}',
    detail: 'git graph',
  },
  {
    label: 'participant',
    template: 'participant ${name}',
    detail: 'sequence participant',
  },
];

const DOCKER_SNIPPETS: readonly SnippetSpec[] = [
  {
    label: 'FROM',
    template: 'FROM ${image}',
    detail: 'base image',
  },
  {
    label: 'RUN',
    template: 'RUN ${command}',
    detail: 'build command',
  },
  {
    label: 'COPY',
    template: 'COPY ${src} ${dest}',
    detail: 'copy files',
  },
  {
    label: 'CMD',
    template: 'CMD ["${command}"]',
    detail: 'default command',
  },
  {
    label: 'ENTRYPOINT',
    template: 'ENTRYPOINT ["${command}"]',
    detail: 'entrypoint',
  },
  {
    label: 'WORKDIR',
    template: 'WORKDIR ${path}',
    detail: 'working directory',
  },
  {
    label: 'ENV',
    template: 'ENV ${KEY}=${value}',
    detail: 'environment variable',
  },
  {
    label: 'EXPOSE',
    template: 'EXPOSE ${port}',
    detail: 'expose port',
  },
];

const LANGUAGE_SPECS: Record<string, LanguageSpec> = {
  json: {
    trigger: /[A-Za-z]*$/,
    constants: ['true', 'false', 'null'],
    snippets: JSON_SNIPPETS,
  },
  yaml: {
    trigger: /[A-Za-z_~][\w-]*$/,
    constants: ['true', 'false', 'null', '~'],
    snippets: YAML_SNIPPETS,
  },
  toml: {
    trigger: /[A-Za-z_][\w-]*$/,
    constants: ['true', 'false'],
    snippets: TOML_SNIPPETS,
  },
  java: {
    keywords: JAVA_KEYWORDS,
    types: JAVA_TYPES,
    constants: ['true', 'false', 'null'],
    snippets: JAVA_SNIPPETS,
  },
  rust: {
    keywords: RUST_KEYWORDS,
    types: RUST_TYPES,
    constants: ['None', 'Some', 'Ok', 'Err'],
    snippets: RUST_SNIPPETS,
  },
  c: {
    trigger: /[#A-Za-z_]\w*$/,
    keywords: C_KEYWORDS,
    types: C_TYPES,
    constants: ['NULL', 'true', 'false', 'EOF'],
    snippets: C_SNIPPETS,
  },
  cpp: {
    trigger: /[#\w:]*$/,
    keywords: CPP_KEYWORDS,
    types: CPP_TYPES,
    constants: ['NULL', 'nullptr', 'true', 'false', 'EOF'],
    snippets: CPP_SNIPPETS,
  },
  php: {
    keywords: PHP_KEYWORDS,
    types: PHP_TYPES,
    constants: ['true', 'false', 'null'],
    snippets: PHP_SNIPPETS,
  },
  swift: {
    keywords: SWIFT_KEYWORDS,
    types: SWIFT_TYPES,
    constants: ['nil', 'true', 'false'],
    snippets: SWIFT_SNIPPETS,
  },
  graphql: {
    trigger: /[A-Za-z_]*$/,
    keywords: GRAPHQL_KEYWORDS,
    constants: ['true', 'false', 'null'],
    snippets: GRAPHQL_SNIPPETS,
  },
  mermaid: {
    trigger: /[\w-]*$/,
    keywords: MERMAID_KEYWORDS,
    snippets: MERMAID_SNIPPETS,
  },
  docker: {
    trigger: /[A-Za-z-]*$/,
    keywords: DOCKER_KEYWORDS,
    snippets: DOCKER_SNIPPETS,
  },
  tex: {
    trigger: /\\[A-Za-z]*$/,
    keywords: LATEX_KEYWORDS,
    snippets: LATEX_SNIPPETS,
  },
};

const compiledSpecs = new Map<string, CompiledSpec>();

function compileSpec(spec: LanguageSpec): CompiledSpec {
  const options: Completion[] = [];
  const seen = new Set<string>();

  const push = (option: Completion) => {
    if (seen.has(option.label)) return;
    seen.add(option.label);
    options.push(option);
  };

  for (const snippet of spec.snippets ?? []) {
    const completion: Completion = {
      label: snippet.label,
      type: 'text',
    };
    if (snippet.detail) completion.detail = snippet.detail;
    push(snippetCompletion(snippet.template, completion));
  }

  for (const label of spec.keywords ?? []) {
    push({ label, type: 'keyword' });
  }
  for (const label of spec.types ?? []) {
    push({ label, type: 'type' });
  }
  for (const label of spec.constants ?? []) {
    push({ label, type: 'constant' });
  }

  return {
    trigger: spec.trigger ?? DEFAULT_TRIGGER,
    options,
  };
}

function getCompiledSpec(languageId: string): CompiledSpec | null {
  const cached = compiledSpecs.get(languageId);
  if (cached) return cached;

  const spec = LANGUAGE_SPECS[languageId];
  if (!spec) return null;

  const compiled = compileSpec(spec);
  compiledSpecs.set(languageId, compiled);
  return compiled;
}

function isInNonCodeNode(state: EditorState, pos: number): boolean {
  let node: ReturnType<ReturnType<typeof syntaxTree>['resolveInner']> | null =
    syntaxTree(state).resolveInner(pos, -1);
  for (; node; node = node.parent) {
    if (NON_CODE_NODE.test(node.name)) return true;
    if (node.name === 'FencedCode' || node.name === 'CodeBlock') return false;
  }
  return false;
}

export const codeKeywordCompletionSource: CompletionSource = (context) => {
  const fence = fencedCodeAt(context.state, context.pos);
  if (!fence?.info) return null;

  const language = resolveCodeLanguage(fence.info);
  if (!language) return null;

  const spec = getCompiledSpec(language.id);
  if (!spec || spec.options.length === 0) return null;
  if (isInNonCodeNode(context.state, context.pos)) return null;

  const word = context.matchBefore(spec.trigger);
  if (!word) {
    if (!context.explicit) return null;
    return { from: context.pos, options: spec.options };
  }
  if (word.from === word.to && !context.explicit) return null;

  return { from: word.from, options: spec.options } satisfies CompletionResult;
};
