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

/**
 * Starter facts and where they come from. Check these before editing a script:
 * - Ring-road jam: Sugiyama et al., New J. Phys. 10, 033001 (2008). One steady car calms the wave:
 *   Stern et al., arXiv:1705.01693 (2017).
 * - Loans create deposits, and deposits are 97% of broad money: Bank of England, Quarterly Bulletin
 *   2014 Q1. US reserve requirements at 0% since March 26, 2020: Federal Reserve Board.
 * - Transformers: Vaswani et al. (2017). GPT-3's 175 billion parameters: Brown et al. (2020).
 * - 60% more interstitial space in sleeping mice: Xie et al., Science (2013). Disputed clearance:
 *   Miao et al., Nature Neuroscience (2024). Sleep loss like 0.1% blood alcohol: Williamson &
 *   Feyer, Occup. Environ. Med. (2000).
 * - 12% of world trade and $9.6 billion a day: BBC News, March 26, 2021, citing Lloyd's List.
 */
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
            source: 'NEW JOURNAL OF PHYSICS · SUGIYAMA ET AL., 2008',
            date: 'RING-ROAD EXPERIMENT',
            headline: 'Traffic jams without bottlenecks',
            body:
              '22 drivers were asked to cruise steadily around a 230-metre circle. With nothing in the way, small changes in speed grew until some cars came to a brief stop.',
            highlight: 'small changes in speed grew',
          },
          camera: [
            { id: 'b1-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'b1-c2', atWord: 'highway', x: -10, y: 6, zoom: 1.05 },
            { id: 'b1-c3', atWord: 'nothing', x: 14, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'b1-a3', atWord: 'discovered', label: 'Search Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b1-a1', atWord: 'crawled', label: 'Sweep Highlight', type: 'highlight', sfx: 'marker' },
            { id: 'b1-a2', atWord: 'construction', label: 'Zero Obstacles Stamp', type: 'callout', calloutText: 'NO CRASH. NO ROADWORK.', sfx: 'tick' },
          ],
        },
        {
          id: 'b2',
          chapter: 'Watch a Jam Appear From Nothing',
          script:
            'Watch what happens when twenty-two cars drive steadily around a circle. At first, traffic flows freely. Then tiny differences in speed grow, and a red shockwave ripples backwards from car to car.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ParticleSim',
          enterSfx: 'whoosh',
          props: {
            mode: 'ring-traffic',
            title: 'RING-ROAD SIMULATION',
            subtitle: '22 CARS • 230 M RING • ZERO OBSTACLES',
            agentCount: 22,
            triggerWord: 'grow',
          },
          camera: [
            { id: 'b2-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'b2-c2', atWord: 'steadily', x: 0, y: 8, zoom: 1.05 },
            { id: 'b2-c3', atWord: 'grow', x: 0, y: -12, zoom: 1.12 },
          ],
          actions: [
            { id: 'b2-a4', atWord: 'circle', label: 'Ring Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b2-a1', atWord: 'freely', label: 'Free Flow Callout', type: 'callout', calloutText: 'FREE FLOW', sfx: 'tick' },
            { id: 'b2-a2', atWord: 'grow', label: 'Trigger Brake Shockwave', type: 'trigger-sim', sfx: 'sub-drop' },
            { id: 'b2-a3', atWord: 'backwards', label: 'Shockwave Callout', type: 'callout', calloutText: 'BACKWARD WAVE', sfx: 'tick' },
          ],
        },
        {
          id: 'b3',
          chapter: 'The Reaction-Time Chain',
          script:
            'Nobody reacts instantly. So each driver brakes a little later, and a little harder, than the car ahead. A tiny hesitation keeps growing until somebody, many cars back, stops completely.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'NodeFlow',
          enterSfx: 'tick',
          props: {
            title: 'HOW A HESITATION GROWS',
            nodes: [
              { label: 'ONE DRIVER', sub: 'EASES OFF', tone: 'secondary' },
              { label: 'NEXT DRIVER', sub: 'BRAKES HARDER', tone: 'accent' },
              { label: 'FAR BEHIND', sub: 'FULL STOP', tone: 'danger' },
            ],
            packetLabel: 'LAG',
            footnote: 'EACH DRIVER REACTS A LITTLE LATE',
          },
          camera: [
            { id: 'b3-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'b3-c2', atWord: 'driver', x: -12, y: 0, zoom: 1.05 },
            { id: 'b3-c3', atWord: 'hesitation', x: 20, y: 8, zoom: 1.09 },
          ],
          actions: [
            { id: 'b3-a4', atWord: 'brakes', label: 'Brake Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b3-a1', atWord: 'harder', label: 'Overreaction Callout', type: 'callout', calloutText: 'EACH ONE BRAKES HARDER', sfx: 'tick' },
            { id: 'b3-a2', atWord: 'somebody', label: 'Follow the Wave', type: 'highlight', sfx: 'tick' },
            { id: 'b3-a3', atWord: 'completely', label: 'Standstill Callout', type: 'callout', calloutText: 'STANDSTILL', sfx: 'crack' },
          ],
        },
        {
          id: 'b4',
          chapter: 'The Distilled Takeaway',
          script:
            'Traffic jams do not always need a cause. They can be chain reactions of human reaction time. In a later ring test, one car holding a steady pace helped calm the whole wave.',
          pauseAfterMs: 1200,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'THE DISTILLED TAKEAWAY',
            summary:
              'Traffic jams can be chain reactions of human lag — and one steady driver can help calm the wave.',
            ctaLabel: 'SUBSCRIBE FOR MORE MENTAL MODELS',
          },
          camera: [
            { id: 'b4-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'b4-c2', atWord: 'cause', x: 0, y: -6, zoom: 1.04 },
            { id: 'b4-c3', atWord: 'steady', x: 0, y: 6, zoom: 1.07 },
          ],
          actions: [
            { id: 'b4-a5', atWord: 'holding', label: 'Steady Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b4-a4', atWord: 'human', label: 'Human Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b4-a1', atWord: 'reactions', label: 'Chain Reaction Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b4-a2', atWord: 'later', label: 'Ring Test Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'b4-a3', atWord: 'calm', label: 'Aha Chime', type: 'highlight', sfx: 'chime' },
          ],
        },
      ],
      shorts: [
        {
          id: 's1',
          title: 'How 22 Cars Made a Traffic Jam From Nothing',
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
        bottomLine: 'BORN FROM LOANS',
        badge: 'ECONOMICS',
        variant: 'split-evidence',
      },
      beats: [
        {
          id: 'f1',
          chapter: 'The Printing Press Myth',
          script:
            'Most people think governments print all our money. Not quite. In the modern economy, most money is created digitally, the moment a commercial bank makes a loan.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'ArticleHighlight',
          enterSfx: 'marker',
          props: {
            source: 'BANK OF ENGLAND · QUARTERLY BULLETIN',
            date: '2014 Q1',
            headline: 'Money creation in the modern economy',
            body:
              'Banks do not simply lend out what savers deposit. When a bank makes a loan, it also creates a new deposit — and that deposit is new money.',
            highlight: 'it also creates a new deposit',
          },
          camera: [
            { id: 'f1-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'f1-c2', atWord: 'governments', x: -10, y: 6, zoom: 1.05 },
            { id: 'f1-c3', atWord: 'created', x: 12, y: -10, zoom: 1.08 },
          ],
          actions: [
            { id: 'f1-a4', atWord: 'commercial', label: 'Bank Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f1-a3', atWord: 'quite', label: 'Myth Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f1-a1', atWord: 'modern', label: 'Sweep Quote', type: 'highlight', sfx: 'marker' },
            { id: 'f1-a2', atWord: 'loan', label: 'Loan Callout', type: 'callout', calloutText: 'LOANS CREATE MONEY', sfx: 'sub-drop' },
          ],
        },
        {
          id: 'f2',
          chapter: 'One Loan, One New Deposit',
          script:
            'Say a bank lends you ten thousand dollars. It does not take that money from another customer. It simply types a matching deposit into your account, and new money exists.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'NodeFlow',
          enterSfx: 'whoosh',
          props: {
            title: 'HOW A LOAN BECOMES MONEY',
            nodes: [
              { label: 'YOU BORROW', sub: '$10,000 LOAN', tone: 'accent' },
              { label: 'THE BANK', sub: 'RECORDS THE LOAN', tone: 'secondary' },
              { label: 'YOUR ACCOUNT', sub: '+$10,000 DEPOSIT', tone: 'success' },
            ],
            packetLabel: '$10K',
            footnote: 'REPAYING THE LOAN DESTROYS THAT MONEY AGAIN',
          },
          camera: [
            { id: 'f2-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'f2-c2', atWord: 'thousand', x: -12, y: 0, zoom: 1.05 },
            { id: 'f2-c3', atWord: 'matching', x: 18, y: 0, zoom: 1.08 },
          ],
          actions: [
            { id: 'f2-a1', atWord: 'take', label: 'No Vault Callout', type: 'callout', calloutText: 'NOT FROM A VAULT', sfx: 'click' },
            { id: 'f2-a2', atWord: 'customer', label: 'Follow the Money', type: 'highlight', sfx: 'tick' },
            { id: 'f2-a3', atWord: 'account', label: 'Pulse Money Flow', type: 'trigger-sim', sfx: 'click' },
          ],
        },
        {
          id: 'f3',
          chapter: '97 Percent Is Bank Deposits',
          script:
            'How big is that? In twenty fourteen, the Bank of England reported that bank deposits made up ninety-seven percent of the money in circulation. Cash was just the remaining three.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'LiveChart',
          enterSfx: 'tick',
          props: {
            title: 'UK BROAD MONEY, 2014 · BANK OF ENGLAND',
            unit: '%',
            chartStyle: 'bar',
            points: [
              { label: 'Deposits', value: 97 },
              { label: 'Cash', value: 3 },
            ],
          },
          camera: [
            { id: 'f3-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'f3-c2', atWord: 'England', x: -10, y: 0, zoom: 1.05 },
            { id: 'f3-c3', atWord: 'percent', x: -16, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'f3-a4', atWord: 'twenty', label: 'Date Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f3-a1', atWord: 'reported', label: 'Source Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f3-a2', atWord: 'ninety-seven', label: '97% Callout', type: 'callout', calloutText: '97% BANK DEPOSITS', sfx: 'sub-drop' },
            { id: 'f3-a3', atWord: 'Cash', label: 'Cash Callout', type: 'callout', calloutText: 'ONLY 3% CASH', sfx: 'tick' },
          ],
        },
        {
          id: 'f4',
          chapter: 'What Really Limits Lending',
          script:
            'So what stops banks from lending forever? Not a reserve rule: America cut that requirement to zero in March 2020. The real limits are risk, regulation, and interest rates.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'CASE STUDY TAKEAWAY',
            summary:
              'Most modern money is born as bank credit — so risk, regulation, and interest rates decide how much of it exists.',
            ctaLabel: 'SUBSCRIBE FOR FINANCE BREAKDOWNS',
          },
          camera: [
            { id: 'f4-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'f4-c2', atWord: 'lending', x: 0, y: -6, zoom: 1.04 },
            { id: 'f4-c3', atWord: 'zero', x: 0, y: 6, zoom: 1.07 },
          ],
          actions: [
            { id: 'f4-a4', atWord: 'stops', label: 'Question Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f4-a1', atWord: 'America', label: 'Reserve Rule Callout', type: 'callout', calloutText: 'US RESERVE RULE: 0%', sfx: 'tick' },
            { id: 'f4-a2', atWord: 'real', label: 'Limits Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'f4-a3', atWord: 'interest', label: 'Rates Chime', type: 'highlight', sfx: 'chime' },
          ],
        },
      ],
      shorts: [
        {
          id: 'fs1',
          title: 'Where 97% of Money Really Comes From',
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
            'When you ask an AI a question, there is no tiny brain inside the server. It is playing a very fast game of finish my sentence.',
          pauseAfterMs: 550,
          words: [],
          primitive: 'UIMockup',
          enterSfx: 'click',
          props: {
            windowTitle: 'EXAMPLE — NEXT-TOKEN PREDICTION',
            prompt: '> Prompt: "The cat sat on the..."',
            lines: [
              '"mat"    very likely',
              '"sofa"   likely',
              '"roof"   possible',
              'next token: "mat" ✓',
            ],
            highlightLine: 0,
          },
          camera: [
            { id: 't1-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 't1-c2', atWord: 'question', x: 0, y: 8, zoom: 1.05 },
            { id: 't1-c3', atWord: 'playing', x: 0, y: -12, zoom: 1.09 },
          ],
          actions: [
            { id: 't1-a1', atWord: 'brain', label: 'No Brain Stamp', type: 'callout', calloutText: 'NEXT-TOKEN MATH', sfx: 'glitch' },
            { id: 't1-a2', atWord: 'finish', label: 'Sentence Pulse', type: 'highlight', sfx: 'tick' },
          ],
        },
        {
          id: 't2',
          chapter: 'From Words to Numbers',
          script:
            'First, your sentence is chopped into numbered tokens. Those numbers flow through billions of tuned volume knobs, called weights, inside a neural network.',
          pauseAfterMs: 600,
          words: [],
          primitive: 'NodeFlow',
          enterSfx: 'whoosh',
          props: {
            title: 'TRANSFORMER FORWARD PASS',
            nodes: [
              { label: 'TOKENS', sub: 'WORDS → NUMBERS', tone: 'secondary' },
              { label: 'ATTENTION', sub: 'CONTEXT LINKS', tone: 'accent' },
              { label: 'NEXT WORD', sub: 'MOST LIKELY PICK', tone: 'success' },
            ],
            packetLabel: 'VEC',
            footnote: 'TRANSFORMERS: VASWANI ET AL., 2017 — “ATTENTION IS ALL YOU NEED”',
          },
          camera: [
            { id: 't2-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 't2-c2', atWord: 'chopped', x: -12, y: 0, zoom: 1.05 },
            { id: 't2-c3', atWord: 'billions', x: 0, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 't2-a4', atWord: 'flow', label: 'Flow Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't2-a1', atWord: 'tokens', label: 'Token Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't2-a2', atWord: 'knobs', label: 'Weights Callout', type: 'callout', calloutText: 'BILLIONS OF WEIGHTS', sfx: 'tick' },
            { id: 't2-a3', atWord: 'inside', label: 'Trigger Tensor Flow', type: 'trigger-sim', sfx: 'click' },
          ],
        },
        {
          id: 't3',
          chapter: 'One Simple Step, Stacked High',
          script:
            'At the bottom, most of it is just multiplying inputs by weights and adding them up. GPT-3 did that with one hundred seventy-five billion weights, and fluent language emerged.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'MathMorph',
          enterSfx: 'tick',
          props: {
            eyebrow: 'THE CORE NEURAL EQUATION',
            left: 'INPUT × WEIGHT',
            operator: '+',
            right: 'BIAS',
            result: 'SIGNAL',
            bottomLeft: '1 SIMPLE STEP',
            bottomRight: '175 BILLION WEIGHTS (GPT-3)',
          },
          camera: [
            { id: 't3-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 't3-c2', atWord: 'multiplying', x: -10, y: 0, zoom: 1.05 },
            { id: 't3-c3', atWord: 'hundred', x: 0, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 't3-a5', atWord: 'most', label: 'Core Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't3-a1', atWord: 'weights', label: 'Equation Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't3-a2', atWord: 'GPT-3', label: 'Model Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't3-a3', atWord: 'billion', label: 'Scale Reveal', type: 'callout', calloutText: '175 BILLION WEIGHTS', sfx: 'sub-drop' },
            { id: 't3-a4', atWord: 'fluent', label: 'Language Pulse', type: 'highlight', sfx: 'tick' },
          ],
        },
        {
          id: 't4',
          chapter: 'Distilled Summary',
          script:
            'AI does not think like a human. It maps the patterns of human writing into math so deeply that predicting the next word looks like magic.',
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
          camera: [
            { id: 't4-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 't4-c2', atWord: 'human', x: 0, y: -6, zoom: 1.04 },
            { id: 't4-c3', atWord: 'deeply', x: 0, y: 6, zoom: 1.07 },
          ],
          actions: [
            { id: 't4-a1', atWord: 'patterns', label: 'Pattern Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't4-a2', atWord: 'predicting', label: 'Prediction Pulse', type: 'highlight', sfx: 'tick' },
            { id: 't4-a3', atWord: 'magic', label: 'Magic Chime', type: 'highlight', sfx: 'chime' },
          ],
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
      title: 'Does Your Brain Wash Itself While You Sleep?',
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
          chapter: 'The Midnight Rinse',
          script:
            'While a mouse sleeps, something bizarre happens inside its skull. In a famous 2013 study, the space between its brain cells grew by about sixty percent, opening microscopic plumbing channels.',
          pauseAfterMs: 650,
          words: [],
          primitive: 'KineticStamp',
          enterSfx: 'sub-drop',
          props: {
            eyebrow: 'SCIENCE · XIE ET AL., 2013 · MICE',
            bigText: '60% MORE SPACE',
            subText:
              'The gaps between brain cells widened in sleeping mice, giving fluid more room to move.',
            badge: 'GLYMPHATIC SYSTEM',
            tone: 'accent',
          },
          camera: [
            { id: 'sc1-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'sc1-c2', atWord: 'bizarre', x: 0, y: 8, zoom: 1.05 },
            { id: 'sc1-c3', atWord: 'space', x: 0, y: -10, zoom: 1.1 },
            { id: 'sc1-c4', atWord: 'opening', x: 0, y: 6, zoom: 1.05 },
          ],
          actions: [
            { id: 'sc1-a3', atWord: 'cells', label: 'Gap Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc1-a1', atWord: 'famous', label: 'Study Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc1-a2', atWord: 'sixty', label: 'Space Callout', type: 'callout', calloutText: '+60% SPACE', sfx: 'chime' },
          ],
        },
        {
          id: 'sc2',
          chapter: 'Flushing Metabolic Waste',
          script:
            'The idea is that clear fluid washes through those channels, sweeping away waste proteins that build up while you are awake. A 2024 mouse study disagreed, so scientists are still testing it.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ParticleSim',
          enterSfx: 'whoosh',
          props: {
            mode: 'fluid-flush',
            title: 'GLYMPHATIC FLOW MODEL',
            subtitle: 'A LEADING IDEA — STILL DEBATED',
            agentCount: 44,
            triggerWord: 'sweeping',
          },
          camera: [
            { id: 'sc2-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'sc2-c2', atWord: 'washes', x: -10, y: 0, zoom: 1.05 },
            { id: 'sc2-c3', atWord: 'sweeping', x: 14, y: 0, zoom: 1.08 },
            { id: 'sc2-c4', atWord: 'disagreed', x: 0, y: -6, zoom: 1.04 },
          ],
          actions: [
            { id: 'sc2-a4', atWord: 'scientists', label: 'Research Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc2-a1', atWord: 'sweeping', label: 'Trigger Flush Wave', type: 'trigger-sim', sfx: 'choir-swell' },
            { id: 'sc2-a2', atWord: 'build', label: 'Waste Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc2-a3', atWord: '2024', label: 'Debate Callout', type: 'callout', calloutText: 'STILL DEBATED', sfx: 'tick' },
          ],
        },
        {
          id: 'sc3',
          chapter: 'A Full Day Without Sleep',
          script:
            'What nobody disputes is the cost of skipping it. In a 2000 study, people kept awake for about a day performed as badly as they did when legally drunk. Sleep is not wasted time.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'THE DISTILLED FACT',
            summary:
              'Sleep may help rinse the brain — and staying up around the clock can impair you as much as alcohol.',
            ctaLabel: 'SUBSCRIBE FOR SCIENCE EXPLAINED',
          },
          camera: [
            { id: 'sc3-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'sc3-c2', atWord: 'cost', x: 0, y: -6, zoom: 1.04 },
            { id: 'sc3-c3', atWord: 'awake', x: 0, y: 6, zoom: 1.07 },
            { id: 'sc3-c4', atWord: 'wasted', x: 0, y: 0, zoom: 1.03 },
          ],
          actions: [
            { id: 'sc3-a1', atWord: 'study', label: 'Study Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc3-a2', atWord: 'performed', label: 'Performance Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'sc3-a3', atWord: 'drunk', label: 'Reaction Drop', type: 'callout', calloutText: 'LIKE 0.10% BLOOD ALCOHOL', sfx: 'crack' },
          ],
        },
      ],
      shorts: [
        {
          id: 'scs1',
          title: 'What Sleep Does Inside a Brain',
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
      title: 'How One 120-Mile Canal Can Freeze Global Trade',
      category: 'history',
      stylePack: 'documentary-slate',
      fps: 30,
      aspect: '16:9',
      brand: { ...DEFAULT_BRAND },
      thumbnail: {
        topLine: '120 MILES',
        accentLine: 'THAT FROZE',
        bottomLine: 'WORLD TRADE',
        badge: 'GEOPOLITICS',
        variant: 'split-evidence',
      },
      beats: [
        {
          id: 'h1',
          chapter: 'The Chokepoint of Earth',
          script:
            'Look at a map between Europe and Asia. In 2021, about twelve percent of world trade squeezed through a single narrow ditch in Egypt: the Suez Canal.',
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
          },
          camera: [
            { id: 'h1-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'h1-c2', atWord: 'Europe', x: -12, y: 0, zoom: 1.02 },
            { id: 'h1-c3', atWord: 'Egypt', x: -55, y: 20, zoom: 1.25 },
          ],
          actions: [
            { id: 'h1-a1', atWord: 'twelve', label: 'Trade Share Pin', type: 'callout', calloutText: '12% OF WORLD TRADE', sfx: 'tick' },
            { id: 'h1-a2', atWord: 'squeezed', label: 'Chokepoint Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'h1-a3', atWord: 'Suez', label: 'Lock On Suez', type: 'highlight', sfx: 'sub-drop' },
          ],
        },
        {
          id: 'h2',
          chapter: 'Six Days That Froze World Trade',
          script:
            'In March 2021, one giant container ship wedged sideways across the canal. For six days, hundreds of vessels backed up, holding up an estimated nine point six billion dollars of goods every day.',
          pauseAfterMs: 700,
          words: [],
          primitive: 'ArticleHighlight',
          enterSfx: 'marker',
          props: {
            source: 'BBC NEWS · LLOYD’S LIST DATA',
            date: '26 MARCH 2021',
            headline: 'Suez blockage is holding up $9.6bn of goods a day',
            body:
              'Shipping data put the value of the trade held up by the grounded container ship at an estimated $9.6 billion a day, or about $400 million an hour.',
            highlight: 'an estimated $9.6 billion a day',
          },
          camera: [
            { id: 'h2-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'h2-c2', atWord: 'giant', x: -10, y: 6, zoom: 1.05 },
            { id: 'h2-c3', atWord: 'hundreds', x: 0, y: 8, zoom: 1.06 },
            { id: 'h2-c4', atWord: 'billion', x: 16, y: -8, zoom: 1.08 },
          ],
          actions: [
            { id: 'h2-a1', atWord: 'sideways', label: 'Stuck Ship Callout', type: 'callout', calloutText: 'EVER GIVEN: STUCK', sfx: 'crack' },
            { id: 'h2-a2', atWord: 'estimated', label: 'Sweep Stat', type: 'highlight', sfx: 'marker' },
          ],
        },
        {
          id: 'h3',
          chapter: 'Geography Still Rules the Modern World',
          script:
            'Even in an age of satellites and AI, most of the goods we buy still move by sea — and geography decides who holds the leverage.',
          pauseAfterMs: 1100,
          words: [],
          primitive: 'DistilledDrop',
          enterSfx: 'chime',
          props: {
            eyebrow: 'DOCUMENTARY TAKEAWAY',
            summary:
              'Global supply chains depend on a handful of narrow sea passages — geography still shapes power.',
            ctaLabel: 'SUBSCRIBE FOR GEOPOLITICS & MAPS',
          },
          camera: [
            { id: 'h3-c1', atMs: 0, x: 0, y: 0, zoom: 1 },
            { id: 'h3-c2', atWord: 'satellites', x: 0, y: -6, zoom: 1.04 },
            { id: 'h3-c3', atWord: 'geography', x: 0, y: 6, zoom: 1.07 },
          ],
          actions: [
            { id: 'h3-a1', atWord: 'goods', label: 'Cargo Pulse', type: 'highlight', sfx: 'tick' },
            { id: 'h3-a2', atWord: 'leverage', label: 'Leverage Chime', type: 'highlight', sfx: 'chime' },
          ],
        },
      ],
      shorts: [
        {
          id: 'hs1',
          title: 'How One Stuck Ship Held Up $9.6 Billion a Day',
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
