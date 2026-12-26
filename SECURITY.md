# Security Policy

## Report a vulnerability

Please **don't open a public issue**. [Report it privately on GitHub](https://github.com/rehansheikh/distill-studio/security/advisories/new) instead.

Include what an attacker could do, the steps to reproduce it, and the version or commit you tested. Never include real API keys.

You can expect a first reply within 3 days and an assessment within 10. Once a fix is released, the advisory is published and credits you, unless you'd rather stay anonymous.

## Supported versions

Only the latest release and the `main` branch get security fixes.

## What counts

**In scope**
- Leaking or spending a site owner's API keys
- Running code through a project file, a custom SVG, or an AI reply
- Reaching files or internal network addresses through the API routes
- Other websites calling a studio that runs on someone's computer

**Out of scope**
- Getting past the free-use limits. They are kept in memory and are only a courtesy; site owners should set a spending limit with their provider.
- Problems in Microsoft, Groq, OpenRouter, ElevenLabs, or other services themselves
- Reports from a scanner that don't show a real impact
