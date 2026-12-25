/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  // `next dev` would write an AGENTS.md in this folder. The one for this repo is a folder up.
  agentRules: false,
  experimental: { agentUpgrade: false },
};
