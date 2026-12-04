import { runDbCheck } from './db-check.ts';

function parseArg(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1 || index + 1 >= args.length) {
    return undefined;
  }
  return args[index + 1];
}

async function main() {
  const [, , command = 'check', ...rest] = process.argv;
  const targetEnv = parseArg(rest, '--env');

  if (command === 'check') {
    const result = await runDbCheck(process.cwd(), targetEnv);
    console.log(result.markdown);
    process.exit(result.status === 'connected' ? 0 : 1);
  }

  console.error(`Unknown db-ops command: ${command}`);
  console.error('Usage: node --import tsx agentwork/db-ops/cli.ts check [--env dev|stg|prd]');
  process.exit(1);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`db-ops error: ${message}`);
  process.exit(1);
});
