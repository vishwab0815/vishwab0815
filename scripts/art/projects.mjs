// The six featured projects, worded and measured as on https://vishwa-b.vercel.app/#work.

export const PROJECTS = [
  {
    id: 'astra', name: 'ASTRA', photo: 'pager',
    line: 'Fixes broken Kubernetes apps, or asks a human.',
    metrics: [['65 s', 'median, alert to checked recovery'], ['80%', 'right cause on unseen incidents'], ['171', 'automated tests']],
  },
  {
    id: 'tailzyy', name: 'Tailzyy', photo: 'tape',
    line: 'Measures you with a camera, error bars included.',
    metrics: [['1.1 cm', 'average shoulder error'], ['3.2 cm', 'average chest error'], ['0', 'photos stored']],
  },
  {
    id: 'phishguard', name: 'PhishGuard', photo: 'phone', focus: '50% 24%',
    line: 'Tells you if a message is a scam, and what to do.',
    metrics: [['208', 'automated tests'], ['5', 'independent signals per link'], ['1.4 s', 'scan in the recorded demo']],
  },
  {
    id: 'quickbite', name: 'QuickBite', photo: 'bill', focus: '50% 30%',
    line: 'Runs a busy food counter, from table QR to token TV.',
    metrics: [['54', 'automated API tests'], ['1', 'deployment, many restaurants'], ['UPI', 'payment to token, instantly']],
  },
  {
    id: 'patchpilot', name: 'PatchPilot', photo: 'plaster',
    line: 'Tells a robot which crack to fill, in millimetres.',
    metrics: [['0.71', 'overlap with human masks'], ['9.7 ms', 'per frame on a laptop GPU'], ['68%', 'of the way to human labels, with none']],
  },
  {
    id: 'algopilotx', name: 'AlgoPilotX', photo: 'breaker',
    line: 'Trades by a written rule. Six checks can say no.',
    metrics: [['6', 'checks, any of which stops an order'], ['44 ms', 'candle close to decision'], ['30', 'live-day starts, no double booking']],
  },
];
