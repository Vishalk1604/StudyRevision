// Validate content and print a short summary.
//   node scripts/check.mjs                      everything
//   node scripts/check.mjs sem-7/some-subject   one subject
//   node scripts/check.mjs sem-7/some-subject --list [module]   one line per question
import { load, TYPES } from './lib.mjs';

const args = process.argv.slice(2);
const listAt = args.indexOf('--list');
const listModule = listAt >= 0 ? Number(args[listAt + 1]) || null : undefined;
const target = args[0]?.startsWith('--') ? '' : args[0] ?? '';
const { semesters, errors } = load(target);

for (const sem of semesters) {
  for (const { slug, info, modules } of sem.subjects) {
    console.log(`${sem.id}/${slug}: ${info.name}${info.link ? ` (links to ${info.link})` : ''}`);
    for (const { number, data } of modules) {
      const counts = TYPES.map((t) => `${data.questions.filter((q) => q?.type === t).length} ${t}`).join(', ');
      console.log(`  module ${number}: ${data.questions.length} questions (${counts})`);
      if (listModule === undefined || (listModule && listModule !== number)) continue;
      console.log(`  sources: ${(data.sources ?? []).join('; ')}`);
      for (const q of data.questions) {
        console.log(`    ${q.id} | ${q.type} | ${q.topic} | ${String(q.q).replace(/\s+/g, ' ').slice(0, 90)}`);
      }
    }
  }
}
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n${errors.map((e) => `- ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('OK');
