import node from '@astrojs/node';

// Without sessions, Astro does not write to the file system.
export default { output: 'server', session: false, adapter: node({ mode: 'standalone' }) };
