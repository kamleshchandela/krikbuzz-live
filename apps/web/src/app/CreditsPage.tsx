import { Card } from '../components/ui/Card.js';

const CREDITS = [
  {
    asset: 'Stadium floodlights night loop (hero-stadium.mp4 / .webm)',
    author: 'Mixkit Contributor',
    source: 'https://mixkit.co/free-stock-video/beijing-national-stadium-at-night-28606/',
    licence: 'Mixkit Stock Video Free License',
  },
  {
    asset: 'Cricket stadium floodlight tower (stadium-floodlights)',
    author: 'Nurunnaby Chowdhury (Hasive)',
    source: 'https://commons.wikimedia.org/wiki/File:Sher-e-Bangla_National_Cricket_Stadium_floodlights_(9).jpg',
    licence: 'CC BY-SA 4.0',
  },
  {
    asset: 'Red cricket ball on grass (cricket-ball-grass)',
    author: 'Acabashi',
    source: 'https://commons.wikimedia.org/wiki/File:Cricket_ball_at_North_Middlesex_Cricket_Club,_Crouch_End,_London.jpg',
    licence: 'CC BY-SA 4.0',
  },
  {
    asset: 'Hand holding red cricket ball (cricket-ball-hand)',
    author: 'Pexels Contributor',
    source: 'https://www.pexels.com/photo/close-up-of-hand-holding-a-red-cricket-ball-30401064/',
    licence: 'Pexels License',
  },
  {
    asset: 'Floodlit cricket stadium (cricket-ground)',
    author: 'Sachintha Wijayatunga',
    source: 'https://commons.wikimedia.org/wiki/File:Floodlighted_RPS_International_Cricket_Stadium.jpg',
    licence: 'CC BY-SA 3.0',
  },
  {
    asset: 'Team SVG crests (blz.svg, mar.svg, chs.svg, dld.svg)',
    author: 'Krikbuzz Live',
    source: '/crests/blz.svg',
    licence: 'MIT',
  },
];

export function CreditsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Card className="p-6">
        <h1 className="font-score text-3xl font-extrabold tracking-tight">
          Media &amp; Asset Credits
        </h1>
        <p className="mt-1 text-[14px] text-[var(--kb-muted)]">
          All media is stored and optimised locally inside the project with no external hotlinks.
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-[var(--kb-border)] text-[var(--kb-muted)]">
                <th className="py-2 pr-3 font-semibold">Asset</th>
                <th className="px-3 py-2 font-semibold">Author</th>
                <th className="px-3 py-2 font-semibold">Licence</th>
                <th className="pl-3 py-2 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody>
              {CREDITS.map((c) => (
                <tr key={c.asset} className="border-b border-[var(--kb-border)]/60">
                  <td className="py-2.5 pr-3 font-semibold text-[var(--kb-text)]">{c.asset}</td>
                  <td className="px-3 py-2.5 text-[var(--kb-muted)]">{c.author}</td>
                  <td className="px-3 py-2.5 text-[var(--kb-muted)]">{c.licence}</td>
                  <td className="pl-3 py-2.5">
                    <a
                      href={c.source}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--kb-accent)] underline"
                    >
                      View source
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
