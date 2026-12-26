import { CategoryId, DistillProject, PrimitiveType, StylePackId } from './types';

export interface CategoryBlueprint {
  id: CategoryId;
  name: string;
  shortName: string;
  tagline: string;
  benchmarkChannels: string;
  rpmRange: string;
  defaultStylePack: StylePackId;
  maxStaticSec: number;
  recommendedPrimitives: PrimitiveType[];
  aiScriptPromptHint: string;
  accentHex: string;
  createStarterProject: () => DistillProject;
}

const DEFAULT_BRAND = {
  nameLeft: 'Distill',
  nameRight: 'Studio',
  handle: '@YourChannel',
  tagline: 'Big ideas, distilled.',
  showWatermark: true,
  showCaptions: true,
};

export const CATEGORY_BLUEPRINTS: Record<CategoryId, CategoryBlueprint> = {
  psychology: {
    id: 'psychology',
    name: 'Psychology, Culture & Mental Models',
    shortName: 'Psychology & Models',
    tagline: 'Paradox hooks, live simulations, and warm editorial clarity.',
    benchmarkChannels: 'Vox · Primer · Veritasium',
    rpmRange: '$6 – $15 RPM · High Shareability',
    defaultStylePack: 'editorial-paper',
    maxStaticSec: 3.5,
    recommendedPrimitives: ['ParticleSim', 'ArticleHighlight', 'KineticStamp', 'DistilledDrop', 'LiveChart'],
    aiScriptPromptHint:
      'Write a Vox/Primer-style explainer. Open with a counter-intuitive everyday paradox in under 8 seconds. Use a live simulation or simple mental model to reveal the hidden mechanism.',
    accentHex: '#E09F1F',
    createStarterProject: () => ({
      id: 'demo-psychology-traffic',
      title: 'Why Traffic Jams Happen For Literally No Reason',
      category: 'psychology',
      stylePack: 'editorial-paper',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: 'PHANTOM',
        accentLine: 'TRAFFIC',
        bottomLine: 'EXPLAINED',
        badge: 'SIMULATION',
        variant: 'bold-left',
      },
      beats: [
        {
          id: 'b1',
          chapter: 'The Phantom Jam Paradox',
          script:
            'You have sat in a two-mile highway traffic jam, crawled to the front, and discovered absolutely nothing. No crash. No construction. Just empty road.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'ArticleHighlight',
          enterSfx: 'marker',
          props: {
            source: 'JAPANESE MATHEMATICAL SOCIETY • RING EXPERIMENT',
            date: 'CLASSIC STUDY',
            headline: 'Drivers on an empty circular track still create a standstill jam.',
            body: 'Even with zero obstacles, a tiny one-second speed dip travels backward through traffic like a shockwave, bringing cars behind it to a complete halt.',
            highlight: 'a tiny one-second speed dip',
          },
          camera: [
            { id: 'c1', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'c2', atWord: 'nothing', x: 14, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'a1', atWord: 'crawled', label: 'Sweep Highlight', type: 'highlight', sfx: 'marker' },
            { id: 'a2', atWord: 'empty', label: 'Zero Obstacles Stamp', type: 'callout', calloutText: 'ZERO CRASHES', sfx: 'tick' },
          ],
        },
        {
          id: 'b2',
          chapter: 'Watch One Brake Tap Multiply',
          script:
            'Watch what happens when forty cars drive smoothly in a circle. The instant one driver taps their brakes for a single second, a red shockwave ripples backwards forever.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ParticleSim',
          enterSfx: 'whoosh',
          props: {
            mode: 'ring-traffic',
            title: 'LIVE RING-ROAD SIMULATION',
            subtitle: '40 AGENTS • ZERO OBSTACLES',
            agentCount: 36,
            triggerWord: 'taps',
          },
          camera: [
            { id: 'c3', atMs: 0, x: 0, y: 0, zoom: 0.96 },
            { id: 'c4', atWord: 'taps', x: 0, y: -12, zoom: 1.12 },
          ],
          actions: [
            { id: 'a3', atWord: 'taps', label: 'Trigger Brake Shockwave', type: 'trigger-sim', sfx: 'sub-drop' },
            { id: 'a4', atWord: 'backwards', label: 'Shockwave Callout', type: 'callout', calloutText: 'BACKWARD WAVE', sfx: 'tick' },
          ],
        },
        {
          id: 'b3',
          chapter: 'The 1-Second Reaction Lag',
          script:
            'Humans need about one second to react. So each driver brakes slightly harder than the car ahead, turning a tiny hesitation into a complete stop ten cars back.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'LiveChart',
          enterSfx: 'tick',
          props: {
            title: 'SPEED DROP PER CAR BEHIND',
            unit: ' mph',
            chartStyle: 'line',
            points: [
              { label: 'Car 1', value: 60 },
              { label: 'Car 3', value: 48 },
              { label: 'Car 5', value: 31 },
              { label: 'Car 8', value: 12 },
              { label: 'Car 10', value: 0 },
            ],
          },
          camera: [
            { id: 'c5', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'c6', atWord: 'complete', x: 24, y: 12, zoom: 1.09 },
          ],
          actions: [
            { id: 'a5', atWord: 'slightly', label: 'Draw Drop Curve', type: 'highlight', sfx: 'tick' },
            { id: 'a6', atWord: 'complete', label: '0 MPH Callout', type: 'callout', calloutText: '0 MPH STANDSTILL', sfx: 'crack' },
          ],
        },
        {
          id: 'b4',
          chapter: 'The Distilled Takeaway',
          script:
            'Traffic jams are not caused by bad roads. They are chain reactions of human reaction time. Leave a tiny buffer, and one calm driver can literally erase a jam.',
          pauseAfterMs: 1200,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'THE DISTILLED TAKEAWAY',
            summary:
              'Traffic jams are chain reactions of human lag — leave a small buffer, and one calm driver can erase a wave.',
            ctaLabel: 'SUBSCRIBE FOR MORE MENTAL MODELS',
          },
          camera: [{ id: 'c7', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [
            { id: 'a7', atWord: 'erase', label: 'Aha Chime', type: 'highlight', sfx: 'chime' },
          ],
        },
      ],
      shorts: [
        {
          id: 's1',
          title: 'How 1 Driver Creates a 2-Mile Traffic Jam',
          beatIds: ['b2', 'b4'],
          ctaText: 'WATCH FULL BREAKDOWN ↓',
        },
      ],
      updatedAt: new Date().toISOString(),
    }),
  },

  finance: {
    id: 'finance',
    name: 'Finance, Business & Case Studies',
    shortName: 'Finance & Business',
    tagline: 'Wall Street case studies, live revenue curves, and news clippings.',
    benchmarkChannels: 'PolyMatter · ColdFusion · MagnatesMedia',
    rpmRange: '$15 – $45+ RPM · Highest Monetization',
    defaultStylePack: 'documentary-slate',
    maxStaticSec: 3.8,
    recommendedPrimitives: ['LiveChart', 'ArticleHighlight', 'NodeFlow', 'KineticStamp', 'DistilledDrop'],
    aiScriptPromptHint:
      'Write a PolyMatter/ColdFusion business case study. Open with a massive dollar figure or dramatic downfall. Walk through the financial mechanism clearly using real numbers and charts.',
    accentHex: '#EAB308',
    createStarterProject: () => ({
      id: 'demo-finance-money',
      title: 'How Banks Create Money Out of Thin Air',
      category: 'finance',
      stylePack: 'documentary-slate',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: 'FAKE',
        accentLine: 'MONEY?',
        bottomLine: '$100 → $900',
        badge: 'ECONOMICS',
        variant: 'split-evidence',
      },
      beats: [
        {
          id: 'f1',
          chapter: 'The Cash Vault Myth',
          script:
            'Most people think governments print all our money. In reality, over ninety percent of money in the economy is created digitally when banks issue loans.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'ArticleHighlight',
          enterSfx: 'marker',
          props: {
            source: 'BANK OF ENGLAND • QUARTERLY BULLETIN',
            date: 'MONETARY POLICY',
            headline: 'Commercial banks create money whenever they extend a new loan.',
            body: 'Rather than lending out vaults of cash deposited by savers, modern banks type new deposit numbers directly into existence the moment a loan is signed.',
            highlight: 'create money whenever they extend a new loan',
          },
          camera: [
            { id: 'fc1', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'fc2', atWord: 'ninety', x: 12, y: -10, zoom: 1.08 },
          ],
          actions: [
            { id: 'fa1', atWord: 'ninety', label: '90% Callout', type: 'callout', calloutText: '90%+ BANK CREATED', sfx: 'sub-drop' },
            { id: 'fa2', atWord: 'digitally', label: 'Sweep Quote', type: 'highlight', sfx: 'marker' },
          ],
        },
        {
          id: 'f2',
          chapter: 'How $100 Multiplies Into $900',
          script:
            'Deposit one hundred dollars in a bank. The bank keeps ten dollars in reserve and lends out ninety. When that ninety is spent and re-deposited, the cycle repeats.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'NodeFlow',
          enterSfx: 'whoosh',
          props: {
            title: 'FRACTIONAL RESERVE FLOW',
            nodes: [
              { label: 'YOUR DEPOSIT', sub: '$100 CASH', tone: 'accent' },
              { label: 'BANK VAULT', sub: 'KEEPS $10', tone: 'secondary' },
              { label: 'NEW LOAN', sub: 'LENDS $90', tone: 'success' },
            ],
            packetLabel: '$90',
            footnote: 'REPEATS ACROSS BANKS → UP TO $1,000 IN DEPOSITS',
          },
          camera: [
            { id: 'fc3', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'fc4', atWord: 'lends', x: 18, y: 0, zoom: 1.07 },
          ],
          actions: [
            { id: 'fa3', atWord: 'lends', label: 'Pulse Money Flow', type: 'trigger-sim', sfx: 'click' },
          ],
        },
        {
          id: 'f3',
          chapter: 'The Money Supply Curve',
          script:
            'Each round adds fresh spending power to the economy. That fuels homes, startups, and jobs — until too many dollars chase too few goods, and prices climb.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'LiveChart',
          enterSfx: 'tick',
          props: {
            title: 'TOTAL DEPOSITS FROM ONE $100 BILL',
            unit: '$',
            chartStyle: 'bar',
            points: [
              { label: 'Round 1', value: 100 },
              { label: 'Round 2', value: 190 },
              { label: 'Round 4', value: 344 },
              { label: 'Round 8', value: 570 },
              { label: 'Limit', value: 1000 },
            ],
          },
          camera: [
            { id: 'fc5', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'fc6', atWord: 'prices', x: 16, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'fa4', atWord: 'prices', label: 'Inflation Alert', type: 'callout', calloutText: 'INFLATION PRESSURE', sfx: 'sub-drop' },
          ],
        },
        {
          id: 'f4',
          chapter: 'The Bottom Line',
          script:
            'Modern money is mostly trust backed by loans. Understand credit cycles, and you immediately understand why interest rates move every market on Earth.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'CASE STUDY TAKEAWAY',
            summary:
              'Modern money is born from bank credit — which is why interest rates steer the entire global economy.',
            ctaLabel: 'SUBSCRIBE FOR FINANCE BREAKDOWNS',
          },
          camera: [{ id: 'fc7', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [],
        },
      ],
      shorts: [
        {
          id: 'fs1',
          title: 'How One $100 Bill Becomes $1,000 in the Bank',
          beatIds: ['f2', 'f3'],
          ctaText: 'FULL ECONOMICS BREAKDOWN ↓',
        },
      ],
      updatedAt: new Date().toISOString(),
    }),
  },

  tech: {
    id: 'tech',
    name: 'AI, Tech & Coding Breakdowns',
    shortName: 'AI & Tech',
    tagline: 'Snappy architecture visuals, live terminals, and zero-fluff engineering.',
    benchmarkChannels: 'Fireship · ByteByteGo · 3Blue1Brown',
    rpmRange: '$8 – $22 CPM · Huge Search Volume',
    defaultStylePack: 'fast-tech',
    maxStaticSec: 3.0,
    recommendedPrimitives: ['UIMockup', 'NodeFlow', 'MathMorph', 'KineticStamp', 'DistilledDrop'],
    aiScriptPromptHint:
      'Write a crisp Fireship/ByteByteGo tech breakdown. Zero fluff, fast pacing, concrete system architecture steps, and clear visual code or data flow.',
    accentHex: '#22D3EE',
    createStarterProject: () => ({
      id: 'demo-tech-ai',
      title: 'How AI Predicts Your Next Word in 60 Seconds',
      category: 'tech',
      stylePack: 'fast-tech',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: 'HOW AI',
        accentLine: 'THINKS',
        bottomLine: 'UNDER THE HOOD',
        badge: 'AI EXPLAINED',
        variant: 'bold-left',
      },
      beats: [
        {
          id: 't1',
          chapter: 'Not Alive — Just Fast Math',
          script:
            'When you ask an AI a question, there is no tiny brain inside the server. It is playing the fastest game of finish-my-sentence ever built.',
          pauseAfterMs: 550,
          words: [],
          primitive: 'UIMockup',
          enterSfx: 'click',
          props: {
            windowTitle: 'llm-inference.ts — TOKEN STREAM',
            prompt: '> Prompt: "The cat sat on the..."',
            lines: [
              'token_probs("mat")   -> 74.2%',
              'token_probs("sofa")  -> 14.8%',
              'token_probs("roof")  ->  6.1%',
              'next_token = sample() // "mat" ✓',
            ],
            highlightLine: 0,
          },
          camera: [
            { id: 'tc1', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'tc2', atWord: 'fastest', x: 0, y: -12, zoom: 1.09 },
          ],
          actions: [
            { id: 'ta1', atWord: 'brain', label: 'No Brain Stamp', type: 'callout', calloutText: 'NEXT-TOKEN MATH', sfx: 'glitch' },
          ],
        },
        {
          id: 't2',
          chapter: 'From Words to Numbers',
          script:
            'First, your sentence is chopped into numbered tokens. Those numbers flow through billions of tuned volume knobs called weights inside a neural network.',
          pauseAfterMs: 600,
          words: [],
          primitive: 'NodeFlow',
          enterSfx: 'whoosh',
          props: {
            title: 'TRANSFORMER FORWARD PASS',
            nodes: [
              { label: 'TOKENS', sub: '[464, 3797, 3332]', tone: 'secondary' },
              { label: 'ATTENTION', sub: 'CONTEXT LINKS', tone: 'accent' },
              { label: 'NEXT WORD', sub: '"mat" (74%)', tone: 'success' },
            ],
            packetLabel: 'VEC',
            footnote: 'BILLIONS OF MATRIX MULTIPLICATIONS PER WORD',
          },
          camera: [
            { id: 'tc3', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'tc4', atWord: 'weights', x: 0, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'ta2', atWord: 'weights', label: 'Trigger Tensor Flow', type: 'trigger-sim', sfx: 'click' },
          ],
        },
        {
          id: 't3',
          chapter: 'One Simple Equation Stacked High',
          script:
            'At the bottom, every glowing layer is just multiplying inputs by weights and adding them up. Repeat that a trillion times, and fluent language emerges.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'MathMorph',
          enterSfx: 'tick',
          props: {
            eyebrow: 'THE CORE NEURAL EQUATION',
            left: 'INPUT × WEIGHT',
            operator: '+',
            right: 'BIAS',
            result: 'NEXT TOKEN',
            bottomLeft: '1 SIMPLE STEP',
            bottomRight: '× 1,000,000,000,000',
          },
          camera: [{ id: 'tc5', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [
            { id: 'ta3', atWord: 'trillion', label: 'Scale Reveal', type: 'callout', calloutText: '1 TRILLION OPS', sfx: 'sub-drop' },
          ],
        },
        {
          id: 't4',
          chapter: 'Distilled Summary',
          script:
            'AI does not think like a human. It maps the patterns of human knowledge into math so deeply that predicting the next word looks like magic.',
          pauseAfterMs: 1000,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'DISTILLED',
            summary:
              'Large language models turn language into math, predicting one next token at a time across billions of tuned weights.',
            ctaLabel: 'SUBSCRIBE FOR TECH BREAKDOWNS',
          },
          camera: [{ id: 'tc6', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [],
        },
      ],
      shorts: [
        {
          id: 'ts1',
          title: 'How AI Actually Picks the Next Word',
          beatIds: ['t1', 't2'],
          ctaText: 'FULL AI ARCHITECTURE ↓',
        },
      ],
      updatedAt: new Date().toISOString(),
    }),
  },

  science: {
    id: 'science',
    name: 'Science, Health & "What If"',
    shortName: 'Science & Health',
    tagline: 'Chronological body/physics explainers, glowing particles, and clear scales.',
    benchmarkChannels: 'Kurzgesagt · Primer · Health Shorts',
    rpmRange: '$6 – $16 RPM · Viral Shorts Engine',
    defaultStylePack: 'luminous-dark',
    maxStaticSec: 3.8,
    recommendedPrimitives: ['ParticleSim', 'LiveChart', 'KineticStamp', 'ParallaxCutout', 'DistilledDrop'],
    aiScriptPromptHint:
      'Write a vivid Kurzgesagt-style "What Happens If" science/health explainer. Make invisible biological or physical processes visual and concrete for a 10+ audience.',
    accentHex: '#F5A623',
    createStarterProject: () => ({
      id: 'demo-science-sleep',
      title: 'Why Your Brain Literally Washes Itself While You Sleep',
      category: 'science',
      stylePack: 'luminous-dark',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: 'BRAIN',
        accentLine: 'WASHING',
        bottomLine: 'WHILE YOU SLEEP',
        badge: 'BIOLOGY',
        variant: 'center-stamp',
      },
      beats: [
        {
          id: 'sc1',
          chapter: 'The Midnight Power-Wash',
          script:
            'Every night when you fall into deep sleep, something bizarre happens inside your skull. Your brain cells physically shrink to open microscopic plumbing channels.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'KineticStamp',
          enterSfx: 'sub-drop',
          props: {
            eyebrow: 'DEEP SLEEP • STAGE N3',
            bigText: '60% WIDER',
            subText: 'Space between brain cells opens so fluid can flush out toxic waste.',
            badge: 'GLYMPHATIC SYSTEM',
            tone: 'accent',
          },
          camera: [
            { id: 'scc1', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'scc2', atWord: 'shrink', x: 0, y: -10, zoom: 1.1 },
          ],
          actions: [
            { id: 'sca1', atWord: 'shrink', label: 'Cell Shrink Pulse', type: 'callout', calloutText: 'CELLS SHRINK', sfx: 'chime' },
          ],
        },
        {
          id: 'sc2',
          chapter: 'Flushing Metabolic Toxins',
          script:
            'Clear spinal fluid pulses through your brain in rhythmic waves, sweeping away sticky waste proteins that build up during every hour you stay awake.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ParticleSim',
          enterSfx: 'whoosh',
          props: {
            mode: 'fluid-flush',
            title: 'GLYMPHATIC FLUSH SIMULATION',
            subtitle: 'CEREBROSPINAL FLUID CLEARING METABOLIC WASTE',
            agentCount: 44,
            triggerWord: 'sweeping',
          },
          camera: [
            { id: 'scc3', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'scc4', atWord: 'sweeping', x: 14, y: 0, zoom: 1.08 },
          ],
          actions: [
            { id: 'sca2', atWord: 'sweeping', label: 'Trigger Flush Wave', type: 'trigger-sim', sfx: 'choir-swell' },
          ],
        },
        {
          id: 'sc3',
          chapter: '24 Hours Without Sleep',
          script:
            'Skip just one full night of sleep, and your reaction speed drops to match a legally drunk driver. Sleep is not wasted time — it is overnight brain maintenance.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'THE DISTILLED FACT',
            summary:
              'Deep sleep opens microscopic channels in your brain to power-wash daily metabolic waste — skipping it impairs you like alcohol.',
            ctaLabel: 'SUBSCRIBE FOR SCIENCE EXPLAINED',
          },
          camera: [{ id: 'scc5', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [
            { id: 'sca3', atWord: 'drunk', label: 'Reaction Drop', type: 'callout', calloutText: '0.08% BAC EQUIVALENT', sfx: 'crack' },
          ],
        },
      ],
      shorts: [
        {
          id: 'scs1',
          title: 'Your Brain Physically Shrinks While You Sleep',
          beatIds: ['sc1', 'sc2'],
          ctaText: 'FULL SLEEP SCIENCE ↓',
        },
      ],
      updatedAt: new Date().toISOString(),
    }),
  },

  history: {
    id: 'history',
    name: 'History, Geopolitics & Documentary',
    shortName: 'History & Maps',
    tagline: 'Zoomable world maps, route arcs, archival clippings, and dossier cutouts.',
    benchmarkChannels: 'Johnny Harris · LEMMiNO · RealLifeLore',
    rpmRange: '$6 – $14 RPM · Deep Evergreen Watch Time',
    defaultStylePack: 'documentary-slate',
    maxStaticSec: 4.0,
    recommendedPrimitives: ['VectorMap', 'ArticleHighlight', 'ParallaxCutout', 'LiveChart', 'DistilledDrop'],
    aiScriptPromptHint:
      'Write a Johnny Harris / RealLifeLore geopolitical documentary. Anchor the story in geography, trade routes, historical turning points, and archival evidence.',
    accentHex: '#38BDF8',
    createStarterProject: () => ({
      id: 'demo-history-suez',
      title: 'Why One 120-Mile Canal Controls Global Trade',
      category: 'history',
      stylePack: 'documentary-slate',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: '120 MILES',
        accentLine: 'CONTROLS',
        bottomLine: 'WORLD TRADE',
        badge: 'GEOPOLITICS',
        variant: 'split-evidence',
      },
      beats: [
        {
          id: 'h1',
          chapter: 'The Chokepoint of Earth',
          script:
            'Look at a map between Europe and Asia. Nearly twelve percent of everything bought and sold on Earth squeezes through a single narrow ditch in Egypt: the Suez Canal.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'VectorMap',
          enterSfx: 'whoosh',
          props: {
            title: 'GLOBAL MARITIME CHOKEPOINT',
            points: [
              { name: 'LONDON', x: 499, y: 108 },
              { name: 'SUEZ CANAL', x: 591, y: 173 },
              { name: 'SINGAPORE', x: 788, y: 252 },
              { name: 'TOKYO', x: 888, y: 155 },
            ],
            callout: '12% OF GLOBAL TRADE • 30% OF CONTAINERS',
          },
          camera: [
            { id: 'hc1', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'hc2', atWord: 'Egypt', x: -55, y: 20, zoom: 1.25 },
          ],
          actions: [
            { id: 'ha1', atWord: 'twelve', label: 'Trade Share Pin', type: 'callout', calloutText: '12% OF ALL TRADE', sfx: 'tick' },
            { id: 'ha2', atWord: 'Suez', label: 'Lock On Suez', type: 'highlight', sfx: 'sub-drop' },
          ],
        },
        {
          id: 'h2',
          chapter: 'Six Days That Cost $9 Billion a Day',
          script:
            'In March 2021, one giant container ship wedged sideways across the canal. In just six days, over four hundred vessels backed up, freezing nine billion dollars of goods every single day.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ArticleHighlight',
          enterSfx: 'marker',
          props: {
            source: 'MARITIME TRADE DISPATCH • MARCH 2021',
            date: 'EVER GIVEN BLOCKADE',
            headline: 'Single wedged ship halts $9.6 billion in daily global commerce.',
            body: 'Rerouting around the southern tip of Africa adds nine days and hundreds of thousands of dollars in fuel to every single cargo voyage.',
            highlight: '$9.6 billion in daily global commerce',
          },
          camera: [
            { id: 'hc3', atMs: 0, x: 0, y: 0, zoom: 1.0 },
            { id: 'hc4', atWord: 'nine', x: 16, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'ha3', atWord: 'nine', label: 'Sweep $9B Stat', type: 'highlight', sfx: 'marker' },
          ],
        },
        {
          id: 'h3',
          chapter: 'Geography Still Rules the Modern World',
          script:
            'Even in an age of satellites and AI, almost everything physical still moves by sea — and geography decides who holds the leverage.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'DOCUMENTARY TAKEAWAY',
            summary:
              'Modern global supply chains depend on a handful of narrow maritime chokepoints — geography is still destiny.',
            ctaLabel: 'SUBSCRIBE FOR GEOPOLITICS & MAPS',
          },
          camera: [{ id: 'hc5', atMs: 0, x: 0, y: 0, zoom: 1.0 }],
          actions: [],
        },
      ],
      shorts: [
        {
          id: 'hs1',
          title: 'How One Stuck Ship Froze $9 Billion a Day',
          beatIds: ['h1', 'h2'],
          ctaText: 'FULL MAP DOCUMENTARY ↓',
        },
      ],
      updatedAt: new Date().toISOString(),
    }),
  },
};

export const CATEGORY_LIST: CategoryBlueprint[] = [
  CATEGORY_BLUEPRINTS.finance,
  CATEGORY_BLUEPRINTS.tech,
  CATEGORY_BLUEPRINTS.science,
  CATEGORY_BLUEPRINTS.history,
  CATEGORY_BLUEPRINTS.psychology,
];
