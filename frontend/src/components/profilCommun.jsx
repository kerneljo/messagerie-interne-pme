import { AlertTriangle, Eye, EyeOff } from 'lucide-react'

export const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'
export const CARTE = 'rounded-2xl border border-slate-200 bg-papier shadow-sm dark:border-slate-300'

export function ChampMdp({
  id, label, value, onChange, erreur, voir, setVoir, placeholder, valide, aide,
  autoComplete = 'new-password',
}) {
  const bordure = erreur
    ? 'border-red-300 focus:border-red-400 focus:ring-red-500/15'
    : valide
      ? 'border-blue-300 focus:border-blue-400 focus:ring-blue-500/15 dark:border-blue-400/50'
      : 'border-slate-200 focus:border-action-600 focus:ring-action-600/15 dark:border-slate-300'

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={voir ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          aria-invalid={Boolean(erreur)}
          aria-describedby={erreur || aide ? `${id}-aide` : undefined}
          className={`w-full rounded-xl border bg-papier py-3.5 pl-4 pr-12 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-4 ${bordure}`}
        />
        <button
          type="button"
          onClick={() => setVoir(!voir)}
          className={`absolute inset-y-0 right-0 flex items-center rounded-r-xl pr-4 text-slate-500 transition-colors hover:text-slate-800 ${FOCUS}`}
          aria-label={voir ? 'Masquer les mots de passe' : 'Afficher les mots de passe'}
          title={voir ? 'Masquer' : 'Afficher'}
        >
          {voir ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
      {erreur ? (
        <p id={`${id}-aide`} className="mt-2 flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
          <AlertTriangle className="size-3" aria-hidden="true" />
          {erreur}
        </p>
      ) : aide ? (
        <p id={`${id}-aide`} className="mt-2 text-xs text-slate-600">{aide}</p>
      ) : null}
    </div>
  )
}
