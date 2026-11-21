import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface BuiltinTemplate {
  name: string;
  filename: string;
  content: string;
}

/** 組込みテンプレート一覧 */
export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    name: 'プラン',
    filename: 'plan.md',
    content: readFileSync(join(__dirname, 'plan.md'), 'utf-8'),
  },
  {
    name: 'バグ報告',
    filename: 'bug_report.md',
    content: readFileSync(join(__dirname, 'bug_report.md'), 'utf-8'),
  },
];

/** 名前で組込みテンプレートを検索する */
export function getBuiltinTemplate(
  filename: string,
): BuiltinTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.filename === filename);
}
