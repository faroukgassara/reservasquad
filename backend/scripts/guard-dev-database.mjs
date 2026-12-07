/**
 * Refuses commands that wipe or invent data unless the target database is clearly a development
 * one: on this machine, or the host named in DEV_DATABASE_HOST (your own database branch).
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const withoutPooler = (host) => host.trim().toLowerCase().replace('-pooler', '');

export function assertDevDatabase(url, what, env = process.env) {
    const host = withoutPooler(new URL(String(url).replace(/^postgres(ql)?:/, 'http:')).hostname);
    if (LOCAL_HOSTS.has(host)) return;
    if (env.DEV_DATABASE_HOST && withoutPooler(env.DEV_DATABASE_HOST) === host) return;
    throw new Error(
        `Refused: ${what} would change the database on ${host}, which is not marked as a development database. ` +
            'Use your own database (see "Development database" in backend/README.md) and set DEV_DATABASE_HOST to its host.',
    );
}

/** "migrate dev", "migrate reset" or "db push", if the Prisma CLI was called with one. */
export function destructivePrismaCommand(argv = process.argv) {
    for (let i = 0; i < argv.length - 1; i += 1) {
        const command = `${argv[i]} ${argv[i + 1]}`;
        if (['migrate dev', 'migrate reset', 'db push'].includes(command)) return command;
    }
    return null;
}
