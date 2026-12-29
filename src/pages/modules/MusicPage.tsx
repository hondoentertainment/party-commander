import { useParty } from '../../state/PartyContext'
import { Card, CardTitle } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useRunOfNight } from '../../hooks/useRunOfNight'
import { PLAYLIST_LABELS, playlistForNow } from '../../services/runOfNight'
import { Sparkles } from 'lucide-react'

export function MusicPage() {
  const { state, dispatch } = useParty()
  const playlist = playlistForNow(state.music, useRunOfNight())

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <h3 className="text-2xl font-semibold text-white">Music Hub</h3>
      <p className="text-sm text-slate-300">Link playlists for each party phase.</p>

      <Card className="relative overflow-hidden border-emerald-500/10 bg-emerald-500/5">
        <div className="absolute -right-16 -top-16 size-48 rounded-full bg-emerald-500/10 blur-3xl" />
        <CardTitle className="relative z-10 flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/20">
            <Sparkles className="size-4 text-emerald-400" />
          </div>
          Music for now
        </CardTitle>
        <div className="relative z-10 mt-6 flex items-center gap-6">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-black/40 ring-1 ring-white/10">
            <div className="absolute inset-x-0 bottom-0 flex h-16 items-center justify-center gap-1.5 p-4">
              {[40, 70, 55, 80, 35].map((h, i) => (
                <div
                  key={i}
                  className="w-1 rounded-full bg-emerald-500/60"
                  style={{
                    height: `${h}%`,
                    animation: `pulseHeight ${0.6 + i * 0.2}s ease-in-out infinite alternate`,
                  }}
                />
              ))}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/20 to-transparent" />
          </div>
          <div className="flex-1">
            <p className="text-lg font-bold text-white">{playlist.label}</p>
            {playlist.link ? (
              <a
                href={playlist.link}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500/20 px-4 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/30"
              >
                Open playlist
              </a>
            ) : (
              <p className="mt-1 text-sm text-slate-400">Add a playlist link below to open it from here.</p>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <CardTitle>Master Playlist Link</CardTitle>
        <div className="mt-4 space-y-4">
          <Input
            value={state.music.mainLink}
            onChange={(event) =>
              dispatch({ type: 'update_music', payload: { mainLink: event.target.value } })
            }
            placeholder="https://open.spotify.com/..."
          />
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Link your master event playlist for one-tap access.
          </p>
        </div>
      </Card>

      <Card>
        <CardTitle>Phase playlists</CardTitle>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {(['pregame', 'arrival', 'peak', 'late', 'windDown'] as const).map((phase) => (
            <label key={phase} className="text-sm text-slate-300">
              {PLAYLIST_LABELS[phase]}
              <Input
                value={state.music.playlists[phase]}
                onChange={(event) =>
                  dispatch({
                    type: 'update_music',
                    payload: {
                      playlists: { ...state.music.playlists, [phase]: event.target.value },
                    },
                  })
                }
                className="mt-2"
                placeholder="https://open.spotify.com/..."
              />
            </label>
          ))}
        </div>
      </Card>
    </div>
  )
}

export default MusicPage
