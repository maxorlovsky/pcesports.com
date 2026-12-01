import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { type Release, type Standing } from './compare.ts';

export function invitationReleases(repo: string, since: string): Release[] {
  const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { stdio: 'pipe', encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  const paths = git('ls-tree', '-r', '--name-only', 'HEAD', 'invitation').trim().split('\n');
  const present = new Set(paths);
  const cells = (md: string) => md.split('\n').filter((line) => /^\|\s*\d+\s*\|/.test(line)).map((line) => line.split('|').slice(1, -1).map((c) => c.trim()));
  return paths.flatMap((file) => {
    const date = file.match(/\/standings_global_(\d{4}_\d{2}_\d{2})\.md$/)?.[1];
    if (!date || date.replaceAll('_', '-') < since) return [];
    const folder = posix.dirname(file);
    const details = `${folder}/details/${date}`;
    const [commit, stamp] = git('log', '-1', '--format=%H %ct', 'HEAD', '--', file, details).trim().split(' ');
    const teams: Standing[] = cells(git('show', `HEAD:${file}`)).map((c) => {
      const ref = c[4]?.match(/\(([^)]+)\)/)?.[1];
      const path = ref ? posix.join(folder, ref) : '';
      return { rank: Number(c[0]), points: Number(c[1]), name: c[2]!, players: c[3]!.toLowerCase().split(',').map((s) => s.trim()), path: path.startsWith(details + '/') && present.has(path) ? path : '', matches: [] };
    });
    const linked = teams.filter((t) => t.path);
    const out = execFileSync('git', ['-C', repo, 'cat-file', '--batch'], { stdio: 'pipe', input: linked.map((t) => `HEAD:${t.path}\n`).join(''), maxBuffer: 128 * 1024 * 1024 });
    let offset = 0;
    let newest = '';
    for (const team of linked) {
      const end = out.indexOf(10, offset);
      const size = Number(out.subarray(offset, end).toString().split(' ')[2]);
      if (!Number.isSafeInteger(size)) throw new Error(`Unreadable Valve file ${team.path}`);
      team.matches = cells(out.subarray(end + 1, end + 1 + size).toString()).filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c[2]!))
        .map((c) => ({ date: c[2]!, opponent: c[3]!.toLowerCase() }));
      for (const m of team.matches) if (m.date > newest) newest = m.date;
      offset = end + size + 2;
    }
    const day = date.replaceAll('_', '-');
    return [{ date: day, modified: Number(stamp) * 1000, commit: commit!, teams, valid: !!newest && newest <= day }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}
