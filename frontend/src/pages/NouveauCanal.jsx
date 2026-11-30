import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Hash, Loader2 } from 'lucide-react'
import api from '../api'
import { useMessagerie } from '../MessagerieContext'

export default function NouveauCanal() {
  const navigate = useNavigate()
  const { recharger } = useMessagerie()
  const [titre, setTitre] = useState('')
  const [description, setDescription] = useState('')
  const [emoji, setEmoji] = useState('#')
  const [estPublic, setEstPublic] = useState(true)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function soumettre(e) {
    e.preventDefault()
    setErreur('')
    setEnvoi(true)
    try {
      const { data } = await api.post('/api/canaux', {
        titre,
        description_canal: description || null,
        emoji_canal: emoji || '#',
        est_canal_public: estPublic,
      })
      await recharger()
      navigate(`/conversations/${data.reference_conversation}`)
    } catch (err) {
      setErreur(err.response?.data?.message || 'Impossible de créer le canal.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-6">
      <Link
        to="/canaux"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
      >
        <ArrowLeft className="size-4" />
        Retour aux canaux
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-papier p-6 dark:border-slate-300">
        <h1 className="text-xl font-bold text-slate-900">Créer un canal</h1>
        <p className="mt-1 text-sm text-slate-500">
          Un canal permet de rassembler plusieurs personnes autour d'un sujet.
        </p>

        <form onSubmit={soumettre} className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Emoji
            </label>
            <div className="flex gap-2">
              {['#', '📢', '🎯', '💡', '🚀', '🤝', '📌', '🔥'].map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`flex size-10 items-center justify-center rounded-lg border text-lg transition ${
                    emoji === e
                      ? 'border-action-600 bg-action-600/10 dark:border-action-500 dark:bg-action-600/20'
                      : 'border-slate-200 bg-papier hover:border-slate-300 dark:border-slate-300'
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Nom du canal *
            </label>
            <input
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Général, Projet Alpha, Annonces…"
              required
              maxLength={100}
              className="w-full rounded-lg border border-slate-200 bg-papier px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-slate-300"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="À quoi sert ce canal ?"
              rows={3}
              maxLength={500}
              className="w-full resize-none rounded-lg border border-slate-200 bg-papier px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-slate-300"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-300">
            <input
              type="checkbox"
              checked={estPublic}
              onChange={(e) => setEstPublic(e.target.checked)}
              className="mt-0.5 size-4 rounded border-slate-300 accent-action-600"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">Canal public</p>
              <p className="text-xs text-slate-500">
                Tout le monde peut voir et rejoindre ce canal.
              </p>
            </div>
          </label>

          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              {erreur}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Link
              to="/canaux"
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-300 dark:hover:bg-slate-100"
            >
              Annuler
            </Link>
            <button
              type="submit"
              disabled={envoi || !titre.trim()}
              className="flex items-center gap-2 rounded-lg bg-action-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-action-700 disabled:opacity-60"
            >
              {envoi ? <Loader2 className="size-4 animate-spin" /> : <Hash className="size-4" />}
              Créer le canal
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
