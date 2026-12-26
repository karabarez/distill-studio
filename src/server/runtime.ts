/** Next.js replaces `process.env.NEXT_PUBLIC_*` at build time, but not a name held in a variable. */
const readAtRuntime = (name: string) => process.env[name];

/** Whether this server is a public deployment, where its own keys and tools are not for visitors. */
export const isHosted = () =>
  Boolean(process.env.VERCEL) ||
  process.env.NEXT_PUBLIC_RUNTIME_MODE === 'vercel' ||
  readAtRuntime('NEXT_PUBLIC_RUNTIME_MODE') === 'vercel';
