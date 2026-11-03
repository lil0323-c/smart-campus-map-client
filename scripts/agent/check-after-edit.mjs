#!/usr/bin/env node
// Stop 门禁：本回合有代码改动时，回合结束前必须通过 lint / typecheck / check:design
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const flag = join(tmpdir(), 'campus-edited.flag');
if (!existsSync(flag)) process.exit(0);

const checks = [['pnpm', ['lint']], ['pnpm', ['typecheck']], ['pnpm', ['check:design']]];
for (const [cmd, args] of checks) {
  try {
    execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) {
    console.error(`[check-after-edit] ${cmd} ${args.join(' ')} 未通过：\n${e.stdout ?? ''}${e.stderr ?? ''}`);
    process.exit(2);
  }
}
rmSync(flag, { force: true });
process.exit(0);
